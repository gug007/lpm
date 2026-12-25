//! Whether a browser tab's page is loading, for Stop and the line in the tab's
//! toolbar. Tauri tells of a page only once its server answers and once it's
//! all there, and on macOS never says that one failed or was stopped. So the
//! engine itself says when a load starts and ends: WebKit's `loading`, which
//! goes off however it ends, and WebView2's navigation events, which come for a
//! failed or stopped page too. Both ends come from the same place, so a tab
//! can't be left loading, and nothing polls.
use crate::rt::{AppHandle, Webview};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, OnceLock};
use std::time::{Duration, Instant};
use tauri::webview::PageLoadEvent;
use tauri::{Emitter, Manager};

#[cfg(target_os = "macos")]
mod macos;
#[cfg(windows)]
mod windows;

const CHANGED: &str = "browser-loading";
const STOP_TAKES: Duration = Duration::from_millis(300);

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
enum Phase {
    Started,
    Answered,
    Done,
}

#[derive(Clone, Serialize)]
struct Changed {
    id: String,
    phase: Phase,
}

struct Tab {
    /// Whether the engine has said anything yet. A new tab's page is already on
    /// its way by the time anyone listens.
    heard: bool,
    loading: bool,
    answered: bool,
    /// WebView2's number for the page being loaded: one that takes the place of
    /// another ends the other after it has started itself.
    page: Option<u64>,
    told: Phase,
}

impl Default for Tab {
    fn default() -> Self {
        Self {
            heard: false,
            loading: false,
            answered: false,
            page: None,
            told: Phase::Done,
        }
    }
}

#[cfg_attr(not(windows), allow(dead_code))]
impl Tab {
    /// What to tell the toolbar, when that's anything new.
    fn news(&mut self) -> Option<Phase> {
        let phase = match (self.loading, self.answered) {
            (false, _) => Phase::Done,
            (true, false) => Phase::Started,
            (true, true) => Phase::Answered,
        };
        (phase != self.told).then(|| {
            self.told = phase;
            phase
        })
    }

    fn engine(&mut self, loading: bool) {
        if !loading || (self.heard && !self.loading) {
            self.answered = false;
        }
        self.heard = true;
        self.loading = loading;
    }

    fn page_started(&mut self, page: u64) {
        self.page = Some(page);
        self.heard = true;
        self.loading = true;
        self.answered = false;
    }

    fn page_ended(&mut self, page: Option<u64>) {
        if self.page.is_none() || self.page == page {
            self.engine(false);
        }
    }
}

fn tabs() -> MutexGuard<'static, HashMap<String, Tab>> {
    static TABS: OnceLock<Mutex<HashMap<String, Tab>>> = OnceLock::new();
    TABS.get_or_init(Default::default).lock().unwrap()
}

fn update(app: &AppHandle, id: &str, change: impl FnOnce(&mut Tab)) {
    let news = {
        let mut tabs = tabs();
        let Some(tab) = tabs.get_mut(id) else {
            return;
        };
        change(tab);
        tab.news()
    };
    if let Some(phase) = news {
        let id = id.to_string();
        let _ = app.emit_to("main", CHANGED, Changed { id, phase });
    }
}

/// A tab is about to open its first page.
pub(crate) fn opening(id: &str) {
    tabs().insert(id.to_string(), Tab::default());
}

/// Starts following the pages of a tab that just opened.
#[cfg_attr(target_os = "linux", allow(unused_variables))]
pub(crate) fn watch(page: &Webview) {
    #[cfg(target_os = "macos")]
    macos::watch(page);
    #[cfg(windows)]
    windows::watch(page);
}

/// A page Tauri tells about: its server answered, or it's all there.
pub(crate) fn page_load(app: &AppHandle, id: &str, event: PageLoadEvent) {
    update(app, id, |tab| match event {
        PageLoadEvent::Started => tab.answered = true,
        // Only WebView2 ends its first page here: it can be there before
        // anyone listens to the engine, which then counts none.
        PageLoadEvent::Finished if cfg!(windows) => {
            if tab.page.is_none() {
                tab.engine(false);
            }
        }
        PageLoadEvent::Finished => {}
    });
}

/// The tab was sent somewhere else. On top of a page still loading, the engine
/// only goes on loading.
pub(crate) fn sent(app: &AppHandle, id: &str) {
    update(app, id, |tab| tab.answered = false);
}

pub(crate) fn forget(page: &Webview) {
    tabs().remove(page.label());
    #[cfg(target_os = "macos")]
    macos::forget(page);
}

fn ended_within(id: &str, wait: Duration) -> bool {
    let until = Instant::now() + wait;
    loop {
        if !tabs().get(id).is_some_and(|tab| tab.loading) {
            return true;
        }
        if Instant::now() >= until {
            return false;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
}

/// Calls off the page the tab is loading, and leaves the one before it.
#[tauri::command(async)]
pub fn stop_browser(app: AppHandle, id: String) -> Result<(), String> {
    let Some(page) = app.get_webview(&id) else {
        return Ok(());
    };
    stop(&page)?;
    // WebKit has let a stop go by and loaded on, so one that didn't take is
    // asked for again.
    if !ended_within(&id, STOP_TAKES) {
        stop(&page)?;
        ended_within(&id, STOP_TAKES);
    }
    if let Ok(url) = page.url() {
        crate::browser::tell_url(&app, &id, url.as_str());
    }
    Ok(())
}

#[cfg(target_os = "macos")]
fn stop(page: &Webview) -> Result<(), String> {
    use objc2::{msg_send, runtime::AnyObject};
    page.with_webview(|pv| unsafe {
        let view: *mut AnyObject = pv.inner().cast();
        if !view.is_null() {
            let _: () = msg_send![view, stopLoading];
        }
    })
    .map_err(|e| e.to_string())
}

#[cfg(windows)]
fn stop(page: &Webview) -> Result<(), String> {
    page.with_webview(|pv| unsafe {
        if let Ok(core) = pv.controller().CoreWebView2() {
            let _ = core.Stop();
        }
    })
    .map_err(|e| e.to_string())
}

#[cfg(all(target_os = "linux", feature = "desktop"))]
fn stop(page: &Webview) -> Result<(), String> {
    page.with_webview(|pv| webkit2gtk::WebViewExt::stop_loading(&pv.inner()))
        .map_err(|e| e.to_string())
}

#[cfg(all(target_os = "linux", not(feature = "desktop")))]
fn stop(page: &Webview) -> Result<(), String> {
    page.eval("window.stop()").map_err(|e| e.to_string())
}

#[cfg(test)]
#[path = "browser_loading_tests.rs"]
mod tests;
