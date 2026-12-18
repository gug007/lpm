//! A Tauri runtime with no display, for a Linux server: the `headless` build.
//! Windows are records with nothing drawn; the main window's page runs out of
//! sight in Node (page.rs), and what Tauri hands a page or takes from one goes
//! through it the way the system webview would carry it. The rest of the app,
//! the page included, is the same program a desktop runs. Shaped after Tauri's
//! own runtime for tests (tauri::test::MockRuntime).
#[cfg(not(target_os = "linux"))]
compile_error!("the headless build is for Linux hosts");

mod builder;
mod handle;
mod page;
mod registry;
mod webview;
mod window;

use std::collections::HashMap;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::{Arc, Mutex};
use std::thread::ThreadId;

use tauri_runtime::webview::{DetachedWebview, PendingWebview};
use tauri_runtime::window::{DetachedWindow, PendingWindow, RawWindow, WindowEvent, WindowId};
use tauri_runtime::{
    DeviceEventFilter, Error, ExitRequestedEventAction, Result, RunEvent, Runtime, RuntimeInitArgs,
    UserEvent,
};
use tauri_utils::Theme;

pub use handle::{EventProxy, HeadlessHandle};
pub use webview::HeadlessWebviewDispatcher;
pub use window::HeadlessWindowDispatcher;

pub(crate) enum Message<T> {
    Task(Box<dyn FnOnce() + Send>),
    User(T),
    CloseWindow(WindowId),
    DestroyWindow(WindowId),
    Exit(i32),
}

/// What every window, webview and handle shares with the loop that runs them.
#[derive(Clone)]
pub struct Context<T> {
    tx: Sender<Message<T>>,
    main_thread: ThreadId,
    pub(crate) windows: Arc<Mutex<HashMap<WindowId, registry::WindowState>>>,
    next_id: Arc<AtomicU32>,
}

impl<T> std::fmt::Debug for Context<T> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Context").finish()
    }
}

impl<T: UserEvent> Context<T> {
    /// Runs `task` on the loop's thread: at once when already there, as the
    /// system webview's runtime does, so a task waiting on another can't stall it.
    pub(crate) fn run_on_main(&self, task: Box<dyn FnOnce() + Send>) -> Result<()> {
        if std::thread::current().id() == self.main_thread {
            task();
            return Ok(());
        }
        self.send(Message::Task(task))
    }

    pub(crate) fn send(&self, message: Message<T>) -> Result<()> {
        self.tx
            .send(message)
            .map_err(|_| Error::FailedToSendMessage)
    }

    pub(crate) fn next_id(&self) -> u32 {
        self.next_id.fetch_add(1, Ordering::Relaxed)
    }
}

#[derive(Debug)]
pub struct HeadlessRuntime<T: UserEvent> {
    context: Context<T>,
    rx: Receiver<Message<T>>,
}

impl<T: UserEvent> HeadlessRuntime<T> {
    fn init() -> Self {
        let (tx, rx) = channel();
        HeadlessRuntime {
            context: Context {
                tx,
                main_thread: std::thread::current().id(),
                windows: Default::default(),
                next_id: Arc::new(AtomicU32::new(1)),
            },
            rx,
        }
    }

    /// Hands `callback` the loop's events until an exit goes unprevented, and
    /// returns the code that exit asked for.
    fn turn<F: FnMut(RunEvent<T>)>(&self, callback: &mut F) -> i32 {
        callback(RunEvent::Ready);
        let mut code = 0;
        while let Ok(message) = self.rx.recv() {
            if self.handle(message, callback, &mut code) {
                break;
            }
        }
        callback(RunEvent::Exit);
        code
    }

    /// True once an exit goes unprevented; `code` keeps what an exit asked for.
    fn handle<F: FnMut(RunEvent<T>)>(
        &self,
        message: Message<T>,
        callback: &mut F,
        code: &mut i32,
    ) -> bool {
        match message {
            Message::Task(task) => {
                task();
                false
            }
            Message::User(event) => {
                callback(RunEvent::UserEvent(event));
                false
            }
            Message::CloseWindow(id) => self.close(id, callback),
            Message::DestroyWindow(id) => self.destroy(id, callback),
            Message::Exit(asked) => {
                *code = asked;
                exit_allowed(Some(asked), callback)
            }
        }
    }

