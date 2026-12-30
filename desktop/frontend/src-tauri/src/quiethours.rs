//! Quiet hours: between two times set in Settings, this machine's sounds and
//! banners wait, then arrive together as one.
//!
//! Every banner and event sound asks here on its way out (statusnotify.rs,
//! sound.rs), after the settings that decide whether it would be heard or seen
//! at all. Phones don't: lpm Link keeps its own settings, and news handed to
//! another computer waits under that one's hours. What an agent or a countdown
//! waits only minutes for is told at once and without a sound
//! (statusnotify::notify_now), since by the end there is nothing left to answer.
//!
//! Nothing ticks: while something is held, one timer points at the end of the
//! window. Whatever could move that end only looks again: a saved setting, the
//! machine waking, a clock set by hand, lpm coming back to the front (which is
//! also when a new time zone is noticed).
mod held;
mod window;

pub use held::Standing;
pub use window::{is_time, Window, SETTINGS_KEY};

use crate::rt::AppHandle;
use crate::statusbanner::Banner;
use chrono::Local;
use held::{Held, News, Release, Summary};
use serde_json::json;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use tauri::{Emitter, Manager};

/// The release while someone is at the main window, shown there as a toast:
/// macOS draws no banner for the app in front.
const OVER_EVENT: &str = "quiet-hours-over";

static APP: OnceLock<AppHandle> = OnceLock::new();
static FILE_LOCK: Mutex<()> = Mutex::new(());
/// Something is held. Looking again costs nothing while nothing is.
static HOLDING: AtomicBool = AtomicBool::new(false);

fn path() -> PathBuf {
    crate::config::lpm_dir().join("quiet-hours.json")
}

/// When the quiet this moment falls in ends; None when it isn't quiet.
fn quiet_until() -> Option<i64> {
    Window::of(&crate::config::load_settings())?.end(Local::now())
}

/// Takes up what the last run left held. A headless host has no speaker or
/// screen of its own to keep quiet.
pub fn start(app: &AppHandle) {
    if crate::sys::headless() || APP.set(app.clone()).is_err() {
        return;
    }
    crate::walltimer::start(recheck);
    {
        let _file = FILE_LOCK.lock().unwrap();
        let mut held = held::read(&path());
        if held.is_empty() {
            return;
        }
        // Terminal ids start over with each run, so these can no longer be told
        // from another tab's: they are news until told.
        for news in &mut held {
            news.standing = news.standing.take().filter(|s| s.elsewhere);
        }
        let _ = held::write(&path(), &held);
        HOLDING.store(true, Ordering::SeqCst);
    }
    recheck();
}

/// Holds a banner if it is quiet. `standing` is the agent status it reports,
/// and `project` that agent's. False when it should show now.
pub fn keep_banner(
    title: &str,
    body: &str,
    standing: Option<Standing>,
    project: Option<&str>,
) -> bool {
    keep(Held {
        news: News::Banner {
            title: title.to_string(),
            body: body.to_string(),
        },
        standing,
        project: project.map(str::to_string),
    })
}

/// Holds an event's sound if it is quiet. False when it should play now.
pub fn keep_sound(spec: &str, event: &str, standing: Option<Standing>) -> bool {
    keep(Held {
        news: News::Sound {
            spec: spec.to_string(),
            event: event.to_string(),
        },
        standing,
        project: None,
    })
}

fn keep(news: Held) -> bool {
    if APP.get().is_none() {
        return false;
    }
    let Some(end) = quiet_until() else {
        recheck();
        return false;
    };
    {
        let _file = FILE_LOCK.lock().unwrap();
        let mut held = held::read(&path());
        held::add(&mut held, news);
        if held::write(&path(), &held).is_err() {
            return false;
        }
        HOLDING.store(true, Ordering::SeqCst);
    }
    crate::walltimer::aim(Some(end));
    true
}

/// Releases what is held once it is no longer quiet, or points the timer at the
/// end as it is now.
pub fn recheck() {
    if HOLDING.load(Ordering::SeqCst) {
        std::thread::spawn(look);
    }
}

fn look() {
    let Some(app) = APP.get() else {
        return;
    };
    if let Some(end) = quiet_until() {
        return crate::walltimer::aim(Some(end));
    }
    crate::walltimer::aim(None);
    let _file = FILE_LOCK.lock().unwrap();
    HOLDING.store(false, Ordering::SeqCst);
    // Told before the file lets go of it: a crash in between repeats the news
    // rather than losing it.
    tell(app, held::release(held::read(&path()), |s| is_over(app, s)));
    let _ = held::write(&path(), &[]);
}

fn is_over(app: &AppHandle, standing: &Standing) -> bool {
    if standing.elsewhere {
        return false;
    }
    let store = app.state::<Arc<crate::status::StatusStore>>();
    let pane = store.current_pane(&standing.pane);
    !store
        .list(&standing.project)
        .iter()
        .any(|e| e.pane_id == pane && e.value == standing.value)
}

fn tell(app: &AppHandle, release: Release) {
    if let Some((spec, event)) = release.sound {
        crate::sound::play_spec(&spec, &event);
    }
    let Some(Summary {
        title,
        lines,
        standing,
        mut items,
    }) = release.banner
    else {
        return;
    };
    let in_front = app
        .get_window("main")
        .is_some_and(|w| w.is_visible().unwrap_or(false) && w.is_focused().unwrap_or(false));
    if in_front {
        let store = app.state::<Arc<crate::status::StatusStore>>();
        for item in items.iter_mut().filter(|item| !item.elsewhere) {
            item.pane = item.pane.as_deref().map(|pane| store.current_pane(pane));
        }
        let _ = app.emit(
            OVER_EVENT,
            json!({ "title": title, "lines": lines, "items": items }),
        );
        return;
    }
    let banner = Banner {
        title,
        body: lines.join("\n"),
    };
    crate::statusnotify::notify_of(app, &banner.title, &banner.body, standing.as_ref());
    if let Some(Standing {
        project,
        pane,
        value,
        elsewhere: false,
    }) = standing
    {
        crate::bannerwithdraw::record(&project, &pane, &value, &banner);
    }
}
