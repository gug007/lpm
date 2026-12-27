//! Taking a message back that waits for Claude Code's next step, from a phone's
//! chat. ↑ brings the whole queue back into Claude's input box, which the chat
//! hides, so the others are typed in again, in their order. The desktop's twin is
//! src/conversation/takeBackQueued.ts.
use super::agent_screen::{gone, is_claude, on_screen, until};
use super::RemoteHub;
use crate::agent_rewind as screen;
use crate::rt::AppHandle;
use regex::Regex;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;
use std::sync::Mutex;
use std::time::Duration;

/// The phone may send `takeBack`.
pub(super) const FEATURE: &str = "takeBack";

const UP: &str = "\x1b[A";
const DOWN: &str = "\x1b[B";
const SET_ASIDE: &str = "\x13";
/// A line at a time, then the break before it. Esc would stop the turn, even with
/// words in the box.
const CLEAR_LINE: &str = "\x15";
const CLEAR_LINES: usize = 40;
const CLEAR_TRIES: usize = 8;
const SHOWS: Duration = Duration::from_millis(1000);
const DRAWS: Duration = Duration::from_millis(80);
const CLEARS: Duration = Duration::from_millis(200);

static TAKING: Mutex<()> = Mutex::new(());

/// Claude's terminal, for a test to stand in for.
trait Terminal {
    /// The rows on screen, as drawn.
    fn rows(&self) -> Vec<String>;
    /// The same without what Claude shows faint, which nobody typed.
    fn typed(&self) -> Vec<String>;
    fn press(&self, keys: &str) -> Result<(), String>;
    fn send(&self, prompt: &str) -> Result<(), String>;
}

struct Live<'a> {
    hub: &'a RemoteHub,
    app: &'a AppHandle,
    id: &'a str,
}

impl Terminal for Live<'_> {
    fn rows(&self) -> Vec<String> {
        on_screen(self.hub, self.id)
    }

    fn typed(&self) -> Vec<String> {
        self.hub
            .on_screen(self.id, crate::termgrid::Grid::screen_rows)
            .unwrap_or_default()
    }

    fn press(&self, keys: &str) -> Result<(), String> {
        crate::pty::remote_write(self.app, self.id, keys).map_err(|_| gone())
    }

    fn send(&self, prompt: &str) -> Result<(), String> {
        super::answer::type_prompt(self.app, self.id, prompt)
    }
}

pub(super) fn handle(hub: &RemoteHub, app: &AppHandle, out: &SyncSender<String>, v: &Value) {
    let terminal = v.get("terminalId").and_then(Value::as_str);
    let terminal = terminal.unwrap_or_default().to_string();
    let queued: Vec<String> = crate::agent_conversation::list(v, "queued")
        .filter_map(Value::as_str)
        .map(String::from)
        .collect();
    let at = v.get("at").and_then(Value::as_u64).unwrap_or(0) as usize;
    let req_id = v.get("reqId").cloned().unwrap_or(Value::Null);
    let (hub, app, out) = (hub.clone(), app.clone(), out.clone());
    std::thread::spawn(move || {
        let live = Live {
            hub: &hub,
            app: &app,
            id: &terminal,
        };
        let mut reply = if !is_claude(&hub, &terminal) || at >= queued.len() {
            json!({ "ok": false, "error": "Only a message waiting for Claude Code can be taken back." })
        } else {
            let _one = TAKING.lock().unwrap_or_else(|held| held.into_inner());
            match take_back(&live, &queued, at) {
                Ok(taken) => json!({ "ok": true, "taken": taken }),
                Err(e) => json!({ "ok": false, "error": e }),
            }
        };
        reply["t"] = json!("takeBack");
        if !req_id.is_null() {
            reply["reqId"] = req_id;
        }
        let _ = out.try_send(reply.to_string());
    });
}

/// "taken"; "read" when Claude has it already; "mixed" when it waits together with
/// messages the phone doesn't know, which can't be told apart; "covered" when
/// something else is on Claude's screen where its queue would come back.
fn take_back(claude: &dyn Terminal, queued: &[String], at: usize) -> Result<&'static str, String> {
    let held = || screen::input(&claude.typed());
    let emptied = |within| until(within, || held().is_none().then_some(())).is_some();
    if !screen::shows_input(&claude.rows()) {
        return Ok("covered");
    }
    if held().is_some() {
        claude.press(SET_ASIDE)?;
        if !emptied(SHOWS) {
            return Ok("covered");
        }
    }
    claude.press(UP)?;
    if until(SHOWS, held).is_none() {
        return Ok("read");
    }
    std::thread::sleep(DRAWS);
    let clear = || -> Result<bool, String> {
        for _ in 0..CLEAR_TRIES {
            claude.press(&CLEAR_LINE.repeat(CLEAR_LINES))?;
            if emptied(CLEARS) {
                return Ok(true);
            }
        }
        Ok(false)
    };
    // With nothing queued, ↑ goes to the prompts sent before.
    if screen::shows_history(&claude.rows()) {
        claude.press(DOWN)?;
        if !emptied(SHOWS) {
            clear()?;
        }
        return Ok("read");
    }
    if !holds_queued(&screen::input_text(&claude.typed()), queued) {
        claude.press("\r")?;
        return Ok("mixed");
    }
    if !clear()? {
        return Ok("covered");
    }
    for (_, prompt) in queued.iter().enumerate().filter(|(i, _)| *i != at) {
        // One that doesn't go in shows on the phone as not sent, to send again.
        let _ = claude.send(prompt);
    }
    Ok("taken")
}

/// Whether `held`, what Claude's box shows, is `queued` one under another: a
/// picture is a label there, and so is a long paste.
fn holds_queued(held: &str, queued: &[String]) -> bool {
    let packed = |text: &str| text.split_whitespace().collect::<String>();
    let shown = screen::LABEL.replace_all(held, |label: &regex::Captures| match &label[1] {
        "Image" => "",
        _ => "\0",
    });
    let shown: Vec<String> = shown
        .split('\0')
        .map(|words| regex::escape(&packed(words)))
        .collect();
    let sent: String = queued
        .iter()
        .map(|text| packed(&screen::LABEL.replace_all(text, "")))
        .collect();
    Regex::new(&format!("(?s)^{}$", shown.join(".+"))).is_ok_and(|shown| shown.is_match(&sent))
}

#[cfg(test)]
#[path = "take_back_tests.rs"]
mod tests;
