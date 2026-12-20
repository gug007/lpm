use tauri_runtime::window::{WindowBuilder, WindowBuilderBase, WindowSizeConstraints};
use tauri_runtime::{Icon, Result};
use tauri_utils::config::{Color, WindowConfig};
use tauri_utils::Theme;

/// What a window is asked to be. Only what the app reads back is kept: nothing
/// is drawn.
#[derive(Debug, Clone)]
pub struct HeadlessWindowBuilder {
    pub(crate) title: String,
    pub(crate) width: f64,
    pub(crate) height: f64,
    pub(crate) visible: bool,
    pub(crate) focused: bool,
    theme: Option<Theme>,
}

impl WindowBuilderBase for HeadlessWindowBuilder {}

impl WindowBuilder for HeadlessWindowBuilder {
    fn new() -> Self {
        HeadlessWindowBuilder {
            title: String::new(),
            width: 800.0,
            height: 600.0,
            visible: true,
            focused: true,
            theme: None,
        }
    }

    fn with_config(config: &WindowConfig) -> Self {
        HeadlessWindowBuilder {
            title: config.title.clone(),
            width: config.width,
            height: config.height,
            visible: config.visible,
            focused: config.focus,
            theme: config.theme,
        }
    }

    fn center(self) -> Self {
        self
    }

    fn position(self, _x: f64, _y: f64) -> Self {
        self
    }

    fn inner_size(mut self, width: f64, height: f64) -> Self {
        self.width = width;
        self.height = height;
        self
    }

    fn min_inner_size(self, _min_width: f64, _min_height: f64) -> Self {
        self
    }

    fn max_inner_size(self, _max_width: f64, _max_height: f64) -> Self {
        self
    }

    fn inner_size_constraints(self, _constraints: WindowSizeConstraints) -> Self {
        self
    }

    fn prevent_overflow(self) -> Self {
        self
    }

    fn prevent_overflow_with_margin(self, _margin: tauri_runtime::dpi::Size) -> Self {
        self
    }

    fn resizable(self, _resizable: bool) -> Self {
        self
    }

    fn maximizable(self, _maximizable: bool) -> Self {
        self
    }

    fn minimizable(self, _minimizable: bool) -> Self {
        self
    }

    fn closable(self, _closable: bool) -> Self {
        self
    }

    fn title<S: Into<String>>(mut self, title: S) -> Self {
        self.title = title.into();
        self
    }

    fn fullscreen(self, _fullscreen: bool) -> Self {
        self
    }

    fn focused(mut self, focused: bool) -> Self {
        self.focused = focused;
        self
    }

    fn focusable(self, _focusable: bool) -> Self {
        self
    }

    fn maximized(self, _maximized: bool) -> Self {
        self
    }

    fn visible(mut self, visible: bool) -> Self {
        self.visible = visible;
        self
    }

    fn transparent(self, _transparent: bool) -> Self {
        self
    }

    fn decorations(self, _decorations: bool) -> Self {
        self
    }

    fn always_on_bottom(self, _always_on_bottom: bool) -> Self {
        self
    }

    fn always_on_top(self, _always_on_top: bool) -> Self {
        self
    }

    fn visible_on_all_workspaces(self, _visible_on_all_workspaces: bool) -> Self {
        self
    }

    fn content_protected(self, _protected: bool) -> Self {
        self
    }

    fn icon(self, _icon: Icon<'_>) -> Result<Self> {
        Ok(self)
    }

    fn skip_taskbar(self, _skip: bool) -> Self {
        self
    }

    fn window_classname<S: Into<String>>(self, _classname: S) -> Self {
        self
    }

    fn no_redirection_bitmap(self, _enable: bool) -> Self {
        self
    }

    fn shadow(self, _enable: bool) -> Self {
        self
    }

    fn transient_for(self, _parent: &impl gtk::prelude::IsA<gtk::Window>) -> Self {
        self
    }

    fn theme(mut self, theme: Option<Theme>) -> Self {
        self.theme = theme;
        self
    }

    fn has_icon(&self) -> bool {
        false
    }

    fn get_theme(&self) -> Option<Theme> {
        self.theme
    }

    fn background_color(self, _color: Color) -> Self {
        self
    }
}
