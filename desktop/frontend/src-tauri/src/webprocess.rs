//! Brings a window's page back when its web process ends: a graphics driver
//! fault, the kernel out of memory. WebKitGTK leaves the window up on the last
//! frame it drew, with nothing behind it to open a tab. Tauri loads the page
//! again by itself on macOS only.
use std::time::{Duration, Instant};

/// A page that lasted this long ended for a new reason, not the last one again.
const SETTLED: Duration = Duration::from_secs(10 * 60);
const LONGEST_WAIT: Duration = Duration::from_secs(60);

/// How long to leave a page before loading it again: not at all at first, then
/// longer each time it ends soon after. It never gives up, as a host has nobody
/// there to start lpm over.
#[derive(Default)]
pub(crate) struct Reloads {
    ended: Option<Instant>,
    again: u32,
}

impl Reloads {
    pub(crate) fn wait(&mut self, now: Instant) -> Duration {
        let settled = self
            .ended
            .is_none_or(|ended| now.duration_since(ended) >= SETTLED);
        self.ended = Some(now);
        self.again = if settled { 0 } else { self.again + 1 };
        match self.again {
            0 => Duration::ZERO,
            n => Duration::from_secs(1 << (n - 1).min(6)).min(LONGEST_WAIT),
        }
    }
}

#[cfg(all(target_os = "linux", feature = "desktop"))]
pub fn reload_when_ended(win: &crate::rt::WebviewWindow) {
    use gtk::glib::{self, prelude::ObjectExt};
    use std::cell::RefCell;
    use webkit2gtk::{BackForwardListExt, WebProcessTerminationReason as Reason, WebViewExt};

    let label = win.label().to_string();
    let app = tauri::Manager::app_handle(win).clone();
    let _ = win.with_webview(move |pv| {
        let view = pv.inner();
        let first_page = view.uri();
        let reloads = RefCell::new(Reloads::default());
        view.connect_web_process_terminated(move |view, reason| {
            if label == "main" {
                crate::windowready::down(&app);
            }
            let why = match reason {
                Reason::Crashed => "crashed",
                Reason::ExceededMemoryLimit => "ran out of memory",
                _ => "was ended",
            };
            let wait = reloads.borrow_mut().wait(Instant::now());
            eprintln!(
                "warning: the web process of the {label} window {why}; loading its page again in {}s",
                wait.as_secs()
            );
            let (view, first_page) = (view.downgrade(), first_page.clone());
            glib::timeout_add_local_once(wait, move || {
                let Some(view) = view.upgrade() else { return };
                let loaded = view
                    .back_forward_list()
                    .is_some_and(|list| list.current_item().is_some());
                match first_page {
                    // Nothing to reload when it ended before its first page was in.
                    Some(page) if !loaded => view.load_uri(&page),
                    _ => view.reload(),
                }
            });
        });
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn secs(n: u64) -> Duration {
        Duration::from_secs(n)
    }

    #[test]
    fn a_page_that_keeps_ending_is_left_longer_each_time_but_never_for_good() {
        let mut reloads = Reloads::default();
        let mut now = Instant::now();
        let mut waits = Vec::new();
        for _ in 0..40 {
            let wait = reloads.wait(now);
            waits.push(wait.as_secs());
            now += wait + secs(1);
        }
        assert_eq!(waits[..9], [0, 1, 2, 4, 8, 16, 32, 60, 60]);
        assert!(waits[9..].iter().all(|w| *w == 60));
    }

    #[test]
    fn a_page_that_lasted_comes_back_at_once() {
        let mut reloads = Reloads::default();
        let now = Instant::now();
        assert_eq!(reloads.wait(now), secs(0));
        assert_eq!(reloads.wait(now + secs(5)), secs(1));
        assert_eq!(reloads.wait(now + secs(5) + SETTLED), secs(0));
        assert_eq!(reloads.wait(now + secs(6) + SETTLED), secs(1));
    }
}
