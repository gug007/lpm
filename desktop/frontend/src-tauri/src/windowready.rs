//! Whether the main window's interface is up and listening for tasks. The window
//! itself outlives its page: while that loads, or after its process ended
//! (webprocess.rs), what is sent to it reaches nobody.
use crate::rt::AppHandle;
use std::sync::{Condvar, Mutex};
use std::time::Duration;
use tauri::Manager;

/// Long enough for a page that just ended to load again.
pub const RELOAD: Duration = Duration::from_secs(10);

static INTERFACE: Interface = Interface::new();

struct Interface {
    up: Mutex<bool>,
    changed: Condvar,
}

impl Interface {
    const fn new() -> Self {
        Interface {
            up: Mutex::new(false),
            changed: Condvar::new(),
        }
    }

    fn set(&self, up: bool) {
        *self.up.lock().unwrap() = up;
        self.changed.notify_all();
    }

    fn wait(&self, limit: Duration) -> bool {
        let up = self.up.lock().unwrap();
        let (up, _) = self
            .changed
            .wait_timeout_while(up, limit, |up| !*up)
            .unwrap();
        *up
    }
}

/// The page started to load, or its process ended.
pub fn down() {
    INTERFACE.set(false);
}

/// The page's listeners are there.
pub fn up() {
    INTERFACE.set(true);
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
    use std::time::Instant;

    #[test]
    fn is_down_until_the_page_listens_and_again_once_it_ends() {
        let interface = Interface::new();
        assert!(!interface.wait(Duration::ZERO));
        interface.set(true);
        assert!(interface.wait(Duration::ZERO));
        interface.set(false);
        assert!(!interface.wait(Duration::from_millis(20)));
    }

    #[test]
    fn a_wait_ends_as_soon_as_the_page_is_back() {
        let interface = Interface::new();
        let started = Instant::now();
        std::thread::scope(|s| {
            s.spawn(|| {
                std::thread::sleep(Duration::from_millis(50));
                interface.set(true);
            });
            assert!(interface.wait(Duration::from_secs(30)));
        });
        assert!(started.elapsed() < Duration::from_secs(10));
    }
}
