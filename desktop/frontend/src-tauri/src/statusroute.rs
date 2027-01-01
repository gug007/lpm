// Where an agent's status transition is announced: on the machine the person is
// using. A machine hosting projects for a paired Mac chimes and shows its banner
// itself while someone uses it. When the person last used lpm from a paired Mac
// instead — focused one of this machine's terminals there after this machine's
// own windows were last in front — the chime and banner go to that Mac, which
// plays them under its own settings. A headless host has nobody at it and hands
// every transition to all of its Macs (sound.rs).
use crate::notifychannels::NotificationEvent;
use crate::quiethours::Standing;
use crate::rt::AppHandle;
use crate::sound::{StatusSound, STATUS_SOUND_EVENT};
use crate::status::{now_millis, StatusEntry, STATUS_RUNNING};
use serde_json::json;
use std::cell::OnceCell;
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Instant;

#[derive(Default)]
struct Activity {
    // When one of this machine's windows last gained or lost focus.
    here: Option<Instant>,
    // When each paired Mac last took control of a terminal here, by device.
    peers: HashMap<String, Instant>,
}

fn with<T>(f: impl FnOnce(&mut Activity) -> T) -> T {
    static ACTIVITY: OnceLock<Mutex<Activity>> = OnceLock::new();
    f(&mut ACTIVITY.get_or_init(Mutex::default).lock().unwrap())
}

/// One of this machine's windows gained or lost focus.
pub fn used_here() {
    with(|a| a.here = Some(Instant::now()));
}

/// A paired Mac focused one of this machine's terminals, or took control of it.
pub fn used_from(device_id: &str) {
    with(|a| a.peers.insert(device_id.to_string(), Instant::now()));
}

/// The paired Mac the person used last, when that was after they last used
/// this machine.
fn used_last(a: &Activity) -> Option<&str> {
    let (device, at) = a.peers.iter().max_by_key(|(_, at)| **at)?;
    a.here
        .is_none_or(|here| *at > here)
        .then_some(device.as_str())
}

/// Chime and post a banner for a status transition, wherever the person is. A
/// banner that says more than the status is told from a thread of its own: reading
/// what waits on the transcript or the screen, and the caller is answering the
/// hook that reported the change.
pub fn announce(app: &AppHandle, project: &str, entry: &StatusEntry) {
    if !crate::statusbanner::takes_reading(entry) {
        return tell(app, project, entry);
    }
    let (app, project, entry) = (app.clone(), project.to_string(), entry.clone());
    std::thread::spawn(move || tell(&app, &project, &entry));
}

fn tell(app: &AppHandle, project: &str, entry: &StatusEntry) {
    let Some(event) = NotificationEvent::of_status(&entry.value) else {
        return;
    };
    // What the banner says, worked out once and only if a banner may show.
    let told = OnceCell::new();
    let news = || {
        told.get_or_init(|| StatusSound {
            answer: crate::statusbanner::detail_line(app, project, entry),
            ..StatusSound::of(app, project, entry)
        })
        .clone()
    };
    let ran_ms = entry.turn_elapsed_ms(now_millis());
    deliver(
        app,
        event,
        project,
        &entry.pane_id,
        &entry.value,
        ran_ms,
        &news,
    );
}

/// News already worded — a turn still paused (pausedturn.rs) — told the way a
/// transition on `pane_id` is. Its banner stands while the turn still reads as
/// working.
pub fn announce_news(app: &AppHandle, project: &str, pane_id: &str, news: &StatusSound) {
    let Some(event) = NotificationEvent::of_news(&news.value) else {
        return;
    };
    deliver(app, event, project, pane_id, STATUS_RUNNING, None, &|| {
        news.clone()
    });
}

fn deliver(
    app: &AppHandle,
    event: NotificationEvent,
    project: &str,
    pane_id: &str,
    stands_while: &str,
    ran_ms: Option<u64>,
    news: &dyn Fn() -> StatusSound,
) {
    // A Mac this is handed to quiets the project under its own settings.
    let addressed = || news().addressed(project, pane_id);
    if !crate::sys::headless() && !crate::statusnotify::window_attended(app) {
        if let Some(device) = with(|a| used_last(a).map(str::to_string)) {
            let frame = json!({ "t": "evt", "name": STATUS_SOUND_EVENT, "payload": addressed() });
            if crate::peer::send_to_device(app, &device, &frame.to_string()) {
                return;
            }
        }
    }
    let settings = crate::config::load_settings();
    let policy = crate::projectnotify::local_policy(&settings, project);
    if !policy.allows(event, now_millis()) {
        return;
    }
    crate::sound::announce_status(
        app,
        event,
        &settings,
        policy.sound.as_deref(),
        Standing::of(project, pane_id, stands_while),
        ran_ms,
        &addressed,
    );
    crate::statusnotify::notify_status(app, event, &settings, project, pane_id, stands_while, news);
}

