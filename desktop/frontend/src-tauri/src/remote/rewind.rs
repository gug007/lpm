//! Rewinding a Claude Code tab to before one of its prompts, from a phone: the
//! Mac drives the agent's own `/rewind` the way a person would, reading each step
//! off the screen, so the agent's memory and its file checkpoints go back
//! together. The desktop drives the same steps from its xterm
//! (src/conversation/rewind.ts). Asked to, it stops a turn in progress first,
//! for a prompt edited to take the place of one sent before.
use super::agent_screen::{gone, input_on_screen, is_claude, on_screen, until, POLL};
use super::RemoteHub;
use crate::agent_checkpoint_restore::{self as checkpoints, Undone};
use crate::agent_rewind::{self as screen, RESTORE_BOTH, RESTORE_CHAT};
use crate::rt::AppHandle;
use crate::status::{is_live, StatusStore, STATUS_WAITING};
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::Manager;

/// The phone may send `rewindAgent`.
pub(super) const FEATURE: &str = "rewindAgent";

const UP: &str = "\x1b[A";
const ESC: &str = "\x1b";
const CLEAR_INPUT: &str = "\x03";
const SHOWS: Duration = Duration::from_secs(4);
/// The list is drawn a moment before it takes keys: one sent sooner goes to the
/// input box under it.
const TAKES_KEYS: Duration = Duration::from_millis(150);
// A busy computer draws a key this late. Sent again too soon, it moves twice.
const MOVES: Duration = Duration::from_millis(4000);
const RESTORES: Duration = Duration::from_secs(20);
/// Esc twice empties Claude's input box; Ctrl+C would too, but arms quitting.
const SECOND_ESC: Duration = Duration::from_millis(100);
const EMPTIES: Duration = Duration::from_secs(1);
/// A stopped turn ends once its pane has been quiet 2s (agentturn.rs).
const STOP_AGAIN: Duration = Duration::from_secs(4);
const STOPS: Duration = Duration::from_secs(15);
/// Past this many rows up, the prompt isn't in the list.
const MAX_ROWS: usize = 400;
/// Every row, at the pace they're read. Longer, and the phone would stop waiting
/// for a rewind that then goes ahead.
const WALKS: Duration = Duration::from_secs(30);

struct Request {
    project: String,
    terminal: String,
    prompt: String,
    /// The prompt's entry in the conversation, which stops short of it once done.
    item: String,
    /// Later prompts that read the same, to pass on the way up.
    skip: usize,
    code: bool,
    /// Stop a turn in progress rather than refuse.
    stop: bool,
    /// lpm's checkpoint of the prompt's turn: with `code`, Claude goes back in
    /// the conversation only and lpm puts the files back (agent_checkpoint_restore.rs).
    checkpoint: String,
    /// The files the agent changed since, which lpm must hold to do that.
    paths: Vec<String>,
    /// What the phone's question said of the files: every one goes back, or only
    /// what this chat changed. An older phone doesn't say.
    whole: Option<bool>,
}

pub(super) fn handle(hub: &RemoteHub, app: &AppHandle, out: &SyncSender<String>, v: &Value) {
    let field = |k: &str| {
        v.get(k)
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string()
    };
    let mut request = Request {
        project: field("project"),
        terminal: field("terminalId"),
        prompt: field("prompt"),
        item: field("item"),
        skip: v.get("skip").and_then(Value::as_u64).unwrap_or(0) as usize,
        code: v.get("restore").and_then(Value::as_str) == Some("both"),
        stop: v.get("stop").and_then(Value::as_bool).unwrap_or(false),
        checkpoint: field("checkpoint"),
        paths: v
            .get("paths")
            .and_then(Value::as_array)
            .map(|list| {
                list.iter()
                    .filter_map(Value::as_str)
                    .map(String::from)
                    .collect()
            })
            .unwrap_or_default(),
        whole: v.get("whole").and_then(Value::as_bool),
    };
    let req_id = v.get("reqId").cloned().unwrap_or(Value::Null);
    let (hub, app, out) = (hub.clone(), app.clone(), out.clone());
    std::thread::spawn(move || {
        let files = request.code
            && !request.checkpoint.is_empty()
            && checkpoints::covers(&request.checkpoint, &request.paths);
        request.code &= !files;
        let mut reply = match rewind(&hub, &app, &request) {
            Ok(()) => {
                if let Some(session) = hub.agent_session(&request.terminal) {
                    if !request.item.is_empty() {
                        crate::agent_conversation_rewound::rewound(&session, &request.item);
                    }
                }
                if files {
                    put_files_back(&app, &request)
                } else {
                    json!({ "ok": true })
                }
            }
            Err(e) => json!({ "ok": false, "error": e }),
        };
        reply["t"] = json!("rewindAgent");
        if !req_id.is_null() {
            reply["reqId"] = req_id;
        }
        let _ = out.try_send(reply.to_string());
    });
}