    fn close<F: FnMut(RunEvent<T>)>(&self, id: WindowId, callback: &mut F) -> bool {
        let Some(label) = registry::label_of(&self.context, id) else {
            return false;
        };
        let (signal_tx, signal_rx) = channel();
        callback(RunEvent::WindowEvent {
            label,
            event: WindowEvent::CloseRequested { signal_tx },
        });
        if matches!(signal_rx.try_recv(), Ok(true)) {
            return false;
        }
        self.destroy(id, callback)
    }

    fn destroy<F: FnMut(RunEvent<T>)>(&self, id: WindowId, callback: &mut F) -> bool {
        let Some(closed) = registry::remove(&self.context, id) else {
            return false;
        };
        callback(RunEvent::WindowEvent {
            label: closed,
            event: WindowEvent::Destroyed,
        });
        self.context.windows.lock().unwrap().is_empty() && exit_allowed(None, callback)
    }
}

fn exit_allowed<T: UserEvent, F: FnMut(RunEvent<T>)>(code: Option<i32>, callback: &mut F) -> bool {
    let (tx, rx) = channel();
    callback(RunEvent::ExitRequested { code, tx });
    !matches!(rx.try_recv(), Ok(ExitRequestedEventAction::Prevent))
}

impl<T: UserEvent> Runtime<T> for HeadlessRuntime<T> {
    type WindowDispatcher = HeadlessWindowDispatcher<T>;
    type WebviewDispatcher = HeadlessWebviewDispatcher<T>;
    type Handle = HeadlessHandle<T>;
    type EventLoopProxy = EventProxy<T>;

    fn new(_args: RuntimeInitArgs) -> Result<Self> {
        Ok(Self::init())
    }

    fn new_any_thread(_args: RuntimeInitArgs) -> Result<Self> {
        Ok(Self::init())
    }

    fn create_proxy(&self) -> EventProxy<T> {
        EventProxy {
            context: self.context.clone(),
        }
    }

    fn handle(&self) -> Self::Handle {
        HeadlessHandle {
            context: self.context.clone(),
        }
    }

    fn create_window<F: Fn(RawWindow<'_>) + Send + 'static>(
        &self,
        pending: PendingWindow<T, Self>,
        _after_window_creation: Option<F>,
    ) -> Result<DetachedWindow<T, Self>> {
        registry::create(&self.context, pending)
    }

    fn create_webview(
        &self,
        _window_id: WindowId,
        pending: PendingWebview<T, Self>,
    ) -> Result<DetachedWebview<T, Self>> {
        webview::create_child(pending)
    }

    fn primary_monitor(&self) -> Option<tauri_runtime::monitor::Monitor> {
        None
    }

    fn monitor_from_point(&self, _x: f64, _y: f64) -> Option<tauri_runtime::monitor::Monitor> {
        None
    }

    fn available_monitors(&self) -> Vec<tauri_runtime::monitor::Monitor> {
        Vec::new()
    }

    fn set_theme(&self, _theme: Option<Theme>) {}

    fn set_device_event_filter(&mut self, _filter: DeviceEventFilter) {}

    fn run_iteration<F: FnMut(RunEvent<T>)>(&mut self, mut callback: F) {
        while let Ok(message) = self.rx.try_recv() {
            self.handle(message, &mut callback, &mut 0);
        }
    }

    fn run_return<F: FnMut(RunEvent<T>) + 'static>(self, mut callback: F) -> i32 {
        self.turn(&mut callback)
    }

    /// Like the system webview's loop, this one ends the process when it ends.
    fn run<F: FnMut(RunEvent<T>) + 'static>(self, mut callback: F) {
        let code = self.turn(&mut callback);
        std::process::exit(code);
    }

    fn cursor_position(&self) -> Result<tauri_runtime::dpi::PhysicalPosition<f64>> {
        Ok(tauri_runtime::dpi::PhysicalPosition::new(0.0, 0.0))
    }
}
