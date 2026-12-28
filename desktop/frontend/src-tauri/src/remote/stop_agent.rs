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
use crate::status::{StatusStore, STATUS_RUNNING};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::SyncSender;
use std::sync::{Arc, LazyLock, Mutex};
use std::time::{Duration, Instant};
use tauri::Manager;

/// The phone may send `stopAgent`.
pub(super) const FEATURE: &str = "stopAgent";

const ESC: &str = "\x1b";
/// Claude puts the prompt back as it stops, well inside this. The stop itself can
/// take a busy computer longer.
const RETURNS: Duration = Duration::from_millis(1500);
const LANDS: Duration = Duration::from_millis(3300);
/// The phones wait 5 s for the answer, its way there and back included.
const ANSWERS: Duration = Duration::from_millis(4300);
/// Esc twice empties Claude's input box; Ctrl+C would too, but arms quitting.
const SECOND_ESC: Duration = Duration::from_millis(100);
/// The transcript can be a moment behind the stop.
const WRITTEN: Duration = Duration::from_secs(5);

/// Claude's terminal, for a test to stand in for.
trait Terminal {
    /// What's typed in Claude's input box, None when it's empty.
    fn input(&self) -> Option<String>;
    fn esc(&self) -> Result<(), String>;
    fn working(&self) -> bool;
}

struct Live<'a> {
    hub: &'a RemoteHub,
    app: &'a AppHandle,
    project: &'a str,
    id: &'a str,
}

impl Terminal for Live<'_> {
    fn input(&self) -> Option<String> {
        input_on_screen(self.hub, self.id)
    }

    fn esc(&self) -> Result<(), String> {
        crate::pty::remote_write(self.app, self.id, ESC).map_err(|_| gone())
    }

    fn working(&self) -> bool {
        let store = self.app.state::<Arc<StatusStore>>();
        let live = store.live_agent_entries_on(self.project, self.id);
        live.iter().any(|entry| entry.value == STATUS_RUNNING)
    }
}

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
        let stopped = stop(&hub, &app, &project, &terminal, &prompt);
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
fn stop(
    hub: &RemoteHub,
    app: &AppHandle,
    project: &str,
    terminal: &str,
    prompt: &str,
) -> Result<bool, String> {
    let live = Live {
        hub,
        app,
        project,
        id: terminal,
    };
    if is_claude(hub, terminal) {
        return stop_claude(&live, terminal, prompt);
    }
    live.esc()?;
    if hub
        .agent_session(terminal)
        .is_some_and(|s| s.provider == "opencode")
    {
        // OpenCode stops on the second.
        std::thread::sleep(SECOND_ESC);
        live.esc()?;
    }
    Ok(false)
}

fn stop_claude(claude: &dyn Terminal, terminal: &str, prompt: &str) -> Result<bool, String> {
    let asked = Instant::now();
    // What's typed there already isn't this prompt coming back.
    let typed = claude.input().is_some();
    claude.esc()?;
    if typed || prompt.trim().is_empty() {
        return Ok(false);
    }
    let Some(look) = Look::start(terminal) else {
        return Ok(false);
    };
    let back = until(LANDS, || {
        if !look.is_latest() {
            return Some(false);
        }
        let held = claude.input().is_some_and(|row| screen::sent(&row, prompt));
        (held || asked.elapsed() > RETURNS && !claude.working()).then_some(held)
    });
    if back != Some(true) || !look.found() {
        return Ok(false);
    }
    claude.esc()?;
    std::thread::sleep(SECOND_ESC);
    claude.esc()?;
    let left = ANSWERS.saturating_sub(asked.elapsed());
    Ok(until(left, || claude.input().is_none().then_some(())).is_some())
}

/// The one request looking for a terminal's prompt to come back: the latest, as its
/// stop may be the one that lands, and its phone still waits for the answer. Once it
/// has found the prompt no other looks, as the box shows it until it's emptied.
struct Look<'a> {
    terminal: &'a str,
    found: Arc<AtomicBool>,
}

static LOOKS: LazyLock<Mutex<HashMap<String, Arc<AtomicBool>>>> = LazyLock::new(Default::default);

impl<'a> Look<'a> {
    fn start(terminal: &'a str) -> Option<Self> {
        let mut looks = LOOKS.lock().unwrap();
        if looks
            .get(terminal)
            .is_some_and(|found| found.load(Ordering::Relaxed))
        {
            return None;
        }
        let found = Arc::<AtomicBool>::default();
        looks.insert(terminal.to_string(), found.clone());
        Some(Self { terminal, found })
    }

    fn is_latest(&self) -> bool {
        self.is_in(&LOOKS.lock().unwrap())
    }

    /// False when a later one took over.
    fn found(&self) -> bool {
        let looks = LOOKS.lock().unwrap();
        let latest = self.is_in(&looks);
        self.found.store(latest, Ordering::Relaxed);
        latest
    }

    fn is_in(&self, looks: &HashMap<String, Arc<AtomicBool>>) -> bool {
        looks
            .get(self.terminal)
            .is_some_and(|found| Arc::ptr_eq(found, &self.found))
    }
}

impl Drop for Look<'_> {
    fn drop(&mut self) {
        let mut looks = LOOKS.lock().unwrap();
        if self.is_in(&looks) {
            looks.remove(self.terminal);
        }
    }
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

#[cfg(test)]
#[path = "stop_agent_tests.rs"]
mod tests;
