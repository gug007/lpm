//! Claude Code's `/status` for a phone: the Mac opens it in the tab's terminal,
//! reads it to the end and closes it again, as the desktop's chat does
//! (src/conversation/readStatus.ts). Esc there closes only the panel, so this
//! works while Claude is busy too.
use super::agent_screen::{cols, gone, input_on_screen, is_claude, on_screen, until};
use super::RemoteHub;
use crate::agent_rewind::shows_input;
use crate::agent_status_screen::{self as screen, StatusGroup, StatusWindow};
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;
use std::time::Duration;

/// The phone may send `agentStatus`.
pub(super) const FEATURE: &str = "agentStatus";

const COMMAND: &str = "/status";
const ESC: &str = "\x1b";
const PAGE_DOWN: &str = "\x1b[6~";
const DOWN: &str = "\x1b[B";
const BACKSPACE: &str = "\x7f";
const SHOWS: Duration = Duration::from_secs(4);
/// The panel is drawn a moment before it takes keys.
const TAKES_KEYS: Duration = Duration::from_millis(150);
/// What's wrong with Claude's setup is added a moment after the rest, and nothing
/// is when all is well.
const DIAGNOSES: Duration = Duration::from_secs(1);
const SCROLLS: Duration = Duration::from_millis(700);
const CLOSES: Duration = Duration::from_secs(1);
const MAX_PAGES: usize = 40;

pub(super) fn handle(hub: &RemoteHub, app: &AppHandle, out: &SyncSender<String>, v: &Value) {
    let terminal = v
        .get("terminalId")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    let req_id = v.get("reqId").cloned().unwrap_or(Value::Null);
    let (hub, app, out) = (hub.clone(), app.clone(), out.clone());
    std::thread::spawn(move || {
        let mut reply = match read(&hub, &app, &terminal) {
            Ok(groups) => json!({ "ok": true, "groups": groups }),
            Err(e) => json!({ "ok": false, "error": e }),
        };
        reply["t"] = json!("agentStatus");
        if !req_id.is_null() {
            reply["reqId"] = req_id;
        }
        let _ = out.try_send(reply.to_string());
    });
}

fn read(hub: &RemoteHub, app: &AppHandle, terminal: &str) -> Result<Vec<StatusGroup>, String> {
    if !is_claude(hub, terminal) {
        return Err("Only Claude Code has this status.".into());
    }
    let write = |data: &str| crate::pty::remote_write(app, terminal, data).map_err(|_| gone());
    let rows = || on_screen(hub, terminal);
    let input = || input_on_screen(hub, terminal);
    let window = |within: Duration, done: &dyn Fn(&StatusWindow) -> bool| {
        until(within, || screen::window(&rows()).filter(|w| done(w)))
    };
    if !shows_input(&rows()) {
        return Err("Claude has something open in the terminal. Finish it there first.".into());
    }
    // Typed after what's there, /status would go out as part of a prompt.
    if input().is_some() {
        return Err("Claude's input in the terminal holds text. Send or clear it first.".into());
    }

    super::answer::type_prompt(app, terminal, COMMAND)?;
    let read = read_to_end(&write, &window).map(|rows| screen::groups(&rows, cols(app, terminal)));

    // A second Esc only while the panel is still up: with it gone, Esc would stop
    // Claude's turn. Never opened, the command is taken back out of the input.
    if screen::window(&rows()).is_some() {
        let _ = write(ESC);
        if until(CLOSES, || screen::window(&rows()).is_none().then_some(())).is_none() {
            let _ = write(ESC);
        }
    } else if input().is_some_and(|typed| typed.starts_with(COMMAND)) {
        let _ = write(&BACKSPACE.repeat(COMMAND.len()));
    }
    read
}

/// The panel's rows, scrolled through to its end.
fn read_to_end(
    write: &dyn Fn(&str) -> Result<(), String>,
    window: &dyn Fn(Duration, &dyn Fn(&StatusWindow) -> bool) -> Option<StatusWindow>,
) -> Result<Vec<String>, String> {
    let mut shown = window(SHOWS, &screen::shows_status).ok_or("Claude didn't show its status.")?;
    std::thread::sleep(TAKES_KEYS);
    if let Some(now) = window(DIAGNOSES, &screen::shows_diagnostics)
        .or_else(|| window(Duration::ZERO, &|_| true))
    {
        shown = now;
    }
    let mut read = shown.body.clone();
    for _ in 0..MAX_PAGES {
        if shown.end {
            break;
        }
        let scroll = |key: &str| -> Result<Option<StatusWindow>, String> {
            write(key)?;
            Ok(window(SCROLLS, &|w| w.body != shown.body))
        };
        let Some(next) = (match scroll(PAGE_DOWN)? {
            None => scroll(DOWN)?,
            next => next,
        }) else {
            break;
        };
        read.extend(screen::scrolled_in(&shown.body, &next.body));
        shown = next;
    }
    Ok(read)
}
