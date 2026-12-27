//! OpenCode's conversations for the chat search (agent_conversation_search.rs):
//! which ones a project has, and where their messages say the words.
use crate::agent_conversation::{list, str_of};
use crate::agent_conversation_search::{Matcher, Transcript};
use crate::agent_opencode_store::{path_of, Session};
use crate::agent_sessions_opencode as sessions;
use serde_json::Value;
use std::path::Path;

/// The newest `limit` conversations in the project, none of them OpenCode 1's,
/// whose messages lpm doesn't read.
pub(crate) fn transcripts(data: Option<&Path>, root: &str, limit: usize) -> Vec<Transcript> {
    let Some(data) = data else {
        return Vec::new();
    };
    let found = sessions::page(Some(data), root, "", limit).rows;
    let readable = found.first().is_some_and(|newest| {
        Session::at(&path_of(data, &newest.session_id)).is_some_and(|session| session.exists())
    });
    if !readable {
        return Vec::new();
    }
    found
        .into_iter()
        .map(|summary| Transcript {
            path: path_of(data, &summary.session_id),
            summary,
        })
        .collect()
}

/// Hands `each` who said what in every message that holds the words, and the
/// entry it is, until it answers false. `read` counts the bytes gone through.
pub(crate) fn said(
    path: &Path,
    matcher: &Matcher,
    read: &mut u64,
    mut each: impl FnMut(&'static str, &str, String) -> bool,
) {
    let Some(session) = Session::at(path) else {
        return;
    };
    let Ok(store) = session.open() else {
        return;
    };
    let _ = store.each_said(|id, data| {
        *read += data.len() as u64;
        if !matcher.raw.is_match(data) {
            return true;
        }
        let Ok(message) = serde_json::from_slice::<Value>(data) else {
            return true;
        };
        let (by, text, item) = match message.get("text") {
            Some(Value::String(text)) => ("prompt", text.clone(), id.to_string()),
            _ => {
                let part = list(&message, "content")
                    .position(|part| is_text(&part) && matcher.holds(str_of(part, "text")));
                let item = format!("{id}:{}", part.unwrap_or_default());
                ("reply", reply(&message), item)
            }
        };
        text.trim().is_empty() || each(by, &text, item)
    });
}

fn is_text(part: &&Value) -> bool {
    str_of(part, "type") == "text"
}

fn reply(message: &Value) -> String {
    list(message, "content")
        .filter(is_text)
        .map(|part| str_of(part, "text"))
        .collect::<Vec<_>>()
        .join("\n")
}

#[cfg(test)]
#[path = "agent_conversation_opencode_search_tests.rs"]
mod tests;
