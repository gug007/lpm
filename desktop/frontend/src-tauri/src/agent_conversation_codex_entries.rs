//! Which entry of a Codex conversation a found message is. Codex writes what was
//! said twice, as the model's traffic and as the typed record the chat reads its
//! entries from (agent_conversation_codex.rs), a line or two apart in either order.
use crate::agent_conversation::str_of;
use crate::agent_conversation_codex::{asked, first_untyped_id, injected, item_id};
use crate::agent_conversation_search::ConversationHit;
use serde_json::Value;

const APART: u32 = 16;

struct Entry {
    said_by: &'static str,
    id: String,
    line: u32,
}

/// A prompt that reads like what Codex sends ahead of one, and the entry it is:
/// only the typed record tells that a person wrote it.
pub(crate) fn marked_up(record: &Value) -> Option<(String, String)> {
    let payload = record.get("payload")?;
    let item = payload.get("item")?;
    if str_of(payload, "type") != "item_completed" || str_of(item, "type") != "UserMessage" {
        return None;
    }
    let (text, _) = asked(item);
    injected(&text).then(|| (text, item_id(payload, item)))
}

#[derive(Default)]
pub(crate) struct CodexEntries {
    /// Read before its message was.
    ahead: Option<Entry>,
    /// The last hit is still named by its message's time, from this line on.
    waits: Option<u32>,
}

impl CodexEntries {
    /// The last hit's typed record may still come.
    pub(crate) fn awaited(&self, line: u32) -> bool {
        self.waits.is_some_and(|from| line - from <= APART)
    }

    /// Names the hit a typed record is, or keeps its name for the message to
    /// come. False for any other record.
    pub(crate) fn take(&mut self, record: &Value, line: u32, hits: &mut [ConversationHit]) -> bool {
        let Some(payload) = record.get("payload") else {
            return false;
        };
        let Some(item) = payload
            .get("item")
            .filter(|_| str_of(payload, "type") == "item_completed")
        else {
            return false;
        };
        let said_by = match str_of(item, "type") {
            "UserMessage" => "prompt",
            "AgentMessage" => "reply",
            _ => return true,
        };
        let id = item_id(payload, item);
        match hits.last_mut().filter(|hit| hit.said_by == said_by) {
            Some(hit) if self.awaited(line) => {
                hit.item = id;
                self.waits = None;
            }
            _ => self.ahead = Some(Entry { said_by, id, line }),
        }
        true
    }

    /// The entry a message is. A conversation from before the typed records
    /// names its entries by their time.
    pub(crate) fn of(&mut self, record: &Value, said_by: &str, line: u32) -> String {
        let ahead = self.ahead.take();
        if let Some(entry) = ahead.filter(|e| e.said_by == said_by && line - e.line <= APART) {
            self.waits = None;
            return entry.id;
        }
        self.waits = Some(line);
        first_untyped_id(str_of(record, "timestamp"))
    }
}

#[cfg(test)]
#[path = "agent_conversation_codex_entries_tests.rs"]
mod tests;
