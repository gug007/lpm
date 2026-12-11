//! The sub-agents of an OpenCode conversation. Each works in a session of its
//! own in the same database, named after what its call asked: the call says
//! which one only once the agent is back.
use crate::agent_conversation::{list, str_of, Body, Item};
use crate::agent_conversation_opencode::ms;
use crate::agent_conversation_opencode_tools::calls;
use crate::agent_conversation_subagent::is_out;
use crate::agent_opencode_store::{Session, Store};
use serde_json::Value;
use std::path::{Path, PathBuf};

/// The conversation of the agent call `item` started, in the session `path` names.
pub(crate) fn find(path: &Path, item: &str) -> Option<PathBuf> {
    let session = Session::at(path)?;
    let store = session.open().ok()?;
    let (message, place) = item.split_once(':')?;
    let row = store.message(message).ok()??;
    let call = list(&row.data, "content").nth(place.parse().ok()?)?;
    let state = call.get("state")?;
    let named = state.get("metadata").map(|m| str_of(m, "sessionID"));
    let id = match named.filter(|id| !id.is_empty()) {
        Some(id) => id.to_string(),
        None => {
            let asked = str_of(state.get("input")?, "description");
            store.agent(asked, ms(call, "created")?).ok()??.id
        }
    };
    Some(path.with_file_name(id))
}

/// Says on each call whose agent is still out what the agent is at, and whether
/// any of them moved on.
pub(crate) fn follow(store: &Store, items: &mut [Item]) -> rusqlite::Result<bool> {
    let mut moved = false;
    for item in items {
        let (Body::Tool(call), Some(sent)) = (&mut item.body, item.at) else {
            continue;
        };
        if !is_out(call) {
            continue;
        }
        let Some(agent) = store.agent(&call.subject, sent)? else {
            continue;
        };
        let Some(run) = call.agent.as_mut() else {
            continue;
        };
        let mut next = run.clone();
        next.ended = agent.idle;
        for answer in store.answers(&agent.id, NEWEST)? {
            next.tokens = next.tokens.or_else(|| context(&answer));
            if let Some(step) = step(&answer) {
                next.now = step;
                break;
            }
        }
        if next != *run {
            *run = next;
            moved = true;
        }
    }
    Ok(moved)
}

/// How many of an agent's answers are looked through for its newest step.
const NEWEST: usize = 3;

/// "Searching retry", "Read webhooks.mdx".
fn step(answer: &Value) -> Option<String> {
    let parts: Vec<&Value> = list(answer, "content").collect();
    let call = parts
        .into_iter()
        .rev()
        .filter(|part| str_of(part, "type") == "tool")
        .find_map(|part| calls(part, "").into_iter().next_back())?;
    Some(format!("{} {}", call.verb, call.subject).trim_end().to_string())
}

/// What the answer read and wrote, None while it's being written.
fn context(answer: &Value) -> Option<u64> {
    let tokens = answer.get("tokens")?;
    let cache = tokens.get("cache").unwrap_or(&Value::Null);
    let counts = [
        tokens.get("input"),
        tokens.get("output"),
        tokens.get("reasoning"),
        cache.get("read"),
        cache.get("write"),
    ];
    let used: u64 = counts.into_iter().flatten().filter_map(Value::as_u64).sum();
    (used > 0).then_some(used)
}

#[cfg(test)]
#[path = "agent_conversation_opencode_agents_tests.rs"]
mod tests;
