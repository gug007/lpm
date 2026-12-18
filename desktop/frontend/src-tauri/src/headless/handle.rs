use tauri_runtime::dpi::PhysicalPosition;
use tauri_runtime::monitor::Monitor;
use tauri_runtime::webview::{DetachedWebview, PendingWebview};
use tauri_runtime::window::{DetachedWindow, PendingWindow, RawWindow, WindowId};
use tauri_runtime::{DeviceEventFilter, Error, EventLoopProxy, Result, RuntimeHandle, UserEvent};
use tauri_utils::Theme;

use super::{Context, HeadlessRuntime, Message};

#[derive(Debug, Clone)]
pub struct HeadlessHandle<T: UserEvent> {
    pub(super) context: Context<T>,
}

impl<T: UserEvent> RuntimeHandle<T> for HeadlessHandle<T> {
    type Runtime = HeadlessRuntime<T>;

    fn create_proxy(&self) -> EventProxy<T> {
        EventProxy {
            context: self.context.clone(),
        }
    }

    fn request_exit(&self, code: i32) -> Result<()> {
        self.context.send(Message::Exit(code))
    }

    fn create_window<F: Fn(RawWindow<'_>) + Send + 'static>(
        &self,
        pending: PendingWindow<T, Self::Runtime>,
        _after_window_creation: Option<F>,
    ) -> Result<DetachedWindow<T, Self::Runtime>> {
        super::registry::create(&self.context, pending)
    }

    fn create_webview(
        &self,
        _window_id: WindowId,
        pending: PendingWebview<T, Self::Runtime>,
    ) -> Result<DetachedWebview<T, Self::Runtime>> {
        super::webview::create_child(pending)
    }

    fn run_on_main_thread<F: FnOnce() + Send + 'static>(&self, f: F) -> Result<()> {
        self.context.run_on_main(Box::new(f))
    }

    fn display_handle(
        &self,
    ) -> std::result::Result<raw_window_handle::DisplayHandle<'_>, raw_window_handle::HandleError>
    {
        Err(raw_window_handle::HandleError::NotSupported)
    }

    fn primary_monitor(&self) -> Result<Option<Monitor>> {
        Ok(None)
    }

    fn monitor_from_point(&self, _x: f64, _y: f64) -> Result<Option<Monitor>> {
        Ok(None)
    }

    fn available_monitors(&self) -> Result<Vec<Monitor>> {
        Ok(Vec::new())
    }

    fn set_theme(&self, _theme: Option<Theme>) {}

    fn set_device_event_filter(&self, _filter: DeviceEventFilter) {}

    fn cursor_position(&self) -> Result<PhysicalPosition<f64>> {
        Ok(PhysicalPosition::new(0.0, 0.0))
    }
}

/// Carries the app's own events to the loop, as the system webview's proxy does.
#[derive(Debug, Clone)]
pub struct EventProxy<T: UserEvent> {
    pub(super) context: Context<T>,
}

impl<T: UserEvent> EventLoopProxy<T> for EventProxy<T> {
    fn send_event(&self, event: T) -> Result<()> {
        self.context
            .send(Message::User(event))
            .map_err(|_| Error::EventLoopClosed)
    }
}
