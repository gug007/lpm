//! A reload of the main window ends its JavaScript without any cleanup, whether
//! the user asked for it or its web process crashed, so the pages it had floated
//! over itself (browser.rs, popup_view.rs) stay on top with nothing to move or
//! close them. As the new interface starts loading, a browser tab's page is moved
//! out of sight, for its tab to take back as it was, and the rest close: a card
//! is gone, and a mini app's tab opens its page anew.
use std::collections::{HashMap, HashSet};

use crate::rt::{AppHandle, Webview};
use tauri::webview::{PageLoadEvent, PageLoadPayload};
use tauri::{Manager, State};

use crate::browser::{self, BrowserState, LABEL_PREFIX};
use crate::popup_view::{self, is_popup_label};

#[derive(Debug, PartialEq)]
enum Leftover {
    Browser,
    Popup,
}

fn leftover(label: &str) -> Option<Leftover> {
    if label.starts_with(LABEL_PREFIX) {
        Some(Leftover::Browser)
    } else if is_popup_label(label) {
        Some(Leftover::Popup)
    } else {
        None
    }
}

pub fn clear_on_reload(webview: &Webview, payload: &PageLoadPayload<'_>) {
    if webview.label() != "main" || payload.event() != PageLoadEvent::Started {
        return;
    }
    let app = webview.app_handle().clone();
    crate::windowready::down(&app);
    let elsewhere = shown_elsewhere(&app);
    crate::pty::hide_main_terminals(&app.state::<crate::pty::PtyState>(), |project| {
        elsewhere.contains(project)
    });
    let left: Vec<(String, Leftover)> = app
        .webviews()
        .into_keys()
        .filter_map(|label| leftover(&label).map(|kind| (label, kind)))
        .collect();
    if left.is_empty() {
        return;
    }
    // Off the main thread, which this callback runs on and these hop to.
    std::thread::spawn(move || {
        crate::page_holes::clear(&app);
        for (label, kind) in left {
            let cleared = match kind {
                Leftover::Browser => {
                    crate::browser_pick::cancel_pick(&label);
                    browser::hide_browser(app.clone(), label)
                }
                Leftover::Popup => {
                    let id = label.trim_start_matches(popup_view::PREFIX).to_string();
                    popup_view::popup_view_close(app.clone(), app.state(), id)
                }
            };
            if let Err(e) = cleared {
                eprintln!("warning: clearing a page left by a reload: {e}");
            }
        }
    });
}

/// The projects whose terminals a window that isn't reloading still shows: each
/// detached window's, and the global terminals while the quick terminal's
/// window is there.
fn shown_elsewhere(app: &AppHandle) -> HashSet<String> {
    let detached = app.state::<crate::detached::DetachedState>();
    let mut projects: HashSet<String> = detached.labels.lock().unwrap().keys().cloned().collect();
    if app.get_webview_window(crate::quicktermwin::LABEL).is_some() {
        projects.insert(crate::config::RESERVED_PROJECT_NAME.to_string());
    }
    projects
}

/// The browser pages still open from before a reload, with the address each is
/// at. `ids` are the tabs that come back; a page of any other closes, as nothing
/// would ever show or close it again.
#[tauri::command(async)]
pub fn keep_browsers(
    webview: Webview,
    app: AppHandle,
    state: State<'_, BrowserState>,
    ids: Vec<String>,
) -> HashMap<String, String> {
    let mut kept = HashMap::new();
    // The other windows own no browser tab.
    if webview.label() != "main" {
        return kept;
    }
    for (label, page) in app.webviews() {
        if leftover(&label) != Some(Leftover::Browser) {
            continue;
        }
        if ids.contains(&label) {
            let url = page.url().map(String::from).ok();
            let url = url.or_else(|| state.asked(&label)).unwrap_or_default();
            kept.insert(label, url);
        } else if let Err(e) = browser::close_browser(app.clone(), state.clone(), label) {
            eprintln!("warning: closing a page left by a reload: {e}");
        }
    }
    kept
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_pages_floated_over_the_app_are_leftovers() {
        assert_eq!(leftover("browser-mxo9xikj-e3pg"), Some(Leftover::Browser));
        assert_eq!(leftover("popup-a1b2"), Some(Leftover::Popup));
        assert_eq!(leftover("popup-tab-a1b2"), Some(Leftover::Popup));
        assert_eq!(leftover("main"), None);
        assert_eq!(leftover(crate::quicktermwin::LABEL), None);
        assert_eq!(leftover("detached-storefront"), None);
    }
}
