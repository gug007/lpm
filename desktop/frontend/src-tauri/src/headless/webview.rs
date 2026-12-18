use std::borrow::Cow;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use tauri_runtime::dpi::{PhysicalPosition, PhysicalSize, Position, Rect, Size};
use tauri_runtime::webview::{DetachedWebview, PageLoadEvent, PendingWebview, WebviewIpcHandler};
use tauri_runtime::window::{WebviewEvent, WindowId};
use tauri_runtime::{Cookie, Error, Result, UserEvent, WebviewDispatch, WebviewEventId};
use tauri_utils::config::Color;
use url::Url;

use super::page::{Page, PageHooks, Responder};
use super::{Context, HeadlessRuntime};

type Protocol = dyn Fn(&str, http::Request<Vec<u8>>, Responder) + Send + Sync;
type PageLoad = dyn Fn(Url, PageLoadEvent) + Send;

#[derive(Debug, Clone)]
pub struct HeadlessWebviewDispatcher<T: UserEvent> {
    window: WindowId,
    context: Context<T>,
    page: Arc<Page>,
}

/// Only the app's main window has a page here: the in-pane browser, popups and
/// other windows are things to look at, and there is nobody to look.
pub(crate) fn create_child<T: UserEvent>(
    pending: PendingWebview<T, HeadlessRuntime<T>>,
) -> Result<DetachedWebview<T, HeadlessRuntime<T>>> {
    Err(Error::CreateWebview(
        format!("{} can't open on a headless host", pending.label).into(),
    ))
}

pub(crate) fn create_page<T: UserEvent>(
    context: &Context<T>,
    window: WindowId,
    label: &str,
    size: (f64, f64),
    pending: PendingWebview<T, HeadlessRuntime<T>>,
) -> HeadlessWebviewDispatcher<T> {
    let scripts = pending
        .webview_attributes
        .initialization_scripts
        .iter()
        .map(|s| s.script.clone())
        .collect();
    let hooks = Arc::new(Hooks {
        context: context.clone(),
        window,
        label: label.to_string(),
        ipc: Mutex::new(pending.ipc_handler),
        protocols: pending
            .uri_scheme_protocols
            .into_iter()
            .map(|(scheme, handler)| (scheme, Arc::from(handler)))
            .collect(),
        on_load: Mutex::new(pending.on_page_load_handler),
    });
    let page = Page::start(label, pending.url, scripts, size, hooks);
    HeadlessWebviewDispatcher {
        window,
        context: context.clone(),
        page,
    }
}

struct Hooks<T: UserEvent> {
    context: Context<T>,
    window: WindowId,
    label: String,
    ipc: Mutex<Option<WebviewIpcHandler<T, HeadlessRuntime<T>>>>,
    protocols: HashMap<String, Arc<Protocol>>,
    on_load: Mutex<Option<Box<PageLoad>>>,
}

impl<T: UserEvent> PageHooks for Hooks<T> {
    fn ipc(self: Arc<Self>, page: Arc<Page>, url: String, body: String) {
        let webview = DetachedWebview {
            label: self.label.clone(),
            dispatcher: HeadlessWebviewDispatcher {
                window: self.window,
                context: self.context.clone(),
                page,
            },
        };
        let Ok(request) = http::Request::builder().uri(url).body(body) else {
            return;
        };
        let context = self.context.clone();
        let _ = context.run_on_main(Box::new(move || {
            if let Some(handler) = self.ipc.lock().unwrap().as_ref() {
                handler(webview, request);
            }
        }));
    }

    fn fetch(self: Arc<Self>, request: http::Request<Vec<u8>>, respond: Responder) {
        let scheme = request.uri().scheme_str().unwrap_or_default();
        let Some(protocol) = self.protocols.get(scheme).cloned() else {
            let missing = http::Response::builder()
                .status(404)
                .body(Cow::Borrowed(&[][..]));
            if let Ok(missing) = missing {
                respond(missing);
            }
            return;
        };
        let label = self.label.clone();
        let _ = self
            .context
            .run_on_main(Box::new(move || protocol(&label, request, respond)));
    }

