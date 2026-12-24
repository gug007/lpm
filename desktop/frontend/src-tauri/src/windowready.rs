//! Whether the main window's interface is up and listening for tasks. The window
//! itself outlives its page: while that loads, or after its process ended
//! (webprocess.rs), what is sent to it reaches nobody.
use crate::rt::AppHandle;
use std::sync::{Condvar, Mutex};
use std::time::{Duration, Instant};
use tauri::Manager;

/// Long enough for a page that just ended to load again.
pub const RELOAD: Duration = Duration::from_secs(10);

/// Heard by src/windowReady.ts, which answers with `up`.
const ASK: &str = "window.dispatchEvent(new Event('lpm-window-ready'))";
const ASK_EVERY: Duration = Duration::from_secs(2);
const ASK_OFTEN_FOR: Duration = Duration::from_secs(5 * 60);
const ASK_RARELY: Duration = Duration::from_secs(30);

static INTERFACE: Interface = Interface::new();

struct State {
    up: bool,
    asking: bool,
}

struct Interface {
    state: Mutex<State>,
    changed: Condvar,
}

impl Interface {
    const fn new() -> Self {
        Interface {
            state: Mutex::new(State {
                up: false,
                asking: false,
            }),
            changed: Condvar::new(),
        }
    }

    fn up(&self) {
        self.state.lock().unwrap().up = true;
        self.changed.notify_all();
    }

    /// Whether the caller is to ask the page until it is up; nobody does yet.
    fn down(&self) -> bool {
        let mut state = self.state.lock().unwrap();
        state.up = false;
        !std::mem::replace(&mut state.asking, true)
    }

    fn wait(&self, limit: Duration) -> bool {
        let state = self.state.lock().unwrap();
        let (state, _) = self
            .changed
            .wait_timeout_while(state, limit, |s| !s.up)
            .unwrap();
        state.up
    }

    /// `wait` for the one asking: the page being up ends the asking with it, so
    /// a `down` right after finds nobody asking.
    fn unanswered(&self, limit: Duration) -> bool {
        let state = self.state.lock().unwrap();
        let (mut state, _) = self
            .changed
            .wait_timeout_while(state, limit, |s| !s.up)
            .unwrap();
        state.asking = !state.up;
        state.asking
    }
}

/// The page started to load, or its process ended. macOS freezes a page nobody
/// sees, even one still loading, so it is asked until it answers: each ask wakes
/// it, and one that is up but wasn't heard says so again.
pub fn down(app: &AppHandle) {
    if !INTERFACE.down() {
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        let since = Instant::now();
        while INTERFACE.unanswered(if since.elapsed() < ASK_OFTEN_FOR {
            ASK_EVERY
        } else {
            ASK_RARELY
        }) {
            if let Some(page) = app.get_webview("main") {
                let _ = page.eval(ASK);
            }
        }
    });
}

/// The page's listeners are there.
pub fn up() {
    INTERFACE.up();
}

pub fn ready(app: &AppHandle) -> bool {
    wait(app, Duration::ZERO)
}

/// `ready`, giving a page that is on its way up to `limit` to get there. Not for
/// the main thread, which that page needs to load.
pub fn wait(app: &AppHandle, limit: Duration) -> bool {
    app.get_window("main").is_some() && INTERFACE.wait(limit)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn is_down_until_the_page_listens_and_again_once_it_ends() {
        let interface = Interface::new();
        assert!(!interface.wait(Duration::ZERO));
        interface.up();
        assert!(interface.wait(Duration::ZERO));
        interface.down();
        assert!(!interface.wait(Duration::from_millis(20)));
    }

    #[test]
    fn a_wait_ends_as_soon_as_the_page_is_back() {
        let interface = Interface::new();
        let started = Instant::now();
        std::thread::scope(|s| {
            s.spawn(|| {
                std::thread::sleep(Duration::from_millis(50));
                interface.up();
            });
            assert!(interface.wait(Duration::from_secs(30)));
        });
        assert!(started.elapsed() < Duration::from_secs(10));
    }

    #[test]
    fn a_page_is_asked_until_it_answers_by_one_at_a_time() {
        let interface = Interface::new();
        assert!(interface.down());
        assert!(!interface.down());
        assert!(interface.unanswered(Duration::from_millis(1)));
        assert!(interface.unanswered(Duration::from_millis(1)));
        interface.up();
        assert!(!interface.unanswered(Duration::from_secs(30)));
    }

    #[test]
    fn a_load_reported_after_the_page_answered_has_it_asked_again() {
        let interface = Interface::new();
        assert!(interface.down());
        interface.up();
        assert!(!interface.unanswered(Duration::ZERO));
        assert!(interface.down());
        assert!(interface.unanswered(Duration::from_millis(1)));
    }
}
