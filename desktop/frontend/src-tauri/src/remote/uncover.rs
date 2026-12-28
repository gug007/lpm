//! A question Claude asks behind something else on its terminal — its detailed
//! view, a panel left open, unsent text — which nothing can read until the key
//! that takes that away. Pressed for whoever asks to see the question, never
//! while somebody is at the terminal, and not for an alert, which nobody asked for.
use super::{agent_screen, RemoteHub};
use crate::agent_box::LEAVE_VIEW;
use crate::agent_dialog::cover_key;
use crate::agentkind::AgentKind;
use crate::rt::AppHandle;
use crate::status::now_millis;
use std::collections::hash_map::DefaultHasher;
use std::collections::HashMap;
use std::hash::{Hash, Hasher};
use std::sync::{LazyLock, Mutex};
use std::time::Duration;
use tauri::Emitter;

const APART_MS: i64 = 1_500;
/// Somebody who typed this lately is still at it.
const AT_IT_MS: i64 = 10_000;
/// Claude draws the question within this.
const DRAWN: Duration = Duration::from_millis(600);

/// When a key last went to a terminal, and the screen it was pressed on.
static PRESSED: LazyLock<Mutex<HashMap<String, (i64, u64)>>> = LazyLock::new(Default::default);

/// Presses the key that uncovers what the agent reporting under `key` asks on
/// `terminal`, and gives it a moment to show. Whether it did.
pub(super) fn press(hub: &RemoteHub, app: &AppHandle, terminal: &str, key: &str) -> bool {
    if AgentKind::of_key(key) != Some(AgentKind::Claude) || super::shells_turn::has(app, terminal) {
        return false;
    }
    let now = now_millis();
    let typed = crate::typinghere::last(terminal);
    let pressed = uncover(hub, terminal, now, typed, |keys| {
        // A window that shows the terminal uncovers it too (useUncoverQuestion.ts).
        let _ = app.emit(&format!("pty-uncover-{terminal}"), keys);
        crate::pty::remote_press(app, terminal, keys).is_ok()
    });
    pressed && agent_screen::until(DRAWN, || super::dialog::on_screen(hub, terminal)).is_some()
}

pub(super) fn forget(terminal: &str) {
    PRESSED.lock().unwrap().remove(terminal);
}

fn uncover(
    hub: &RemoteHub,
    terminal: &str,
    now: i64,
    typed: i64,
    press: impl FnOnce(&str) -> bool,
) -> bool {
    let rows = agent_screen::on_screen(hub, terminal);
    let Some(key) = cover_key(&rows) else {
        return false;
    };
    takes_turn(terminal, key, &rows, now, typed) && press(key)
}

/// Whether `key` may go to `terminal` now, and none again for a while. Esc and
/// Ctrl+S never go twice to the same screen: Claude may only be late to draw, and
/// a second one would turn down the question or lose the text put aside.
fn takes_turn(terminal: &str, key: &str, rows: &[String], now: i64, typed: i64) -> bool {
    if now - typed < AT_IT_MS {
        return false;
    }
    let mut hasher = DefaultHasher::new();
    rows.hash(&mut hasher);
    let screen = hasher.finish();
    let mut pressed = PRESSED.lock().unwrap();
    if let Some(&(at, on)) = pressed.get(terminal) {
        if now - at < APART_MS || (key != LEAVE_VIEW && on == screen) {
            return false;
        }
    }
    pressed.insert(terminal.to_string(), (now, screen));
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    const ESC: &str = "\x1b";

    fn turn(terminal: &str, key: &str, screen: &str, now: i64, typed: i64) -> bool {
        takes_turn(terminal, key, &[screen.to_string()], now, typed)
    }

    #[test]
    fn a_key_goes_at_most_every_second_and_a_half() {
        let t = "uncover-apart";
        assert!(turn(t, LEAVE_VIEW, "a", 100_000, 0));
        assert!(!turn(t, LEAVE_VIEW, "a", 100_000 + APART_MS - 1, 0));
        assert!(turn(t, LEAVE_VIEW, "a", 100_000 + APART_MS, 0));
        assert!(turn("uncover-other", LEAVE_VIEW, "a", 100_000, 0));
    }

    #[test]
    fn esc_never_goes_twice_to_the_same_screen() {
        let t = "uncover-same";
        assert!(turn(t, ESC, "config", 100_000, 0));
        assert!(!turn(t, ESC, "config", 200_000, 0));
        assert!(turn(t, ESC, "config, search left", 200_000, 0));
    }

    #[test]
    fn nothing_is_pressed_while_somebody_types_there() {
        let t = "uncover-typing";
        assert!(!turn(t, ESC, "a", 100_000, 100_000 - AT_IT_MS + 1));
        assert!(
            turn(t, ESC, "a", 100_000, 100_000 - AT_IT_MS),
            "and none was used up"
        );
    }
}
