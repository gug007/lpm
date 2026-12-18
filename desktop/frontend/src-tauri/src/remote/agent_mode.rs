//! Claude Code's permission mode in a tab's chat on a phone: the one its screen
//! names, and `setAgentMode`, which switches it the way a person does. ⇧⇥ goes
//! round the modes in an order of Claude's own, so each press is read back off
//! the screen before the next.
use super::agent_screen::{gone, input_on_screen, is_claude, on_screen, until};
use super::RemoteHub;
use crate::agent_rewind::shows_input;
use crate::agent_screen_mode::{self as screen, Mode, ShownMode};
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::collections::HashSet;
use std::sync::mpsc::SyncSender;
use std::sync::{LazyLock, Mutex};
use std::time::Duration;

const BACK_TAB: &str = "\x1b[Z";
/// Claude names the next mode well inside this.
const SWITCHES: Duration = Duration::from_millis(1500);
/// More than the modes there are, so a round that never comes back ends.
const PRESSES: usize = 8;

const COVERED: &str =
    "Claude Code is showing something else right now. Answer or close it, then switch the mode.";
const UNCONFIRMED: &str = "Claude Code didn't say it switched. Check its mode in the terminal.";

/// The tabs whose Claude has been in Auto, which not every account has.
static AUTO: LazyLock<Mutex<HashSet<String>>> = LazyLock::new(Default::default);
/// One switch at a time: two would press past each other.
static SWITCHING: Mutex<()> = Mutex::new(());

pub(super) fn forget(terminal: &str) {
    AUTO.lock().unwrap().remove(terminal);
}

/// The mode `rows` names. While something covers it, a question or what's typed
/// in the input box, it's still the one shown `last`.
pub(super) fn shown(
    hub: &RemoteHub,
    terminal: &str,
    rows: &[String],
    last: Option<ShownMode>,
) -> Option<ShownMode> {
    match screen::read(rows) {
        Some(mode) => Some(noted(terminal, mode)),
        None if !shows_input(rows) || input_on_screen(hub, terminal).is_some() => last,
        None => None,
    }
}

fn noted(terminal: &str, mode: Mode) -> ShownMode {
    let mut seen = AUTO.lock().unwrap();
    if mode == Mode::Auto {
        seen.insert(terminal.to_string());
    }
    ShownMode {
        mode,
        auto: seen.contains(terminal),
    }
}

pub(super) fn handle(hub: &RemoteHub, app: &AppHandle, out: &SyncSender<String>, v: &Value) {
    let field = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or_default();
    let terminal = field("terminalId").to_string();
    let want = Mode::wanted(field("mode"));
    let req_id = v.get("reqId").cloned().unwrap_or(Value::Null);
    let (hub, app, out) = (hub.clone(), app.clone(), out.clone());
    std::thread::spawn(move || {
        let switched = want
            .ok_or_else(|| "This mode can't be picked here.".to_string())
            .and_then(|want| switch(&hub, &app, &terminal, want));
        let mut reply = match switched {
            Ok(mode) => json!({ "ok": true, "mode": mode.json() }),
            Err(e) => json!({ "ok": false, "error": e }),
        };
        reply["t"] = json!("setAgentMode");
        if !req_id.is_null() {
            reply["reqId"] = req_id;
        }
        let _ = out.try_send(reply.to_string());
    });
}

fn switch(
    hub: &RemoteHub,
    app: &AppHandle,
    terminal: &str,
    want: Mode,
) -> Result<ShownMode, String> {
    let _one = SWITCHING.lock().unwrap_or_else(|e| e.into_inner());
    if !is_claude(hub, terminal) {
        return Err("Claude Code isn't running in this tab.".into());
    }
    let now = || {
        let rows = on_screen(hub, terminal);
        let mode = screen::read(&rows).filter(|_| shows_input(&rows))?;
        Some(noted(terminal, mode).mode)
    };
    let press = || crate::pty::remote_write(app, terminal, BACK_TAB).map_err(|_| gone());
    let mode = go_round(want, now, press, |read| until(SWITCHES, read))?;
    Ok(noted(terminal, mode))
}

/// Presses until `now` says `want`. A question or a panel that comes up on the
/// way stops it: ⇧⇥ is an answer there.
fn go_round(
    want: Mode,
    now: impl Fn() -> Option<Mode>,
    press: impl Fn() -> Result<(), String>,
    wait: impl Fn(&dyn Fn() -> Option<Mode>) -> Option<Mode>,
) -> Result<Mode, String> {
    let start = wait(&now).ok_or(COVERED)?;
    let mut mode = start;
    for _ in 0..PRESSES {
        if mode == want {
            return Ok(mode);
        }
        press()?;
        let before = mode;
        mode = wait(&|| now().filter(|mode| *mode != before)).ok_or(UNCONFIRMED)?;
        if mode == start {
            break;
        }
    }
    Err(format!("Claude Code has no {} mode here.", want.label()))
}

#[cfg(test)]
#[path = "agent_mode_tests.rs"]
mod tests;
