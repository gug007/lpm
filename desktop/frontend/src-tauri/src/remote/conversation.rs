// A terminal's conversation on the phone: the list its Conversation view shows
// in place of the terminal (agent_conversation_feed.rs).
//
// `conversationWatch` pushes the newest entries at once and then whatever
// changes, on the cadence of the live service logs: an agent at work appends to
// its transcript all the time, and only what was appended is read and sent.
// `conversationKept` has the watch follow the entries the phone holds from before
// the ones it was sent.
// `conversationPage` answers with what came before an entry,
// `conversationDetail` with what one tool call was given and returned,
// `conversationImage` with a picture pasted with a prompt, and
// `conversationPin` and `conversationUnpin` with the conversation's pins.
//
// As with `answers`, the phone names a terminal and never a session. The session
// is looked up again on every tick: /clear starts another one, and a Codex tab
// has none before its first hook.
use super::agent_mode;
use super::agent_screen::on_screen;
use super::{RemoteHub, RemoteWatch};
use crate::agent_conversation_detail::PART_CHARS;
use crate::agent_conversation_feed::{detail, image, limit_of, page, Feed};
use crate::agent_conversation_kept::Kept;
use crate::agent_conversation_pins as pins;
use crate::agent_screen_held;
use crate::ignoredhost::str_arg;
use crate::remote_answers::AgentSession;
use crate::rt::AppHandle;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Sender, SyncSender, TrySendError};
use std::sync::Arc;
use std::time::Duration;

pub(crate) const FEATURE: &str = "agentConversation";
/// The phone may send `conversationImage`.
pub(crate) const IMAGES_FEATURE: &str = "conversationImages";
/// The phone may name a subagent with `agent`, to read its own conversation.
pub(crate) const AGENTS_FEATURE: &str = "conversationAgents";

/// The most of one part a phone gets.
const WHOLE_CHARS: usize = 400_000;

const POLL: Duration = Duration::from_millis(500);

/// The connection's watch-map key for one terminal's conversation, or one of
/// its subagents'.
pub(super) fn key(terminal: &str, agent: &str) -> String {
    if agent.is_empty() {
        format!("conversation\u{0}{terminal}")
    } else {
        format!("conversation\u{0}{terminal}\u{0}{agent}")
    }
}

pub(super) fn watch(
    hub: &RemoteHub,
    app: &AppHandle,
    out: SyncSender<String>,
    v: &Value,
    away: Arc<super::away::Away>,
) -> (Arc<AtomicBool>, Sender<Kept>) {
    let stop = Arc::new(AtomicBool::new(false));
    let (keep, said) = mpsc::channel::<Kept>();
    let stopped = stop.clone();
    let (hub, app) = (hub.clone(), app.clone());
    let (id, project) = (
        str_arg(v, "id").to_string(),
        str_arg(v, "project").to_string(),
    );
    let limit = limit(v);
    let agent = agent_arg(v).map(str::to_string);
    let of_agent = agent.is_some();
    std::thread::spawn(move || {
        let mut feed = Feed::new(id.clone(), project, limit).of_agent(agent);
        let mut looked = None;
        while !stopped.load(Ordering::SeqCst) {
            if !away.wait_back(&stopped) {
                break;
            }
            let session = hub.agent_session(&id);
            // A subagent is read, not watched at work.
            let held = session
                .as_ref()
                .filter(|s| s.provider == "claude" && !of_agent);
            let printed = held.and_then(|_| hub.printed(&id));
            if printed != looked {
                let rows = printed.map(|_| on_screen(&hub, &id));
                feed.hold(rows.as_deref().and_then(agent_screen_held::read));
                let last = feed.mode();
                feed.set_mode(rows.and_then(|rows| agent_mode::shown(&hub, &id, &rows, last)));
                looked = printed;
            }
            let own = session.as_ref().filter(|_| !of_agent);
            let videos = own.map(|session| crate::videomaking::chat::of(&app, session));
            feed.film(videos.unwrap_or_default());
            feed.read(session);
            for kept in said.try_iter() {
                feed.keep(&kept);
            }
            if let Some((frame, sent)) = feed.frame() {
                match out.try_send(frame.to_string()) {
                    Ok(()) => feed.sent(sent),
                    // The phone is behind; this goes out on the next tick.
                    Err(TrySendError::Full(_)) => {}
                    Err(TrySendError::Disconnected(_)) => return,
                }
            }
            std::thread::sleep(POLL);
        }
    });
    (stop, keep)
}

/// Tells the terminal's watch what the phone holds from before its list.
pub(super) fn keep(watches: &HashMap<String, RemoteWatch>, v: &Value) {
    let watch = watches.get(&key(str_arg(v, "id"), str_arg(v, "agent")));
    let Some(watch) = watch.and_then(|watch| watch.kept.as_ref()) else {
        return;
    };
    if let Ok(kept) = Kept::deserialize(v) {
        let _ = watch.send(kept);
    }
}

pub(super) fn handle(hub: &RemoteHub, out: &SyncSender<String>, t: &str, v: &Value) {
    let (id, project) = (
        str_arg(v, "id").to_string(),
        str_arg(v, "project").to_string(),
    );
    let session = hub.agent_session(&id);
    let (t, v, out) = (t.to_string(), v.clone(), out.clone());
    std::thread::spawn(move || {
        let agent = agent_arg(&v);
        let answer = match t.as_str() {
            "conversationPage" => {
                let until = Some(str_arg(&v, "until")).filter(|id| !id.is_empty());
                let before = str_arg(&v, "before");
                page(&project, session, agent, before, until, limit(&v))
            }
            "conversationPin" | "conversationUnpin" => repin(session, &t, &v),
            "conversationImage" => image(&project, session, agent, str_arg(&v, "item"), index(&v)),
            _ => detail(&project, session, agent, str_arg(&v, "item"), room(&v)),
        };
        let mut reply = answer.unwrap_or_else(|e| json!({ "ok": false, "error": e }));
        reply["t"] = json!(t);
        reply["id"] = json!(id);
        if let Some(agent) = agent {
            reply["agent"] = json!(agent);
        }
        if let Some(req_id) = v.get("reqId") {
            reply["reqId"] = req_id.clone();
        }
        let _ = out.try_send(reply.to_string());
    });
}

/// How much of each part goes to a phone: all of it only when it asks, as far as
/// one frame should carry.
fn room(v: &Value) -> usize {
    match v.get("whole").and_then(Value::as_bool) {
        Some(true) => WHOLE_CHARS,
        _ => PART_CHARS,
    }
}

fn repin(session: Option<AgentSession>, t: &str, v: &Value) -> Result<Value, String> {
    let session = session.ok_or("There's no conversation to pin in.")?;
    let item = str_arg(v, "item");
    let pins = if t == "conversationPin" {
        let at = v.get("at").and_then(Value::as_i64);
        pins::pin(&session, item, at, str_arg(v, "text"))?
    } else {
        pins::unpin(&session, item)?
    };
    Ok(json!({ "ok": true, "pins": pins }))
}

/// The subagent call a request is about, when it's about one's own conversation.
fn agent_arg(v: &Value) -> Option<&str> {
    Some(str_arg(v, "agent")).filter(|agent| !agent.is_empty())
}

fn index(v: &Value) -> usize {
    let asked = v.get("index").and_then(Value::as_u64).unwrap_or(0);
    usize::try_from(asked).unwrap_or(usize::MAX)
}

fn limit(v: &Value) -> usize {
    limit_of(v.get("limit").and_then(Value::as_u64))
}

#[cfg(test)]
#[path = "conversation_tests.rs"]
mod tests;