/// Once Claude went back, the files go back to before the prompt's turn: what this
/// chat changed since, or every one.
fn put_files_back(app: &AppHandle, r: &Request) -> Value {
    files_back(r.whole, |whole| {
        checkpoints::restore_since(app, &r.terminal, &r.checkpoint, whole, &r.paths)
    })
}

/// A phone that doesn't say which way was told every file goes back, which it does
/// when this chat's changes won't come off alone. It reads what went wrong only
/// from a request that failed, though Claude did go back.
fn files_back(asked: Option<bool>, back: impl Fn(bool) -> Result<Undone, String>) -> Value {
    let done = match (asked, back(asked.unwrap_or(false))) {
        (None, Err(e)) if e == checkpoints::CHANGED_SINCE => back(true),
        (_, done) => done,
    };
    match done {
        Ok(done) => json!({ "ok": true, "undo": done.undo }),
        Err(e) => {
            let error = format!("Claude went back, but lpm couldn't put the files back. {e}");
            if asked.is_some() {
                json!({ "ok": true, "filesError": error })
            } else {
                json!({ "ok": false, "error": error })
            }
        }
    }
}

fn rewind(hub: &RemoteHub, app: &AppHandle, r: &Request) -> Result<(), String> {
    if r.prompt.trim().is_empty() {
        return Err("This prompt has no text to find.".into());
    }
    idle_claude(hub, app, r)?;
    let write = |data: &str| crate::pty::remote_write(app, &r.terminal, data).map_err(|_| gone());
    let rows = || on_screen(hub, &r.terminal);
    let input = || input_on_screen(hub, &r.terminal);
    let wait = |within: Duration, done: &dyn Fn(&[String]) -> bool| {
        until(within, || Some(rows()).filter(|now| done(now)))
    };
    let empty_input = || {
        write(ESC)?;
        std::thread::sleep(SECOND_ESC);
        write(ESC)?;
        until(EMPTIES, || input().is_none().then_some(()))
            .ok_or_else(|| "Claude's input still holds text. Check the terminal.".to_string())
    };
    // A prompt Claude handed back as it stopped sits in its input, where
    // /rewind would be typed after it.
    if let Some(back) = input() {
        empty_input()?;
        // Stopped before it answered, Claude let go of this very prompt.
        if r.skip == 0 && screen::sent(&back, &r.prompt) {
            return Ok(());
        }
    }
    super::answer::type_prompt(app, &r.terminal, "/rewind")?;
    let close = || {
        // Esc would turn down a question that came up in the list's place.
        let closes = |rows: &[String]| {
            screen::shows_rewind(rows)
                || (screen::shows_input(rows) && !super::dialog::asks_now(hub, &r.terminal))
        };
        if wait(Duration::from_millis(600), &closes).is_none() {
            return;
        }
        let _ = write(ESC);
        if wait(Duration::from_millis(600), &|rows| {
            !screen::shows_rewind(rows)
        })
        .is_none()
        {
            let _ = write(ESC);
        }
        // A key the list missed may have put an old prompt in the input box.
        if input().is_some() {
            let _ = empty_input();
        }
    };
    if wait(SHOWS, &|rows| screen::selected(rows).is_some()).is_none() {
        close();
        return Err("Claude didn't open its rewind list.".into());
    }
    std::thread::sleep(TAKES_KEYS);
    let move_up = || -> Result<Option<String>, String> {
        let before = rows();
        let before = screen::list(&before).unwrap_or_default().to_vec();
        write(UP)?;
        // Two prompts that read the same are told apart by where the marker is.
        let moved = wait(MOVES, &|rows| {
            screen::list(rows).is_some_and(|now| now != before.as_slice())
        });
        Ok(moved.and_then(|rows| screen::selected(&rows)))
    };
    let mut skip = r.skip;
    let start = Instant::now();
    for n in 0..MAX_ROWS {
        if start.elapsed() > WALKS {
            close();
            return Err(
                "Claude is too slow right now to go back that far. Try again in a moment.".into(),
            );
        }
        let mut now = move_up()?;
        if now.is_none() && n == 0 {
            now = move_up()?;
        }
        let Some(now) = now else {
            close();
            return Err("That prompt isn't in Claude's rewind list.".into());
        };
        if !screen::shows(&now, &r.prompt) {
            continue;
        }
        // The row is cut to the screen, so later prompts can look the same: the
        // menu says more of it, before anything is restored.
        write("\r")?;
        let Some(menu) = wait(SHOWS, &|rows| screen::shows_menu(rows)) else {
            close();
            return Err("Claude didn't ask what to restore.".into());
        };
        if screen::quotes(&screen::quote(&menu).unwrap_or(now), &r.prompt) {
            if skip == 0 {
                return restore(r, &menu, &write, &wait, &input, &close);
            }
            skip -= 1;
        }
        write(ESC)?;
        if wait(SHOWS, &|rows| screen::selected(rows).is_some()).is_none() {
            close();
            return Err("Claude closed its rewind list.".into());
        }
        std::thread::sleep(TAKES_KEYS);
    }
    close();
    Err("That prompt isn't in Claude's rewind list.".into())
}

