// Taking back a banner once its news is over.
//
// A "needs you" or "finished" banner stays in Notification Center after the
// agent got its answer, went back to work, or its tab closed — still saying
// what is no longer true. Each status banner is remembered with the status it
// announced; on every status change of its project, one whose status is gone
// from its tab is withdrawn. A banner is found again by its title and body
// together: the body alone ("Needs you.") can be the same for several tabs.
//
// macOS only: there the app can read back what it delivered. The notification
// plugin keeps no handle on Windows or Linux, so banners there stay as before.
use crate::rt::AppHandle;
use crate::status::StatusStore;
use crate::statusbanner::Banner;
use std::sync::{Arc, Mutex, OnceLock};
use tauri::{Listener, Manager};

struct Announced {
    project: String,
    pane: String,
    value: String,
    title: String,
    body: String,
}

fn announced() -> &'static Mutex<Vec<Announced>> {
    static ANNOUNCED: OnceLock<Mutex<Vec<Announced>>> = OnceLock::new();
    ANNOUNCED.get_or_init(Default::default)
}

/// A banner went out for `value` on `pane`.
pub fn record(project: &str, pane: &str, value: &str, banner: &Banner) {
    if pane.is_empty() || !cfg!(target_os = "macos") {
        return;
    }
    announced().lock().unwrap().push(Announced {
        project: project.to_string(),
        pane: pane.to_string(),
        value: value.to_string(),
        title: banner.title.clone(),
        body: banner.body.clone(),
    });
}

/// Whether `pane` still shows `value`. True when the tab isn't known.
pub fn stands(app: &AppHandle, project: &str, pane: &str, value: &str) -> bool {
    let entries = app.state::<Arc<StatusStore>>().list(project);
    pane.is_empty()
        || entries
            .iter()
            .any(|e| e.pane_id == pane && e.value == value)
}

/// Check the project's banners on every status change, wherever it came from.
pub fn start(app: &AppHandle) {
    let handle = app.clone();
    app.listen_any("status-changed", move |event| {
        let Ok(project) = serde_json::from_str::<String>(event.payload()) else {
            return;
        };
        withdraw_settled(&handle, &project);
    });
}

fn withdraw_settled(app: &AppHandle, project: &str) {
    let over: Vec<(String, String)> = {
        let mut list = announced().lock().unwrap();
        if !list.iter().any(|a| a.project == project) {
            return;
        }
        let entries = app.state::<Arc<StatusStore>>().list(project);
        let still = |a: &Announced| {
            entries
                .iter()
                .any(|e| e.pane_id == a.pane && e.value == a.value)
        };
        let (gone, kept): (Vec<_>, Vec<_>) = list
            .drain(..)
            .partition(|a| a.project == project && !still(a));
        *list = kept;
        gone.into_iter().map(|a| (a.title, a.body)).collect()
    };
    if !over.is_empty() {
        remove_delivered(&over);
    }
}

// Banners go out through NSUserNotificationCenter on macOS, so that is where
// they are found again. The list can be nil (macOS 27 refusing it), which the
// objc2 binding turns into a panic, so it goes through msg_send! as an optional.
#[cfg(target_os = "macos")]
#[allow(deprecated)]
fn remove_delivered(banners: &[(String, String)]) {
    use objc2::msg_send;
    use objc2::rc::Retained;
    use objc2_foundation::{NSArray, NSUserNotification};
    let Some(center) = crate::bannerclick::center() else {
        return;
    };
    let delivered: Option<Retained<NSArray<NSUserNotification>>> =
        unsafe { msg_send![&*center, deliveredNotifications] };
    let Some(delivered) = delivered else {
        return;
    };
    for banner in delivered.iter() {
        let title = banner.title().map(|t| t.to_string()).unwrap_or_default();
        let body = banner
            .informativeText()
            .map(|t| t.to_string())
            .unwrap_or_default();
        if banners.contains(&(title, body)) {
            center.removeDeliveredNotification(&banner);
        }
    }
}

#[cfg(not(target_os = "macos"))]
fn remove_delivered(_banners: &[(String, String)]) {}
