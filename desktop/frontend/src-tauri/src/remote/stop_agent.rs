//! Stopping a tab's agent from its chat on a phone. Claude Code stopped before
//! it answers puts the prompt back in its input box, which the chat hides: the
//! next message would be sent glued to it. When that is the prompt the phone
//! named, it comes out of the box and leaves the conversation, and the phone
//! puts it in its composer. The desktop's chat does the same from its xterm
//! (src/conversation/takeBack.ts).
use super::agent_screen::{gone, input_on_screen, is_claude, until, POLL};
use super::RemoteHub;
use crate::agent_conversation::Body;
use crate::agent_conversation_feed::Feed;
use crate::agent_rewind as screen;
use crate::remote_answers::AgentSession;
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;
use std::time::{Duration, Instant};

/// The phone may send `stopAgent`.
pub(super) const FEATURE: &str = "stopAgent";

const ESC: &str = "\x1b";
/// Claude puts the prompt back as it stops, well inside this.
const RETURNS: Duration = Duration::from_millis(1500);
/// Esc twice empties Claude's input box; Ctrl+C would too, but arms quitting.
const SECOND_ESC: Duration = Duration::from_millis(100);
const EMPTIES: Duration = Duration::from_secs(1);
/// The transcript can be a moment behind the stop.
const WRITTEN: Duration = Duration::from_secs(5);

pub(super) fn handle(hub: &RemoteHub, app: &AppHandle, out: &SyncSender<String>, v: &Value) {
    let field = |k: &str| {
        v.get(k)
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string()
    };
    let (project, terminal, prompt) = (field("project"), field("terminalId"), field("prompt"));
    let req_id = v.get("reqId").cloned().unwrap_or(Value::Null);
    let (hub, app, out) = (hub.clone(), app.clone(), out.clone());
    std::thread::spawn(move || {
        let stopped = stop(&hub, &app, &terminal, &prompt);
        let back = stopped == Ok(true);
        let mut reply = match stopped {
            Ok(back) => json!({ "ok": true, "back": back }),
            Err(e) => json!({ "ok": false, "error": e }),
        };
        reply["t"] = json!("stopAgent");
        if !req_id.is_null() {
            reply["reqId"] = req_id;
        }
        let _ = out.try_send(reply.to_string());
        if let Some(session) = hub.agent_session(&terminal).filter(|_| back) {
            leave_the_chat(&project, session, &prompt);
        }
    });
}

/// Stops the agent; whether Claude handed `prompt` back, now out of its input box.
fn stop(hub: &RemoteHub, app: &AppHandle, terminal: &str, prompt: &str) -> Result<bool, String> {
    let write = |data: &str| crate::pty::remote_write(app, terminal, data).map_err(|_| gone());
    let input = || input_on_screen(hub, terminal);
    // What's typed there already isn't this prompt coming back.
    let typed = input().is_some();
    write(ESC)?;
    if hub
        .agent_session(terminal)
        .is_some_and(|s| s.provider == "opencode")
    {
        // OpenCode stops on the second.
        std::thread::sleep(SECOND_ESC);
        write(ESC)?;
        return Ok(false);
    }
    if typed || prompt.trim().is_empty() || !is_claude(hub, terminal) {
        return Ok(false);
    }
    if until(RETURNS, || input().filter(|row| screen::sent(row, prompt))).is_none() {
        return Ok(false);
    }
    write(ESC)?;
    std::thread::sleep(SECOND_ESC);
    write(ESC)?;
    Ok(until(EMPTIES, || input().is_none().then_some(())).is_some())
}

/// Claude's transcript keeps a prompt it handed back until the next one, so the
/// conversation stops short of it from here, as before a rewound prompt.
fn leave_the_chat(project: &str, session: AgentSession, prompt: &str) {
    let mut feed = Feed::new(String::new(), project.to_string(), 2);
    let start = Instant::now();
    while start.elapsed() < WRITTEN {
        feed.read(Some(session.clone()));
        let last = feed.newest();
        let handed_back = last.filter(|item| match &item.body {
            Body::Prompt { text, .. } => screen::same(text, prompt),
            _ => false,
        });
        if let Some(item) = handed_back {
            crate::agent_conversation_rewound::rewound(&session, &item.id);
            return;
        }
        std::thread::sleep(POLL);
    }
}