/// The tab goes by the id it has here, marked as its project's name is.
fn standing_on_paired(slug: &str, project: &str, news: &StatusSound) -> Option<Standing> {
    let pane = match news.pane_id.as_str() {
        "" => String::new(),
        pane => crate::projectnotify::peer_name(slug, pane),
    };
    Standing::on_paired(project, &pane, &news.value)
}

/// News a paired computer handed this Mac about one of its projects, heard and
/// shown under this Mac's settings for that project (`peer-{slug}-{name}`). A
/// host from before it named the project leaves it heard as every project is.
pub fn announce_from_peer(app: &AppHandle, slug: &str, alias: &str, news: &StatusSound) {
    let Some(event) = NotificationEvent::of_news(&news.value) else {
        return;
    };
    let settings = crate::config::load_settings();
    let project = crate::projectnotify::peer_name(slug, &news.project_id);
    let policy = crate::projectnotify::policy(&settings, &project, || {
        news.original_id
            .as_deref()
            .map(|original| crate::projectnotify::peer_name(slug, original))
    });
    if !policy.allows(event, now_millis()) {
        return;
    }
    let standing = standing_on_paired(slug, &project, news);
    let ran_ms = (news.value != crate::sound::PAUSED_NEWS)
        .then_some(news.elapsed_ms)
        .flatten();
    crate::sound::play_event_sound(
        event,
        &settings,
        policy.sound.as_deref(),
        standing.clone(),
        ran_ms,
    );
    crate::statusnotify::notify_status_named(app, &placed(news, alias), &settings, standing);
}

/// The news as a banner here tells it: the project may be on both computers, so
/// its name says which one this is about, as an alert in the app does.
fn placed(news: &StatusSound, alias: &str) -> StatusSound {
    let mut told = news.clone();
    if !told.project.is_empty() && !alias.is_empty() {
        told.project = format!("{} on {alias}", told.project);
    }
    told
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[test]
    fn a_banner_says_which_computer_the_agent_is_on() {
        let news = StatusSound {
            value: "Done".into(),
            project: "web".into(),
            terminal: "Codex".into(),
            ..Default::default()
        };
        let title = |news: &StatusSound, alias: &str| {
            crate::statusbanner::Banner::of(&placed(news, alias)).unwrap().title
        };
        assert_eq!(title(&news, "Studio"), "web on Studio · Codex");
        assert_eq!(title(&news, ""), "web · Codex");
        let unnamed = StatusSound {
            project: String::new(),
            ..news
        };
        assert_eq!(title(&unnamed, "Studio"), "Codex");
    }

    #[test]
    fn a_paired_computers_tab_goes_by_its_id_here() {
        let news = |pane: &str| StatusSound {
            value: "Done".into(),
            pane_id: pane.into(),
            ..Default::default()
        };
        let of = |pane: &str| standing_on_paired("1a2b3c4d", "peer-1a2b3c4d-web", &news(pane));
        assert_eq!(of("web-3").unwrap().pane, "peer-1a2b3c4d-web-3");
        assert_eq!(of(""), None);
    }

    #[test]
    fn a_paired_mac_used_after_this_one_hears_the_news() {
        let t = Instant::now();
        let mut a = Activity {
            here: Some(t),
            peers: HashMap::from([("laptop".to_string(), t + Duration::from_secs(5))]),
        };
        assert_eq!(used_last(&a), Some("laptop"));
        a.here = Some(t + Duration::from_secs(9));
        assert_eq!(used_last(&a), None);
    }

    #[test]
    fn the_most_recent_of_several_macs_is_the_one() {
        let t = Instant::now();
        let a = Activity {
            here: None,
            peers: HashMap::from([
                ("laptop".to_string(), t),
                ("studio".to_string(), t + Duration::from_secs(1)),
            ]),
        };
        assert_eq!(used_last(&a), Some("studio"));
    }

    #[test]
    fn with_no_paired_mac_used_it_stays_here() {
        assert_eq!(used_last(&Activity::default()), None);
    }
}
