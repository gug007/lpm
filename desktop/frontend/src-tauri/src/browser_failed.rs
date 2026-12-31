//! Why a browser tab's page never came: no such name, no answer, a certificate
//! nobody here trusts. WebKit leaves the tab empty then and Tauri hears nothing
//! of it, so the engine is asked itself: WebKit's navigation delegate and
//! WebView2's navigation events. WebView2 shows a page of its own for what isn't
//! named here, such as a certificate, which it offers a way past.
use crate::rt::{AppHandle, Webview};
use serde::Serialize;
use tauri::Emitter;

#[cfg(target_os = "macos")]
mod macos;
#[cfg(windows)]
mod windows;

const FAILED: &str = "browser-failed";
#[cfg_attr(target_os = "linux", allow(dead_code))]
const MAX_MESSAGE: usize = 300;

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
enum Reason {
    Name,
    NoAnswer,
    TimedOut,
    Certificate,
    Insecure,
    Offline,
    Other,
}

#[derive(Clone, Serialize)]
struct Failed {
    id: String,
    url: String,
    reason: Reason,
    message: String,
}

/// Starts following the loads of a tab that just opened.
#[cfg_attr(target_os = "linux", allow(unused_variables))]
pub(crate) fn watch(page: &Webview) {
    #[cfg(target_os = "macos")]
    macos::watch(page);
    #[cfg(windows)]
    windows::watch(page);
}

#[cfg_attr(not(target_os = "macos"), allow(unused_variables))]
pub(crate) fn forget(page: &Webview) {
    #[cfg(target_os = "macos")]
    macos::forget(page);
}

#[cfg_attr(target_os = "linux", allow(dead_code))]
fn tell(app: &AppHandle, id: &str, url: &str, reason: Reason, message: &str) {
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return;
    }
    let failed = Failed {
        id: id.to_string(),
        url: url.to_string(),
        reason,
        message: crate::untrusted::one_line(message)
            .chars()
            .take(MAX_MESSAGE)
            .collect(),
    };
    let _ = app.emit_to("main", FAILED, failed);
}
