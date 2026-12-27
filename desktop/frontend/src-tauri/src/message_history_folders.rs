//! The folders messages are filed in, each computer's own.
use rusqlite::{params, Connection};
use serde::Serialize;
use tauri::State;

use crate::message_history::{now_millis, MessageHistoryState};
use crate::message_history_repeats::{self, scope_or_project};

/// The phone may send `historyRenameFolder`.
pub(crate) const PHONE_FEATURE: &str = "historyRenameFolder";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Folder {
    pub id: String,
    pub name: String,
    pub count: i64,
}

fn list(conn: &Connection) -> Result<Vec<Folder>, String> {
    // A prompt counts once however often it was sent, as its folder lists it.
    conn.prepare(
        "SELECT f.id, f.name, COUNT(DISTINCT CASE WHEN m.is_draft THEN m.id \
                ELSE m.text || char(0) || m.images END) \
         FROM message_folders f \
         LEFT JOIN message_history m ON m.folder_id = f.id \
         GROUP BY f.id, f.name \
         ORDER BY f.name COLLATE NOCASE",
    )
    .and_then(|mut stmt| {
        stmt.query_map([], |r| {
            Ok(Folder {
                id: r.get(0)?,
                name: r.get(1)?,
                count: r.get(2)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()
    })
    .map_err(|e| e.to_string())
}

fn rename(conn: &Connection, id: &str, name: &str) -> Result<(), String> {
    let name = name.trim();
    if name.is_empty() {
        return Ok(());
    }
    conn.execute(
        "UPDATE message_folders SET name = ?1 WHERE id = ?2",
        params![name, id],
    )
    .map(drop)
    .map_err(|e| e.to_string())
}

#[tauri::command(async)]
pub fn message_history_folders(state: State<MessageHistoryState>) -> Result<Vec<Folder>, String> {
    state.with_conn(list)
}

#[tauri::command(async)]
pub fn message_history_create_folder(
    state: State<MessageHistoryState>,
    name: String,
) -> Result<Folder, String> {
    let name = name.trim().to_string();
    if name.is_empty() {
        return Err("Folder name cannot be empty".into());
    }
    state.with_conn(|conn| {
        let id = uuid::Uuid::new_v4().to_string();
        conn.execute(
            "INSERT INTO message_folders (id, name, created_at) VALUES (?1, ?2, ?3)",
            params![id, name, now_millis()],
        )
        .map_err(|e| e.to_string())?;
        Ok(Folder { id, name, count: 0 })
    })
}

// An empty name leaves the folder as it is called.
#[tauri::command(async)]
pub fn message_history_rename_folder(
    state: State<MessageHistoryState>,
    id: String,
    name: String,
) -> Result<(), String> {
    state.with_conn(|conn| rename(conn, &id, &name))
}

// Deleting a folder un-files its messages (they stay in history) rather than
// deleting them.
#[tauri::command(async)]
pub fn message_history_delete_folder(
    state: State<MessageHistoryState>,
    id: String,
) -> Result<(), String> {
    state.with_conn(|conn| {
        conn.execute(
            "UPDATE message_history SET folder_id = NULL WHERE folder_id = ?1",
            params![id],
        )
        .map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM message_folders WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    })
}

// Move a message into a folder, or pass null to remove it from its folder.
#[tauri::command(async)]
pub fn message_history_set_folder(
    state: State<MessageHistoryState>,
    message_id: String,
    folder_id: Option<String>,
    scope: Option<String>,
) -> Result<(), String> {
    let scope = scope_or_project(scope);
    state
        .with_conn(|conn| message_history_repeats::set_folder(conn, &message_id, &scope, folder_id))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::message_history::prepare;

    fn history() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        prepare(&conn).unwrap();
        conn.execute_batch(
            r#"INSERT INTO message_folders (id, name, created_at) VALUES ('f1', 'Release', 1);
               INSERT INTO message_history
                 (id, text, project_name, terminal_id, terminal_label, at, folder_id, is_draft)
               VALUES ('a', 'Ship it', 'web', 'hk', 'Claude', 10, 'f1', 0),
                      ('b', 'Ship it', 'web', 'hk', 'Claude', 20, 'f1', 0),
                      ('c', 'Ship it', 'web', 'hk', 'Claude', 30, 'f1', 1);"#,
        )
        .unwrap();
        conn
    }

    #[test]
    fn a_renamed_folder_keeps_its_prompts() {
        let conn = history();
        rename(&conn, "f1", " Reviews ").unwrap();
        rename(&conn, "f1", "  ").unwrap();
        let folders = list(&conn).unwrap();
        assert_eq!(folders[0].name, "Reviews");
        assert_eq!(folders[0].id, "f1");
        assert_eq!(folders[0].count, 2);
    }
}
