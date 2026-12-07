//! An agent's terminal screen as the Mac's copy of its output draws it, for the
//! steps the Mac drives there for a phone (rewind.rs, agent_status.rs).
use super::RemoteHub;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};

pub(super) const POLL: Duration = Duration::from_millis(60);

pub(super) fn on_screen(hub: &RemoteHub, app: &AppHandle, terminal: &str) -> Vec<String> {
    drawn(hub, app, terminal, crate::agent_dialog::screen_rows)
}

/// What's typed in Claude's input box, None when it's empty: the suggestion
/// Claude shows faint in an empty box doesn't count.
pub(super) fn input_on_screen(hub: &RemoteHub, app: &AppHandle, terminal: &str) -> Option<String> {
    let rows = drawn(hub, app, terminal, crate::agent_dialog::typed_screen_rows);
    crate::agent_rewind::input(&rows)
}

fn drawn(
    hub: &RemoteHub,
    app: &AppHandle,
    terminal: &str,
    rows_of: fn(&str, u16, u16) -> Vec<String>,
) -> Vec<String> {
    let Some((cols, rows)) = dims(app, terminal) else {
        return Vec::new();
    };
    let (output, _) = hub.ring_seed(terminal);
    rows_of(&output, cols, rows)
}

pub(super) fn cols(app: &AppHandle, terminal: &str) -> usize {
    dims(app, terminal).map_or(0, |(cols, _)| cols as usize)
}

fn dims(app: &AppHandle, terminal: &str) -> Option<(u16, u16)> {
    crate::pty::remote_dims(&app.state::<crate::pty::PtyState>(), terminal)
}

/// `read`'s first answer, or None once `within` has gone by.
pub(super) fn until<T>(within: Duration, read: impl Fn() -> Option<T>) -> Option<T> {
    let start = Instant::now();
    loop {
        if let Some(found) = read() {
            return Some(found);
        }
        if start.elapsed() > within {
            return None;
        }
        std::thread::sleep(POLL);
    }
}

pub(super) fn is_claude(hub: &RemoteHub, terminal: &str) -> bool {
    hub.inner
        .agent_sessions
        .lock()
        .unwrap()
        .get(terminal)
        .is_some_and(|s| s.provider == "claude")
}

pub(super) fn gone() -> String {
    "The terminal is closed.".into()
}
