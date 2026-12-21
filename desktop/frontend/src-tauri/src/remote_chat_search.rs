// `chatSearch`: the words found across a project's past conversations, for the
// phone's Resume Session list. Each conversation comes as the list shows its row
// (`agentSessions`), with the places it says them.
use crate::agent_conversation_search::{run, ConversationHit};
use crate::remote_agents::{saved_tabs, text, SavedTabs, SessionRow};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::mpsc::SyncSender;

/// The phone may send `chatSearch`.
pub const FEATURE: &str = "chatSearch";

/// Answer `chatSearch` through the out-queue: it reads transcripts, which takes
/// longer than a terminal's input may wait. `open` maps each conversation live
/// in one of the project's tabs to that tab.
pub fn chat_search(out: &SyncSender<String>, v: &Value, open: HashMap<String, String>) {
    let project = text(v, "project");
    let query = text(v, "query");
    let out = out.clone();
    std::thread::spawn(move || {
        let mut reply = match run("phone", &project, &query, None) {
            Ok(found) => {
                let saved = saved_tabs(&project);
                let labels = crate::remote_agents::account_labels();
                json!({
                    "ok": true,
                    "chats": chats(&found.hits, &saved, &open, &labels),
                    "searched": found.searched,
                    "more": found.more,
                })
            }
            Err(e) => json!({ "ok": false, "error": e }),
        };
        reply["t"] = json!("chatSearch");
        reply["project"] = json!(project);
        // Replies run on threads and can land out of order, so each names the
        // words it answers.
        reply["query"] = json!(query);
        let _ = out.try_send(reply.to_string());
    });
}

/// The hits a conversation at a time, newest first, minus the rows hidden from
/// the desktop's list.
fn chats(
    hits: &[ConversationHit],
    saved: &SavedTabs,
    open: &HashMap<String, String>,
    labels: &HashMap<String, String>,
) -> Vec<Value> {
    let mut chats: Vec<(String, Value, Vec<Value>)> = Vec::new();
    for hit in hits {
        let row = SessionRow::new(&hit.session, &saved.history);
        if saved.hidden.contains(&row.key) {
            continue;
        }
        let found = json!({
            "saidBy": hit.said_by,
            "before": hit.before,
            "found": hit.found,
            "after": hit.after,
        });
        match chats.iter_mut().find(|(key, ..)| *key == row.key) {
            Some((.., places)) => places.push(found),
            None => chats.push((row.key.clone(), row.to_json(open, labels), vec![found])),
        }
    }
    chats
        .into_iter()
        .map(|(_, session, found)| json!({ "session": session, "found": found }))
        .collect()
}

#[cfg(test)]
#[path = "remote_chat_search_tests.rs"]
mod tests;
