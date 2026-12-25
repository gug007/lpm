//! A draft opened in a prompt stays one message. Sending the prompt turns the
//! draft into the sent message, and saving the prompt again updates the draft,
//! so neither leaves a second row, and its star and folder stay on it.
use crate::rt::AppHandle;
use rusqlite::{params, Connection};
use serde::Serialize;

use crate::message_history::{insert_message, now_millis, AddInput, MessageHistoryState};
use crate::message_history_machines::{forward, split_peer_name};
use crate::message_history_original::original_of;
use crate::message_history_undo::{read, take, taken_there, KeptMessage};

/// Asked of a paired computer whose draft was sent or saved from here.
pub(crate) const TAKE_CMD: &str = "message_history_take_draft";

/// A draft just saved, and the draft it was written over, which undoing the save
/// puts back.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedDraft {
    pub id: String,
    pub before: Option<KeptMessage>,
}

fn read_draft(conn: &Connection, id: &str) -> Result<Option<KeptMessage>, String> {
    Ok(read(conn, id)?.filter(|kept| kept.row.is_draft))
}

/// Takes `id` out, only while it is still a draft.
pub(crate) fn take_draft(conn: &Connection, id: &str) -> Result<Option<KeptMessage>, String> {
    match read_draft(conn, id)? {
        Some(_) => take(conn, id),
        None => Ok(None),
    }
}

/// Writes `message` over the draft `id`, sent or still a draft. None when it
/// isn't a draft any more: deleted, or sent from another prompt already.
fn write_over(
    conn: &Connection,
    id: &str,
    message: &AddInput,
    is_draft: bool,
) -> Result<Option<KeptMessage>, String> {
    let Some(before) = read_draft(conn, id)? else {
        return Ok(None);
    };
    let images = serde_json::to_string(&message.images).unwrap_or_else(|_| "{}".into());
    conn.execute(
        "UPDATE message_history SET text = ?2, project_name = ?3, terminal_id = ?4, \
         terminal_label = ?5, at = ?6, images = ?7, is_draft = ?8, original_project = ?9 \
         WHERE id = ?1",
        params![
            id,
            message.text,
            message.project_name,
            message.terminal_id,
            message.terminal_label,
            now_millis(),
            images,
            is_draft as i64,
            original_of(&message.project_name, &message.original_project),
        ],
    )
    .map_err(|e| e.to_string())?;
    Ok(Some(before))
}

/// Stores a prompt that was opened from a draft in that draft's place. None when
/// it wasn't opened from one, or the draft is gone: it is stored as any other.
pub(crate) fn settle(
    app: &AppHandle,
    state: &MessageHistoryState,
    message: &AddInput,
    is_draft: bool,
) -> Result<Option<SavedDraft>, String> {
    let Some(draft) = message.draft_id.as_deref().filter(|id| !id.is_empty()) else {
        return Ok(None);
    };
    if split_peer_name(draft).is_none() {
        let before = state.with_conn(|conn| write_over(conn, draft, message, is_draft))?;
        return Ok(before.map(|before| SavedDraft {
            id: draft.to_string(),
            before: Some(before),
        }));
    }
    // Each computer keeps what was typed on it, so a draft kept on a paired one
    // moves here with its star. It leaves that computer once the prompt is safe
    // here, and stays there when that computer can't be reached.
    let id = state.with_conn(|conn| insert_message(conn, message, is_draft))?;
    let before = forward(app, TAKE_CMD, draft)
        .and_then(Result::ok)
        .and_then(|answer| taken_there(draft, answer));
    if before.as_ref().is_some_and(|kept| kept.row.favorite) {
        state.with_conn(|conn| {
            conn.execute(
                "UPDATE message_history SET favorite = 1 WHERE id = ?1",
                params![id],
            )
            .map(drop)
            .map_err(|e| e.to_string())
        })?;
    }
    Ok(Some(SavedDraft { id, before }))
}

#[cfg(test)]
#[path = "message_history_drafts_tests.rs"]
mod tests;
