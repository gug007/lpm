//! The windows of a headless host: records of what Tauri asked for, with
//! nothing drawn. Only the main window has a page (page.rs).
use tauri_runtime::dpi::PhysicalSize;
use tauri_runtime::webview::DetachedWebview;
use tauri_runtime::window::{DetachedWindow, DetachedWindowWebview, PendingWindow, WindowId};
use tauri_runtime::{Error, Result, UserEvent};

use super::builder::HeadlessWindowBuilder;
use super::webview::create_page;
use super::window::HeadlessWindowDispatcher;
use super::{Context, HeadlessRuntime};

/// The one window whose page runs: the app's own.
const MAIN: &str = "main";

pub(crate) struct WindowState {
    label: String,
    pub(super) title: String,
    pub(super) size: PhysicalSize<u32>,
    pub(super) visible: bool,
    pub(super) focused: bool,
}

pub(crate) fn create<T: UserEvent>(
    context: &Context<T>,
    pending: PendingWindow<T, HeadlessRuntime<T>>,
) -> Result<DetachedWindow<T, HeadlessRuntime<T>>> {
    if pending.webview.is_some() && pending.label != MAIN {
        return Err(Error::CreateWindow);
    }
    let id = WindowId::from(context.next_id());
    let built: HeadlessWindowBuilder = pending.window_builder;
    let size = (built.width, built.height);
    context.windows.lock().unwrap().insert(
        id,
        WindowState {
            label: pending.label.clone(),
            title: built.title,
            size: PhysicalSize::new(size.0.max(0.0) as u32, size.1.max(0.0) as u32),
            visible: built.visible,
            focused: built.focused,
        },
    );
    let webview = pending.webview.map(|webview| {
        let use_https_scheme = webview.webview_attributes.use_https_scheme;
        DetachedWindowWebview {
            webview: DetachedWebview {
                label: pending.label.clone(),
                dispatcher: create_page(context, id, &pending.label, size, webview),
            },
            use_https_scheme,
        }
    });
    Ok(DetachedWindow {
        id,
        label: pending.label,
        dispatcher: HeadlessWindowDispatcher::new(id, context.clone()),
        webview,
    })
}

pub(crate) fn label_of<T>(context: &Context<T>, id: WindowId) -> Option<String> {
    let windows = context.windows.lock().unwrap();
    windows.get(&id).map(|w| w.label.clone())
}

pub(crate) fn remove<T>(context: &Context<T>, id: WindowId) -> Option<String> {
    context.windows.lock().unwrap().remove(&id).map(|w| w.label)
}

pub(crate) fn size_of<T>(context: &Context<T>, id: WindowId) -> PhysicalSize<u32> {
    let windows = context.windows.lock().unwrap();
    windows.get(&id).map(|w| w.size).unwrap_or_default()
}
