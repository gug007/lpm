// In-pane browser via Tauri multiwebview (`unstable`): each browser tab owns a
// child Webview of the main window (keyed by `id`), positioned over a "hole" in
// the React UI whose pixel rect the frontend reports.
//
// Commands are `(async)` to run off the main thread: Window::add_child /
// set_position hop to the main thread and block, which would DEADLOCK if the
// command itself ran on main. The webviews load external content and are
// deliberately not in any capability, so visited pages can't reach our commands.
//
// Linux has no in-pane browser: GTK packs a child webview into the window's box
// beside the app instead of floating it over the pane, and ignores its bounds
// (tauri#16132). Pages open in the system browser there, and the frontend shows
// its own fallback pane (ExternalBrowserPane.tsx).
use crate::rt::AppHandle;
use std::collections::HashMap;
use std::sync::{mpsc, Mutex};
use std::time::Duration;
use tauri::{LogicalPosition, LogicalSize, Manager, State, WebviewBuilder, WebviewUrl};

mod appearance;
mod inspector;
mod site_data;
mod told;

use appearance::apply_webview_appearance;
use inspector::allow_inspector;
pub use site_data::*;
pub(crate) use told::tell_url;

/// A full page navigation reverts the webview to the window (app) appearance, so
/// the chosen light/dark is kept here and re-asserted on each navigation.
#[derive(Default)]
pub struct BrowserState {
    theme: Mutex<HashMap<String, bool>>,
    /// The address each tab last asked for. A page that never got there (its
    /// server was down) has none of its own.
    asked: Mutex<HashMap<String, String>>,
    /// How large each tab's page is drawn. It's asked for while the page is still
    /// being made, so open_browser draws it that way once there is one.
    zoom: Mutex<HashMap<String, f64>>,
}

impl BrowserState {
    fn ask(&self, id: &str, url: &str) {
        self.asked
            .lock()
            .unwrap()
            .insert(id.to_string(), url.trim().to_string());
    }

    pub(crate) fn asked(&self, id: &str) -> Option<String> {
        self.asked.lock().unwrap().get(id).cloned()
    }

    fn keep_zoom(&self, id: &str, zoom: f64) {
        self.zoom
            .lock()
            .unwrap()
            .insert(id.to_string(), zoom.clamp(MIN_ZOOM, MAX_ZOOM));
    }

    /// Hands `draw` the size last asked for. No other size is drawn meanwhile, so
    /// an older one can't land after it.
    fn with_zoom<E>(&self, id: &str, draw: impl FnOnce(f64) -> Result<(), E>) -> Result<(), E> {
        let zoom = self.zoom.lock().unwrap();
        zoom.get(id).map_or(Ok(()), |zoom| draw(*zoom))
    }

    fn forget(&self, id: &str) {
        self.theme.lock().unwrap().remove(id);
        self.asked.lock().unwrap().remove(id);
        self.zoom.lock().unwrap().remove(id);
    }
}

// The frontend labels a browser tab's page with the tab's id (useTabCreation.ts).
pub(crate) const LABEL_PREFIX: &str = "browser-";

pub(crate) const OFFSCREEN: f64 = -32000.0; // park here to hide without destroying page state

// WebView2 goes no lower.
const MIN_ZOOM: f64 = 0.25;
const MAX_ZOOM: f64 = 5.0;

pub(crate) const EMBEDDED: bool = !cfg!(target_os = "linux");

// WKWebView's default app UA omits the "Version/… Safari/…" tokens, so UA-sniffing
// sites (Google) serve a stripped-down page; a real Safari UA gets the modern site.
#[cfg(target_os = "macos")]
const SAFARI_UA: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15";

/// What `script` evaluates to on `page`, as the engine writes it in JSON. None when
/// the page doesn't say within `wait`.
pub(crate) fn eval_answer(
    page: &crate::rt::Webview,
    script: String,
    wait: Duration,
) -> Option<String> {
    let (tx, rx) = mpsc::channel();
    page.eval_with_callback(script, move |raw| {
        let _ = tx.send(raw);
    })
    .ok()?;
    rx.recv_timeout(wait).ok()
}

pub(crate) fn place(
    wv: &crate::rt::Webview,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> Result<(), String> {
    wv.set_position(LogicalPosition::new(x, y))
        .map_err(|e| e.to_string())?;
    wv.set_size(LogicalSize::new(width.max(1.0), height.max(1.0)))
        .map_err(|e| e.to_string())?;
    crate::page_holes::moved(wv);
    Ok(())
}

pub(crate) fn open_externally(app: &AppHandle, url: &str) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let target = parse_url(url)?;
    if target.scheme() == "about" {
        return Ok(());
    }
    app.opener()
        .open_url(target.as_str(), None::<&str>)
        .map_err(|e| e.to_string())
}

