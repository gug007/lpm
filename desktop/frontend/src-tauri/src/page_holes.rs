//! Holes in the pages laid over the app (browser.rs, popup_view.rs) where its
//! own popups are. A page sits above the whole interface, so a menu or a dialog
//! opens underneath it; a hole there lets the popup show and take its clicks
//! while the page around it stays up and keeps running. The frontend says where
//! the popups are (src/pageHoles). An action card's page is left alone: it's
//! part of a popup itself. Linux has no pages over the app to cut.
use crate::rt::{AppHandle, Webview};
use std::sync::Mutex;
use tauri::Manager;

use crate::browser;
use crate::popup_view;

#[cfg(target_os = "macos")]
mod macos;
#[cfg(any(windows, test))]
mod region;
#[cfg(windows)]
mod windows;

/// Windows has only been built, never run with holes, so a popup hides the page
/// there unless this is set to 1.
#[cfg(windows)]
const WINDOWS_ON: &str = "LPM_PAGE_HOLES";

/// A popup's box, in the window's points from its top left.
#[derive(Clone, Copy, Debug, PartialEq, serde::Deserialize)]
#[cfg_attr(target_os = "linux", allow(dead_code))]
pub struct Hole {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    radius: f64,
}

#[derive(Clone, Debug, PartialEq, serde::Deserialize)]
#[cfg_attr(target_os = "linux", allow(dead_code))]
pub struct Cut {
    holes: Vec<Hole>,
    /// The whole page lets the pointer through, so a click beside an open menu
    /// reaches the app and closes it.
    through: bool,
    /// How much a dialog's backdrop darkens the app, from 0 to 1.
    dim: f64,
}

impl Cut {
    const NONE: Cut = Cut {
        holes: Vec::new(),
        through: false,
        dim: 0.0,
    };
}

static NOW: Mutex<Cut> = Mutex::new(Cut::NONE);

fn now() -> Cut {
    NOW.lock().unwrap().clone()
}

fn cuttable(label: &str) -> bool {
    label.starts_with(browser::LABEL_PREFIX) || popup_view::is_tab_label(label)
}

fn set(app: &AppHandle, cut: Cut) {
    {
        let mut now = NOW.lock().unwrap();
        if *now == cut {
            return;
        }
        *now = cut;
    }
    let pages = app.webviews().into_iter().filter(|(l, _)| cuttable(l));
    for (_, page) in pages {
        apply(&page);
    }
}

fn apply(page: &Webview) {
    #[cfg(target_os = "macos")]
    macos::apply(page);
    #[cfg(windows)]
    windows::apply(page);
    #[cfg(target_os = "linux")]
    let _ = (page, now());
}

/// A page that just opened takes the holes there are.
pub(crate) fn opened(page: &Webview) {
    #[cfg(target_os = "macos")]
    macos::adopt(page);
    apply(page);
}

/// A page that moved or changed size. On Windows the holes are the page's own,
/// measured from its corner, so they're cut again.
pub(crate) fn moved(_page: &Webview) {
    #[cfg(windows)]
    if cuttable(_page.label()) && now() != Cut::NONE {
        apply(_page);
    }
}

/// The popups went with the interface that drew them.
pub(crate) fn clear(app: &AppHandle) {
    set(app, Cut::NONE);
}

#[tauri::command(async)]
pub fn cut_pages(webview: Webview, app: AppHandle, cut: Cut) {
    if webview.label() == "main" {
        set(&app, cut);
    }
}

/// Whether popups can open over a live page here, rather than hide it.
#[tauri::command]
pub fn can_cut_pages() -> bool {
    #[cfg(windows)]
    return std::env::var(WINDOWS_ON).is_ok_and(|v| v == "1");
    #[cfg(not(windows))]
    return cfg!(target_os = "macos");
}

/// A picture of a tab's page as it is now, as base64 JPEG: what stands in for
/// the page where a dialog can't darken it live (see windows.rs).
#[tauri::command(async)]
pub fn page_still(app: AppHandle, id: String) -> Option<String> {
    if !cuttable(&id) {
        return None;
    }
    crate::browser_snapshot::capture_visible(&app.get_webview(&id)?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_pages_in_tabs_are_cut() {
        assert!(cuttable("browser-mxo9xikj-e3pg"));
        assert!(cuttable("popup-tab-a1b2"));
        assert!(!cuttable("popup-a1b2"));
        assert!(!cuttable("main"));
        assert!(!cuttable("detached-storefront"));
    }

    #[test]
    fn a_cut_reads_from_the_frontend() {
        let cut: Cut = serde_json::from_str(
            r#"{"holes":[{"x":1,"y":2.5,"width":30,"height":40,"radius":8}],"through":true,"dim":0.4}"#,
        )
        .unwrap();
        assert_eq!(cut.holes[0].y, 2.5);
        assert!(cut.through);
        assert_ne!(cut, Cut::NONE);
    }
}