fn restore(
    r: &Request,
    menu: &[String],
    write: &dyn Fn(&str) -> Result<(), String>,
    wait: &dyn Fn(Duration, &dyn Fn(&[String]) -> bool) -> Option<Vec<String>>,
    input: &dyn Fn() -> Option<String>,
    close: &dyn Fn(),
) -> Result<(), String> {
    let wanted = if r.code { RESTORE_BOTH } else { RESTORE_CHAT };
    let Some(key) = screen::option(menu, wanted) else {
        close();
        return Err(
            "Claude has no checkpoint to restore the code from. Rewind the chat only.".into(),
        );
    };
    write(&key)?;
    if wait(RESTORES, &|rows| !screen::shows_rewind(rows)).is_none() {
        return Err("Claude is still restoring. Check the terminal.".into());
    }
    // Claude puts the prompt back in its input; it goes to the phone's composer
    // instead, so sending it from there doesn't send it twice.
    if until(Duration::from_millis(1500), input).is_some() {
        write(CLEAR_INPUT)?;
    }
    Ok(())
}

/// Only a Claude Code tab between turns: a rewind typed into a working agent
/// would land as a prompt. Asked to, a turn in progress is stopped first.
fn idle_claude(hub: &RemoteHub, app: &AppHandle, r: &Request) -> Result<(), String> {
    if !is_claude(hub, &r.terminal) {
        return Err("Only Claude Code can rewind.".into());
    }
    if !busy(app, r) {
        return Ok(());
    }
    if !r.stop {
        return Err("Wait for the agent to finish, then rewind.".into());
    }
    stop_turn(app, r)
}

fn busy(app: &AppHandle, r: &Request) -> bool {
    app.state::<Arc<StatusStore>>()
        .list(&r.project)
        .iter()
        .any(|e| e.pane_id == r.terminal && (e.value == STATUS_WAITING || is_live(&e.value)))
}

/// Stops the turn as Esc does, once more if it goes on, and waits for it to end.
fn stop_turn(app: &AppHandle, r: &Request) -> Result<(), String> {
    let write = || crate::pty::remote_write(app, &r.terminal, ESC).map_err(|_| gone());
    let start = Instant::now();
    let mut again = true;
    write()?;
    while busy(app, r) {
        if start.elapsed() > STOPS {
            return Err("Claude didn't stop. Check the terminal.".into());
        }
        if again && start.elapsed() > STOP_AGAIN {
            write()?;
            again = false;
        }
        std::thread::sleep(POLL);
    }
    Ok(())
}

#[cfg(test)]
#[path = "rewind_tests.rs"]
mod tests;
