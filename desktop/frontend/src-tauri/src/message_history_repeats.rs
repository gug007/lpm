//! A prompt sent more than once is one row: listed when it was last sent, with
//! how often it was. Every send stays a row of its own in the table, so a row's
//! star, folder and Delete go for all of them.
//!
//! The sends of one prompt have the same words and the same attachments, in the
//! scope the list shows. A draft is only ever itself.
use rusqlite::{params, Connection};
use std::collections::{BTreeMap, HashMap};

use crate::message_history::HistoryRow;
use crate::message_history_undo::{take, KeptMessage};

/// Finds the sends of a prompt without the index holding whole prompts.
pub(crate) const INDEX: &str = "CREATE INDEX IF NOT EXISTS idx_mh_words \
     ON message_history(substr(text, 1, 64), at);";

/// The scope a row was listed in; a caller that doesn't say, such as an older
/// lpm, means its project.
pub(crate) fn scope_or_project(scope: Option<String>) -> String {
    scope.unwrap_or_else(|| "project".into())
}

/// `n` is a send of the prompt `m` is, in the scope listed.
fn same_prompt(scope: &str) -> String {
    let project = if scope == "project" {
        " AND n.original_project = m.original_project"
    } else {
        ""
    };
    format!(
        "substr(n.text, 1, 64) = substr(m.text, 1, 64) AND n.text = m.text \
         AND n.images = m.images AND n.is_draft = m.is_draft \
         AND (m.is_draft = 0 OR n.seq = m.seq){project}"
    )
}

/// Some send of the prompt `m` is meets `condition`, said of `n`.
pub(crate) fn any_send(scope: &str, condition: &str) -> String {
    format!(
        "EXISTS (SELECT 1 FROM message_history n INDEXED BY idx_mh_words WHERE {}{condition})",
        same_prompt(scope)
    )
}

/// `m` is the last send of its prompt among those that meet `condition`.
pub(crate) fn last_send(scope: &str, condition: &str) -> String {
    let later = format!(" AND n.at >= m.at AND (n.at > m.at OR n.seq > m.seq){condition}");
    format!("NOT {}", any_send(scope, &later))
}

/// How often each listed prompt was sent, and the star and folder of any send.
pub(crate) fn gather(
    conn: &Connection,
    rows: &mut [HistoryRow],
    scope: &str,
) -> Result<(), String> {
    let mut stmt = conn
        .prepare(&format!(
            "SELECT n.favorite, n.folder_id \
             FROM message_history m JOIN message_history n INDEXED BY idx_mh_words \
             WHERE m.seq = ?1 AND {} ORDER BY n.at DESC, n.seq DESC",
            same_prompt(scope)
        ))
        .map_err(|e| e.to_string())?;
    for row in rows.iter_mut().filter(|row| !row.is_draft) {
        let sends = stmt
            .query_map(params![row.seq], |r| {
                Ok((r.get::<_, i64>(0)? != 0, r.get::<_, Option<String>>(1)?))
            })
            .and_then(Iterator::collect::<rusqlite::Result<Vec<_>>>)
            .map_err(|e| e.to_string())?;
        row.sends = sends.len().max(1) as i64;
        row.favorite = sends.iter().any(|(favorite, _)| *favorite);
        row.folder_id = sends.into_iter().find_map(|(_, folder)| folder);
    }
    Ok(())
}

/// Every send of the prompt `id` is, that one first. Empty once it is gone.
fn sends_of(conn: &Connection, id: &str, scope: &str) -> Result<Vec<String>, String> {
    conn.prepare(&format!(
        "SELECT n.id FROM message_history m JOIN message_history n INDEXED BY idx_mh_words \
         WHERE m.id = ?1 AND {} ORDER BY n.id <> m.id, n.at DESC, n.seq DESC",
        same_prompt(scope)
    ))
    .and_then(|mut stmt| {
        stmt.query_map(params![id], |r| r.get(0))?
            .collect::<rusqlite::Result<Vec<_>>>()
    })
    .map_err(|e| e.to_string())
}

/// Stars the prompt, or takes the star off every send that has one. Answers with
/// whether it is starred now.
pub(crate) fn toggle_favorite(conn: &Connection, id: &str, scope: &str) -> Result<bool, String> {
    let favorite: Option<i64> = conn
        .query_row(
            &format!(
                "SELECT MAX(n.favorite) \
                 FROM message_history m JOIN message_history n INDEXED BY idx_mh_words \
                 WHERE m.id = ?1 AND {}",
                same_prompt(scope)
            ),
            params![id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    let Some(favorite) = favorite else {
        return Ok(false);
    };
    let star = favorite == 0;
    set_all(conn, id, scope, "favorite", star as i64)?;
    Ok(star)
}

pub(crate) fn set_folder(
    conn: &Connection,
    id: &str,
    scope: &str,
    folder: Option<String>,
) -> Result<(), String> {
    set_all(conn, id, scope, "folder_id", folder)
}

fn set_all(
    conn: &Connection,
    id: &str,
    scope: &str,
    column: &str,
    value: impl rusqlite::ToSql,
) -> Result<(), String> {
    conn.execute(
        &format!(
            "UPDATE message_history SET {column} = ?1 WHERE seq IN (SELECT n.seq \
             FROM message_history m JOIN message_history n INDEXED BY idx_mh_words \
             WHERE m.id = ?2 AND {})",
            same_prompt(scope)
        ),
        params![value, id],
    )
    .map(|_| ())
    .map_err(|e| e.to_string())
}

/// Takes out every send of a prompt. Answers with the one asked for, as it was,
/// holding the rest.
pub(crate) fn take_all(
    conn: &Connection,
    id: &str,
    scope: &str,
) -> Result<Option<KeptMessage>, String> {
    let sends = sends_of(conn, id, scope)?;
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    let mut kept: Option<KeptMessage> = None;
    for send in &sends {
        let Some(taken) = take(&tx, send)? else {
            continue;
        };
        match &mut kept {
            Some(first) => first.others.push(taken),
            None => kept = Some(taken),
        }
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(kept)
}

/// A message's attachments as they are stored: in one order, so the same ones
/// always read the same.
pub(crate) fn images_json(images: &HashMap<String, String>) -> String {
    let images: BTreeMap<_, _> = images.iter().collect();
    serde_json::to_string(&images).unwrap_or_else(|_| "{}".into())
}

#[cfg(test)]
#[path = "message_history_repeats_tests.rs"]
mod tests;