fn parse_url(url: &str) -> Result<tauri::Url, String> {
    let target = if url.trim().is_empty() {
        "about:blank"
    } else {
        url.trim()
    };
    target
        .parse()
        .map_err(|e| format!("invalid URL {target:?}: {e}"))
}

#[tauri::command(async)]
pub fn open_browser(
    app: AppHandle,
    id: String,
    url: String,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> Result<(), String> {
    if !EMBEDDED {
        return open_externally(&app, &url);
    }
    app.state::<BrowserState>().ask(&id, &url);
    if let Some(wv) = app.get_webview(&id) {
        if !url.trim().is_empty() {
            let target = parse_url(&url)?;
            crate::browser_loading::sent(&app, &id);
            wv.navigate(target).map_err(|e| e.to_string())?;
        }
        return place(&wv, x, y, width, height);
    }
    let win = app.get_window("main").ok_or("main window not found")?;
    let (app2, id2) = (app.clone(), id.clone());
    let (app_pl, id_pl) = (app.clone(), id.clone());
    let builder = WebviewBuilder::new(&id, WebviewUrl::External(parse_url(&url)?))
        // Main-frame loads only, so the address bar follows the page itself — not
        // the iframes/widgets a site embeds (Google's account switcher, etc.).
        .on_page_load(move |_wv, payload| {
            crate::browser_errors::page_load(&app_pl, &id_pl, payload.event());
            crate::browser_loading::page_load(&app_pl, &id_pl, payload.event());
            tell_url(&app_pl, &id_pl, payload.url().as_str());
        })
        .on_navigation(move |_u| {
            // Re-assert appearance on a worker thread: apply_webview_appearance →
            // with_webview blocks the main thread, and this callback runs on main.
            if let Some(dark) = app2
                .state::<BrowserState>()
                .theme
                .lock()
                .unwrap()
                .get(&id2)
                .copied()
            {
                let (app3, id3) = (app2.clone(), id2.clone());
                std::thread::spawn(move || {
                    if let Some(wv) = app3.get_webview(&id3) {
                        apply_webview_appearance(&wv, dark);
                    }
                });
            }
            true
        })
        .on_download(crate::browser_downloads::heard)
        .on_document_title_changed(|wv, title| told::tell_title(wv, &title))
        .initialization_script(crate::browser_errors::script(&id, None))
        .initialization_script_for_all_frames(crate::browser_keys::script(&id, true));
    // Other engines already send their own browser's UA.
    #[cfg(target_os = "macos")]
    let builder = builder.user_agent(SAFARI_UA);
    // Off here as in a release build, so a dev build takes the same path:
    // allow_inspector turns it on for this page alone.
    let builder = builder.devtools(false);
    crate::browser_loading::opening(&id);
    let wv = win
        .add_child(
            builder,
            LogicalPosition::new(x, y),
            LogicalSize::new(width.max(1.0), height.max(1.0)),
        )
        .map_err(|e| format!("add_child: {e}"))?;
    allow_inspector(&wv, false);
    crate::browser_errors::listen(&wv);
    crate::browser_keys::listen(&wv);
    crate::browser_loading::watch(&wv);
    crate::browser_failed::watch(&wv);
    crate::page_holes::opened(&wv);
    draw_zoomed(&app, &wv)
}

fn draw_zoomed(app: &AppHandle, wv: &crate::rt::Webview) -> Result<(), String> {
    app.state::<BrowserState>()
        .with_zoom(wv.label(), |zoom| wv.set_zoom(zoom))
        .map_err(|e| e.to_string())
}

/// Opens the web engine's own inspector on a browser tab's page.
#[tauri::command(async)]
pub fn inspect_browser(app: AppHandle, id: String) -> Result<(), String> {
    let wv = app
        .get_webview(&id)
        .ok_or("Open a page first, then inspect it.")?;
    allow_inspector(&wv, true);
    Ok(())
}

#[tauri::command(async)]
pub fn set_browser_bounds(
    app: AppHandle,
    id: String,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> Result<(), String> {
    match app.get_webview(&id) {
        Some(wv) => place(&wv, x, y, width, height),
        None => Ok(()),
    }
}

/// How large the page is drawn, from 1 for its own size. It stays through the
/// pages the tab goes to.
#[tauri::command(async)]
pub fn set_browser_zoom(app: AppHandle, id: String, zoom: f64) -> Result<(), String> {
    app.state::<BrowserState>().keep_zoom(&id, zoom);
    match app.get_webview(&id) {
        Some(wv) => draw_zoomed(&app, &wv),
        None => Ok(()),
    }
}

#[tauri::command(async)]
pub fn hide_browser(app: AppHandle, id: String) -> Result<(), String> {
    if let Some(wv) = app.get_webview(&id) {
        wv.set_position(LogicalPosition::new(OFFSCREEN, OFFSCREEN))
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command(async)]
pub fn navigate_browser(app: AppHandle, id: String, url: String) -> Result<(), String> {
    if !EMBEDDED {
        return open_externally(&app, &url);
    }
    app.state::<BrowserState>().ask(&id, &url);
    let wv = app.get_webview(&id).ok_or("browser is not open")?;
    let target = parse_url(&url)?;
    crate::browser_loading::sent(&app, &id);
    wv.navigate(target).map_err(|e| e.to_string())
}

#[tauri::command(async)]
pub fn browser_back(app: AppHandle, id: String) -> Result<(), String> {
    eval(&app, &id, "history.back()")
}

#[tauri::command(async)]
pub fn browser_forward(app: AppHandle, id: String) -> Result<(), String> {
    eval(&app, &id, "history.forward()")
}

#[tauri::command(async)]
pub fn browser_reload(
    app: AppHandle,
    state: State<'_, BrowserState>,
    id: String,
    // Past the cache, which WebView2 can't clear for one site alone.
    fresh: Option<bool>,
) -> Result<(), String> {
    let Some(wv) = app.get_webview(&id) else {
        return Ok(());
    };
    crate::browser_loading::sent(&app, &id);
    #[cfg(windows)]
    if fresh == Some(true) {
        return site_data::windows::reload_past_cache(&wv);
    }
    #[cfg(not(windows))]
    let _ = fresh;
    // A tab whose first page was stopped, or never got there, has none to load
    // again, only the address it was after.
    let blank = wv.url().map_or(true, |url| url.as_str() == "about:blank");
    match state.asked(&id).filter(|_| blank) {
        Some(asked) => wv.navigate(parse_url(&asked)?).map_err(|e| e.to_string()),
        None => eval(&app, &id, "location.reload()"),
    }
}

fn eval(app: &AppHandle, id: &str, js: &str) -> Result<(), String> {
    match app.get_webview(id) {
        Some(wv) => wv.eval(js).map_err(|e| e.to_string()),
        None => Ok(()),
    }
}

#[tauri::command(async)]
pub fn close_browser(
    app: AppHandle,
    state: State<'_, BrowserState>,
    id: String,
) -> Result<(), String> {
    state.forget(&id);
    crate::browser_pick::cancel_pick(&id);
    crate::browser_errors::forget(&id);
    crate::browser_keys::forget(&id);
    crate::browser_downloads::forget(&app, &id);
    if let Some(wv) = app.get_webview(&id) {
        crate::browser_loading::forget(&wv);
        crate::browser_failed::forget(&wv);
        wv.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Overrides ONLY this webview's NSAppearance — the window-level theme is
/// app-wide on macOS, which we don't want. This drives the webview's
/// prefers-color-scheme without touching the rest of the app.
#[tauri::command(async)]
pub fn set_browser_theme(
    app: AppHandle,
    state: State<'_, BrowserState>,
    id: String,
    dark: bool,
) -> Result<(), String> {
    state.theme.lock().unwrap().insert(id.clone(), dark);
    if let Some(wv) = app.get_webview(&id) {
        apply_webview_appearance(&wv, dark);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn drawn(state: &BrowserState, id: &str) -> Option<f64> {
        let mut at = None;
        let done: Result<(), ()> = state.with_zoom(id, |zoom| {
            at = Some(zoom);
            Ok(())
        });
        done.unwrap();
        at
    }

    #[test]
    fn a_size_asked_for_before_the_page_is_there_waits_for_it() {
        let state = BrowserState::default();
        assert_eq!(drawn(&state, "browser-1"), None);
        state.keep_zoom("browser-1", 1.1);
        state.keep_zoom("browser-1", 1.3);
        state.keep_zoom("browser-2", 0.1);
        assert_eq!(drawn(&state, "browser-1"), Some(1.3));
        assert_eq!(drawn(&state, "browser-2"), Some(MIN_ZOOM));
        state.forget("browser-1");
        assert_eq!(drawn(&state, "browser-1"), None);
    }
}
