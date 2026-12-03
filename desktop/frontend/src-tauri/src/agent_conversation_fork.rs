//! A Claude fork saves nothing until it's sent its first prompt, so until then
//! its conversation is the one it branched from, as it stood when it branched.
//! The desktop says which session a fork tab branched from, and the fork's
//! conversation is read from there until its own transcript appears, which holds
//! the same entries under the same ids.
use crate::agent_conversation::{locate, Item, Transcript};
use crate::remote_answers::AgentSession;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};

struct Fork {
    from: String,
    /// When this app first heard of the fork, in ms since the epoch: the moment
    /// its Claude loaded the conversation, to within a launch.
    at: i64,
}

static FORKS: LazyLock<Mutex<HashMap<String, Fork>>> = LazyLock::new(|| Mutex::new(HashMap::new()));

/// Claude session `session_id` is a fork of `from`.
pub(crate) fn forked(session_id: &str, from: &str) {
    let valid = crate::socketsrv::valid_session_id;
    if session_id == from || !valid(session_id) || !valid(from) {
        return;
    }
    let mut forks = FORKS.lock().unwrap();
    if forks.get(session_id).is_some_and(|fork| fork.from == from) {
        return;
    }
    let at = chrono::Utc::now().timestamp_millis();
    forks.insert(
        session_id.to_string(),
        Fork {
            from: from.to_string(),
            at,
        },
    );
}

/// A tab's conversation as the desktop reports it: `{provider, sessionId, forkedFrom}`.
pub(crate) fn note_tab(session: &Value) {
    let field = |k: &str| session.get(k).and_then(Value::as_str);
    if field("provider") != Some("claude") {
        return;
    }
    if let (Some(session_id), Some(from)) = (field("sessionId"), field("forkedFrom")) {
        forked(session_id, from);
    }
}

/// Where a session's conversation is read from.
pub(crate) struct Found {
    pub(crate) transcript: Transcript,
    /// Standing in for a fork that saved nothing yet: its entries end here.
    pub(crate) until: Option<i64>,
}

/// The session's transcript, or for a fork that saved nothing yet, the one it
/// branched from; `None` while there's neither.
pub(crate) fn find(project: &str, session: &AgentSession) -> Result<Option<Found>, String> {
    if let Some(transcript) = locate(project, &session.provider, &session.session_id)? {
        return Ok(Some(Found {
            transcript,
            until: None,
        }));
    }
    let fork = match session.provider.as_str() {
        "claude" => FORKS
            .lock()
            .unwrap()
            .get(&session.session_id)
            .map(|fork| (fork.from.clone(), fork.at)),
        _ => None,
    };
    let Some((from, at)) = fork else {
        return Ok(None);
    };
    Ok(
        locate(project, &session.provider, &from)?.map(|transcript| Found {
            transcript,
            until: Some(at),
        }),
    )
}

/// The entries a fork holds of the conversation it branched from at `until`.
pub(crate) fn before(items: &[Item], until: i64) -> &[Item] {
    let end = items
        .iter()
        .position(|item| item.at.is_some_and(|at| at > until))
        .unwrap_or(items.len());
    &items[..end]
}

#[cfg(test)]
#[path = "agent_conversation_fork_tests.rs"]
mod tests;
