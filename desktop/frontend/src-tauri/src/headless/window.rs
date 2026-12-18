use tauri_runtime::dpi::{PhysicalPosition, PhysicalSize, Position, Size};
use tauri_runtime::monitor::Monitor;
use tauri_runtime::webview::{DetachedWebview, PendingWebview};
use tauri_runtime::window::{
    CursorIcon, DetachedWindow, PendingWindow, RawWindow, WindowEvent, WindowId,
    WindowSizeConstraints,
};
use tauri_runtime::{
    Error, Icon, ProgressBarState, ResizeDirection, Result, UserAttentionType, UserEvent,
    WindowDispatch, WindowEventId,
};
use tauri_utils::config::Color;
use tauri_utils::{Theme, TitleBarStyle};

use super::builder::HeadlessWindowBuilder;
use super::registry::WindowState;
use super::{Context, HeadlessRuntime, Message};

#[derive(Debug, Clone)]
pub struct HeadlessWindowDispatcher<T: UserEvent> {
    id: WindowId,
    context: Context<T>,
}

impl<T: UserEvent> HeadlessWindowDispatcher<T> {
    pub(super) fn new(id: WindowId, context: Context<T>) -> Self {
        HeadlessWindowDispatcher { id, context }
    }

    fn read<R>(&self, f: impl FnOnce(&WindowState) -> R) -> Result<R> {
        let windows = self.context.windows.lock().unwrap();
        windows.get(&self.id).map(f).ok_or(Error::WindowNotFound)
    }

    fn write(&self, f: impl FnOnce(&mut WindowState)) -> Result<()> {
        let mut windows = self.context.windows.lock().unwrap();
        windows
            .get_mut(&self.id)
            .map(f)
            .ok_or(Error::WindowNotFound)
    }
}

impl<T: UserEvent> WindowDispatch<T> for HeadlessWindowDispatcher<T> {
    type Runtime = HeadlessRuntime<T>;
    type WindowBuilder = HeadlessWindowBuilder;