    fn loading(self: Arc<Self>, url: &str, finished: bool) {
        let Ok(url) = Url::parse(url) else { return };
        let event = if finished {
            PageLoadEvent::Finished
        } else {
            PageLoadEvent::Started
        };
        let context = self.context.clone();
        let _ = context.run_on_main(Box::new(move || {
            if let Some(handler) = self.on_load.lock().unwrap().as_ref() {
                handler(url, event);
            }
        }));
    }
}

impl<T: UserEvent> WebviewDispatch<T> for HeadlessWebviewDispatcher<T> {
    type Runtime = HeadlessRuntime<T>;

    fn run_on_main_thread<F: FnOnce() + Send + 'static>(&self, f: F) -> Result<()> {
        self.context.run_on_main(Box::new(f))
    }

    fn on_webview_event<F: Fn(&WebviewEvent) + Send + 'static>(&self, _f: F) -> WebviewEventId {
        self.context.next_id()
    }

    fn with_webview<F: FnOnce(Box<dyn std::any::Any>) + Send + 'static>(
        &self,
        _f: F,
    ) -> Result<()> {
        Ok(())
    }

    #[cfg(debug_assertions)]
    fn open_devtools(&self) {}

    #[cfg(debug_assertions)]
    fn close_devtools(&self) {}

    #[cfg(debug_assertions)]
    fn is_devtools_open(&self) -> Result<bool> {
        Ok(false)
    }

    fn set_zoom(&self, _scale_factor: f64) -> Result<()> {
        Ok(())
    }

    fn eval_script<S: Into<String>>(&self, script: S) -> Result<()> {
        self.page.eval(script.into());
        Ok(())
    }

    fn eval_script_with_callback<S: Into<String>>(
        &self,
        script: S,
        callback: impl Fn(String) + Send + 'static,
    ) -> Result<()> {
        self.page
            .eval_with_callback(script.into(), Box::new(callback));
        Ok(())
    }

    fn url(&self) -> Result<String> {
        Ok(self.page.url())
    }

    fn bounds(&self) -> Result<Rect> {
        Ok(Rect {
            position: Position::Physical(PhysicalPosition::new(0, 0)),
            size: Size::Physical(self.size()?),
        })
    }

    fn position(&self) -> Result<PhysicalPosition<i32>> {
        Ok(PhysicalPosition::new(0, 0))
    }

    fn size(&self) -> Result<PhysicalSize<u32>> {
        Ok(super::registry::size_of(&self.context, self.window))
    }

    fn navigate(&self, url: Url) -> Result<()> {
        self.page.navigate(url.to_string());
        Ok(())
    }

    fn reload(&self) -> Result<()> {
        self.page.reload();
        Ok(())
    }

    fn print(&self) -> Result<()> {
        Ok(())
    }

    fn close(&self) -> Result<()> {
        self.page.stop();
        Ok(())
    }

    fn set_bounds(&self, _bounds: Rect) -> Result<()> {
        Ok(())
    }

    fn set_size(&self, _size: Size) -> Result<()> {
        Ok(())
    }

    fn set_position(&self, _position: Position) -> Result<()> {
        Ok(())
    }

    fn set_focus(&self) -> Result<()> {
        Ok(())
    }

    fn reparent(&self, _window_id: WindowId) -> Result<()> {
        Ok(())
    }

    fn cookies(&self) -> Result<Vec<Cookie<'static>>> {
        Ok(Vec::new())
    }

    fn cookies_for_url(&self, _url: Url) -> Result<Vec<Cookie<'static>>> {
        Ok(Vec::new())
    }

    fn set_cookie(&self, _cookie: Cookie<'_>) -> Result<()> {
        Ok(())
    }

    fn delete_cookie(&self, _cookie: Cookie<'_>) -> Result<()> {
        Ok(())
    }

    fn set_auto_resize(&self, _auto_resize: bool) -> Result<()> {
        Ok(())
    }

    fn clear_all_browsing_data(&self) -> Result<()> {
        Ok(())
    }

    fn hide(&self) -> Result<()> {
        Ok(())
    }

    fn show(&self) -> Result<()> {
        Ok(())
    }

    fn set_background_color(&self, _color: Option<Color>) -> Result<()> {
        Ok(())
    }
}
