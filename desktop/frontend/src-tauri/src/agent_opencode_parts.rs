//! The parts of OpenCode's answers: what one said, thought and did, in order. An
//! older database holds them in the answer's message. A newer one keeps each in a
//! `session_part` row and leaves the message's list empty. An answer both kinds of
//! OpenCode wrote has some of each, and reads as its rows and then that list.
use crate::agent_conversation::list;
use crate::agent_sessions_opencode::table_exists;
use rusqlite::Connection;
use serde_json::Value;

/// A part is timed by when it happened, not by when it was written, so one can be
/// written after another that happened later: at most this many ms, by a wide margin.
const OUT_OF_ORDER: i64 = 5_000;

#[derive(Default)]
pub(crate) struct Parts {
    pub(crate) rows: Vec<Vec<u8>>,
    /// When the newest of them happened.
    pub(crate) updated: i64,
}

pub(crate) fn have_rows(connection: &Connection) -> bool {
    table_exists(connection, "session_part")
}

pub(crate) fn of(connection: &Connection, message: &str) -> rusqlite::Result<Parts> {
    let mut statement = connection.prepare_cached(
        "SELECT time_updated, data FROM session_part WHERE message_id = ?1 ORDER BY ordinal",
    )?;
    let mut found = statement.query([message])?;
    let mut parts = Parts::default();
    while let Some(row) = found.next()? {
        parts.updated = parts.updated.max(row.get(0)?);
        parts.rows.push(row.get_ref(1)?.as_bytes()?.to_vec());
    }
    Ok(parts)
}

/// Whether message `m` has a part written since one that happened at `since` was read.
pub(crate) fn written_since(since: i64) -> String {
    format!(
        "EXISTS (SELECT 1 FROM session_part p WHERE p.message_id = m.id AND p.time_updated >= {})",
        since.saturating_sub(OUT_OF_ORDER)
    )
}

impl Parts {
    /// Puts them in `message`, where an older database has them.
    pub(crate) fn join(&self, message: &mut Value) {
        if self.rows.is_empty() {
            return;
        }
        let rows = self.rows.iter();
        let content = rows
            .map(|row| serde_json::from_slice(row).unwrap_or(Value::Null))
            .chain(list(message, "content").cloned())
            .collect();
        if let Some(message) = message.as_object_mut() {
            message.insert("content".into(), content);
        }
    }

    /// The answer `message` with them in it, as written and not parsed. None when it
    /// has no rows, so the message says it all.
    pub(crate) fn raw(self, message: &[u8]) -> Option<Vec<u8>> {
        if self.rows.is_empty() {
            return None;
        }
        let message: Value = serde_json::from_slice(message).unwrap_or(Value::Null);
        let held = list(&message, "content").map(|part| part.to_string().into_bytes());
        let rows: Vec<Vec<u8>> = self.rows.into_iter().chain(held).collect();
        Some([b"{\"content\":[", rows.join(&b',').as_slice(), b"]}"].concat())
    }
}