    fn run_on_main_thread<F: FnOnce() + Send + 'static>(&self, f: F) -> Result<()> {
        self.context.run_on_main(Box::new(f))
    }

    fn on_window_event<F: Fn(&WindowEvent) + Send + 'static>(&self, _f: F) -> WindowEventId {
        self.context.next_id()
    }

    fn scale_factor(&self) -> Result<f64> {
        Ok(1.0)
    }

    fn inner_position(&self) -> Result<PhysicalPosition<i32>> {
        Ok(PhysicalPosition::new(0, 0))
    }

    fn outer_position(&self) -> Result<PhysicalPosition<i32>> {
        Ok(PhysicalPosition::new(0, 0))
    }

    fn inner_size(&self) -> Result<PhysicalSize<u32>> {
        self.read(|w| w.size)
    }

    fn outer_size(&self) -> Result<PhysicalSize<u32>> {
        self.read(|w| w.size)
    }

    fn is_fullscreen(&self) -> Result<bool> {
        Ok(false)
    }

    fn is_minimized(&self) -> Result<bool> {
        Ok(false)
    }

    fn is_maximized(&self) -> Result<bool> {
        Ok(false)
    }

    fn is_focused(&self) -> Result<bool> {
        self.read(|w| w.focused)
    }

    fn is_decorated(&self) -> Result<bool> {
        Ok(false)
    }

    fn is_resizable(&self) -> Result<bool> {
        Ok(false)
    }

    fn is_maximizable(&self) -> Result<bool> {
        Ok(false)
    }

    fn is_minimizable(&self) -> Result<bool> {
        Ok(false)
    }

    fn is_closable(&self) -> Result<bool> {
        Ok(true)
    }

    fn is_visible(&self) -> Result<bool> {
        self.read(|w| w.visible)
    }

    fn is_enabled(&self) -> Result<bool> {
        Ok(true)
    }

    fn is_always_on_top(&self) -> Result<bool> {
        Ok(false)
    }

    fn title(&self) -> Result<String> {
        self.read(|w| w.title.clone())
    }

    fn current_monitor(&self) -> Result<Option<Monitor>> {
        Ok(None)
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

    fn theme(&self) -> Result<Theme> {
        Ok(Theme::Dark)
    }

    fn gtk_window(&self) -> Result<gtk::ApplicationWindow> {
        Err(Error::WindowNotFound)
    }

    fn default_vbox(&self) -> Result<gtk::Box> {
        Err(Error::WindowNotFound)
    }

    fn window_handle(
        &self,
    ) -> std::result::Result<raw_window_handle::WindowHandle<'_>, raw_window_handle::HandleError>
    {
        Err(raw_window_handle::HandleError::NotSupported)
    }

    fn center(&self) -> Result<()> {
        Ok(())
    }

    fn request_user_attention(&self, _request_type: Option<UserAttentionType>) -> Result<()> {
        Ok(())
    }

    fn create_window<F: Fn(RawWindow<'_>) + Send + 'static>(
        &mut self,
        pending: PendingWindow<T, Self::Runtime>,
        _after_window_creation: Option<F>,
    ) -> Result<DetachedWindow<T, Self::Runtime>> {
        super::registry::create(&self.context, pending)
    }

    fn create_webview(
        &mut self,
        pending: PendingWebview<T, Self::Runtime>,
    ) -> Result<DetachedWebview<T, Self::Runtime>> {
        super::webview::create_child(pending)
    }

    fn set_resizable(&self, _resizable: bool) -> Result<()> {
        Ok(())
    }

    fn set_maximizable(&self, _maximizable: bool) -> Result<()> {
        Ok(())
    }

    fn set_minimizable(&self, _minimizable: bool) -> Result<()> {
        Ok(())
    }

    fn set_closable(&self, _closable: bool) -> Result<()> {
        Ok(())
    }

    fn set_title<S: Into<String>>(&self, title: S) -> Result<()> {
        let title = title.into();
        self.write(|w| w.title = title)
    }

    fn maximize(&self) -> Result<()> {
        Ok(())
    }

    fn unmaximize(&self) -> Result<()> {
        Ok(())
    }

    fn minimize(&self) -> Result<()> {
        Ok(())
    }

    fn unminimize(&self) -> Result<()> {
        Ok(())
    }

    fn show(&self) -> Result<()> {
        self.write(|w| w.visible = true)
    }

    fn hide(&self) -> Result<()> {
        self.write(|w| w.visible = false)
    }

    fn close(&self) -> Result<()> {
        self.context.send(Message::CloseWindow(self.id))
    }

    fn destroy(&self) -> Result<()> {
        self.context.send(Message::DestroyWindow(self.id))
    }

    fn set_decorations(&self, _decorations: bool) -> Result<()> {
        Ok(())
    }

    fn set_shadow(&self, _shadow: bool) -> Result<()> {
        Ok(())
    }

    fn set_always_on_bottom(&self, _always_on_bottom: bool) -> Result<()> {
        Ok(())
    }

    fn set_always_on_top(&self, _always_on_top: bool) -> Result<()> {
        Ok(())
    }

    fn set_visible_on_all_workspaces(&self, _visible_on_all_workspaces: bool) -> Result<()> {
        Ok(())
    }

    fn set_content_protected(&self, _protected: bool) -> Result<()> {
        Ok(())
    }

    fn set_size(&self, _size: Size) -> Result<()> {
        Ok(())
    }

    fn set_min_size(&self, _size: Option<Size>) -> Result<()> {
        Ok(())
    }

    fn set_max_size(&self, _size: Option<Size>) -> Result<()> {
        Ok(())
    }

    fn set_size_constraints(&self, _constraints: WindowSizeConstraints) -> Result<()> {
        Ok(())
    }

    fn set_position(&self, _position: Position) -> Result<()> {
        Ok(())
    }

    fn set_fullscreen(&self, _fullscreen: bool) -> Result<()> {
        Ok(())
    }

    fn set_fullscreen_on_monitor(&self, _position: PhysicalPosition<f64>) -> Result<()> {
        Ok(())
    }

    fn set_focus(&self) -> Result<()> {
        self.write(|w| w.focused = true)
    }

    fn set_focusable(&self, _focusable: bool) -> Result<()> {
        Ok(())
    }

    fn set_icon(&self, _icon: Icon<'_>) -> Result<()> {
        Ok(())
    }

    fn set_skip_taskbar(&self, _skip: bool) -> Result<()> {
        Ok(())
    }

    fn set_cursor_grab(&self, _grab: bool) -> Result<()> {
        Ok(())
    }

    fn set_cursor_visible(&self, _visible: bool) -> Result<()> {
        Ok(())
    }

    fn set_cursor_icon(&self, _icon: CursorIcon) -> Result<()> {
        Ok(())
    }

    fn set_cursor_position<Pos: Into<Position>>(&self, _position: Pos) -> Result<()> {
        Ok(())
    }

    fn set_ignore_cursor_events(&self, _ignore: bool) -> Result<()> {
        Ok(())
    }

    fn start_dragging(&self) -> Result<()> {
        Ok(())
    }

    fn start_resize_dragging(&self, _direction: ResizeDirection) -> Result<()> {
        Ok(())
    }

    fn set_progress_bar(&self, _progress_state: ProgressBarState) -> Result<()> {
        Ok(())
    }

    fn set_badge_count(
        &self,
        _count: Option<i64>,
        _desktop_filename: Option<String>,
    ) -> Result<()> {
        Ok(())
    }

    fn set_badge_label(&self, _label: Option<String>) -> Result<()> {
        Ok(())
    }

    fn set_overlay_icon(&self, _icon: Option<Icon<'_>>) -> Result<()> {
        Ok(())
    }

    fn set_title_bar_style(&self, _style: TitleBarStyle) -> Result<()> {
        Ok(())
    }

    fn set_traffic_light_position(&self, _position: Position) -> Result<()> {
        Ok(())
    }

    fn set_theme(&self, _theme: Option<Theme>) -> Result<()> {
        Ok(())
    }

    fn set_enabled(&self, _enabled: bool) -> Result<()> {
        Ok(())
    }

    fn set_background_color(&self, _color: Option<Color>) -> Result<()> {
        Ok(())
    }
}
