//! Undo for a change that takes a message out of history or writes over it: the
//! row as it was goes to the window, which hands it back to be put in its place.
use crate::rt::AppHandle;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::State;

use crate::message_history::{read_row, HistoryRow, MessageHistoryState, COLUMNS};
use crate::message_history_machines::forward_with;

pub(crate) const RESTORE_CMD: &str = "message_history_restore";

/// The phone may send `historyRestore`, and `historyDelete` answers with `deleted`.
pub(crate) const PHONE_FEATURE: &str = "historyRestore";

/// A whole row, with what a page of history leaves out.
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KeptMessage {
    #[serde(flatten)]
    pub row: HistoryRow,
    #[serde(default)]
    pub original_project: String,
    /// The other sends of the same prompt, deleted with it.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub others: Vec<KeptMessage>,
}

pub(crate) fn read(conn: &Connection, id: &str) -> Result<Option<KeptMessage>, String> {
    conn.query_row(
        &format!("SELECT {COLUMNS}, original_project FROM message_history WHERE id = ?1"),
        params![id],
        |r| {
            Ok(KeptMessage {
                row: read_row(r)?,
                original_project: r.get("original_project")?,
                others: Vec::new(),
            })
        },
    )
    .optional()
    .map_err(|e| e.to_string())
}

/// Removes a message and answers with it as it was.
pub(crate) fn take(conn: &Connection, id: &str) -> Result<Option<KeptMessage>, String> {
    let kept = read(conn, id)?;
    conn.execute("DELETE FROM message_history WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(kept)
}

/// Puts a message back as it was, in its old place in the list, with every other
/// send of it. It goes over the draft it was saved as since, never over one that
/// was sent, and out of a folder deleted in the meantime.
pub(crate) fn put_back(conn: &Connection, kept: &KeptMessage) -> Result<(), String> {
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    for message in std::iter::once(kept).chain(&kept.others) {
        put_back_one(&tx, message)?;
    }
    tx.commit().map_err(|e| e.to_string())
}

fn put_back_one(conn: &Connection, kept: &KeptMessage) -> Result<(), String> {
    let row = &kept.row;
    conn.execute(
        "DELETE FROM message_history WHERE id = ?1 AND is_draft = 1",
        params![row.id],
    )
    .map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT OR IGNORE INTO message_history \
         (seq, id, text, project_name, terminal_id, terminal_label, at, favorite, images, is_draft, \
          original_project, folder_id) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, \
          (SELECT id FROM message_folders WHERE id = ?12))",
        params![
            row.seq,
            row.id,
            row.text,
            row.project_name,
            row.terminal_id,
            row.terminal_label,
            row.at,
            row.favorite as i64,
            row.images.to_string(),
            row.is_draft as i64,
            kept.original_project,
            row.folder_id,
        ],
    )
    .map(drop)
    .map_err(|e| e.to_string())
}

/// What a paired computer answered on taking out its message `id`: the row under
/// the id it has here, so it is put back there. None from a computer whose lpm
/// is too old to say.
pub(crate) fn taken_there(id: &str, answer: Value) -> Option<KeptMessage> {
    let mut kept = serde_json::from_value::<Option<KeptMessage>>(answer).ok()??;
    kept.row.id = id.to_string();
    Some(kept)
}

#[tauri::command(async)]
pub fn message_history_restore(
    app: AppHandle,
    state: State<MessageHistoryState>,
    message: KeptMessage,
) -> Result<(), String> {
    let there = forward_with(&app, RESTORE_CMD, &message.row.id, |raw| {
        let mut args = json!({ "message": &message });
        args["message"]["id"] = json!(raw);
        args
    });
    match there {
        Some(sent) => sent.map(|_| ()),
        None => state.with_conn(|conn| put_back(conn, &message)),
    }
}

#[cfg(test)]
#[path = "message_history_undo_tests.rs"]
mod tests;
