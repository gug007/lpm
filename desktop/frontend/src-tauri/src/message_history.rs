// Terminal composer message history, backed by SQLite (~/.lpm/message-history.db).
//
// Unlike the JSON-file stores (groups/settings/terminals), history can grow
// unbounded, so it's a real table: each send is an indexed INSERT and the
// popover pages results with keyset pagination (ORDER BY at DESC, seq DESC) +
// a WHERE cursor, rather than loading everything. One serialized connection
// behind a Mutex, opened lazily on first use (mirrors notes_store).
use crate::rt::AppHandle;
use rusqlite::types::Value as SqlValue;
use rusqlite::{params, params_from_iter, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::State;

use crate::config;
use crate::message_history_drafts::{self, SavedDraft};
use crate::message_history_original::{original_of, scope_clause};
use crate::message_history_undo::{self, KeptMessage};

const MAX_PAGE: i64 = 500;

// A row's columns, in the order read_row takes them.
pub(crate) const COLUMNS: &str = "seq, id, text, project_name, terminal_id, terminal_label, at, favorite, folder_id, is_draft, images";

#[derive(Default)]
pub struct MessageHistoryState {
    conn: Mutex<Option<Connection>>,
}

impl MessageHistoryState {
    pub(crate) fn with_conn<T>(
        &self,
        f: impl FnOnce(&Connection) -> Result<T, String>,
    ) -> Result<T, String> {
        let mut guard = self.conn.lock().unwrap();
        if guard.is_none() {
            *guard = Some(open()?);
        }
        f(guard.as_ref().unwrap())
    }
}

fn open() -> Result<Connection, String> {
    config::ensure_dirs()?;
    let conn = Connection::open(config::message_history_path()).map_err(|e| e.to_string())?;
    prepare(&conn)?;
    Ok(conn)
}

pub(crate) fn prepare(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS message_history (
            seq INTEGER PRIMARY KEY AUTOINCREMENT,
            id TEXT UNIQUE NOT NULL,
            text TEXT NOT NULL,
            project_name TEXT NOT NULL,
            terminal_id TEXT NOT NULL,
            terminal_label TEXT NOT NULL,
            at INTEGER NOT NULL,
            favorite INTEGER NOT NULL DEFAULT 0,
            images TEXT NOT NULL DEFAULT '{}',
            folder_id TEXT,
            is_draft INTEGER NOT NULL DEFAULT 0,
            original_project TEXT NOT NULL DEFAULT ''
        );
        CREATE TABLE IF NOT EXISTS message_folders (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            created_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_mh_order ON message_history(at DESC, seq DESC);
        "#,
    )
    .map_err(|e| e.to_string())?;
    // Migrate DBs created before these columns existed (each errors if already
    // present, which is fine). The folder_id index is created AFTER the column
    // so it doesn't reference a missing column on an older DB.
    let _ = conn
        .execute_batch("ALTER TABLE message_history ADD COLUMN images TEXT NOT NULL DEFAULT '{}';");
    let _ = conn.execute_batch("ALTER TABLE message_history ADD COLUMN folder_id TEXT;");
    // Drafts are saved-but-unsent prompts. They live in the same table (so they
    // surface in the history popover alongside sent messages) but are flagged so
    // the UI can badge them and "clear history" can spare them.
    let _ = conn.execute_batch(
        "ALTER TABLE message_history ADD COLUMN is_draft INTEGER NOT NULL DEFAULT 0;",
    );
    // The "this project" scope filters by original_project, so the old
    // per-terminal index is dead weight; drop it on DBs that still carry it.
    let _ = conn.execute_batch("DROP INDEX IF EXISTS idx_mh_terminal;");
    conn.execute_batch("CREATE INDEX IF NOT EXISTS idx_mh_folder ON message_history(folder_id);")
        .map_err(|e| e.to_string())?;
    let _ = crate::message_history_original::migrate(conn);
    Ok(())
}

pub(crate) fn now_millis() -> i64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryRow {
    pub seq: i64,
    pub id: String,
    pub text: String,
    pub project_name: String,
    pub terminal_id: String,
    pub terminal_label: String,
    pub at: i64,
    pub favorite: bool,
    pub folder_id: Option<String>,
    // A saved-but-unsent prompt, kept in history so it can be reopened later.
    pub is_draft: bool,
    // Map of "[Image #N]" token index -> resolved file path, so recall can
    // rebuild image chips instead of pasting the raw path.
    pub images: serde_json::Value,
    // The paired computer a row was typed on (its slug) and its name; absent for
    // this computer's own rows.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub machine: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub machine_name: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddInput {
    pub text: String,
    pub project_name: String,
    pub terminal_id: String,
    pub terminal_label: String,
    #[serde(default)]
    pub images: std::collections::HashMap<String, String>,
    // The original this project was duplicated from, as the UI names it; empty
    // to look it up (see message_history_original).
    #[serde(default)]
    pub original_project: String,
    // The draft the prompt was opened from (see message_history_drafts).
    #[serde(default)]
    pub draft_id: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct QueryInput {
    pub scope: String, // "project" | "all"
    pub terminal_id: String,
    pub project_name: String,
    #[serde(default)]
    pub original_project: String,
    pub terminal_label: String,
    pub collection: String, // "" / "all" = none, "favorites", "drafts", or a folder id
    pub search: String,     // "" = no filter
    pub cursor_at: Option<i64>,
    pub cursor_seq: Option<i64>,
    pub limit: i64,
    // Merge in every connected paired computer's history (message_history_machines).
    #[serde(default)]
    pub machines: bool,
    // The computer the cursor row came from (None = this one).
    #[serde(default)]
    pub cursor_machine: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Folder {
    pub id: String,
    pub name: String,
    pub count: i64,
}

pub(crate) fn read_row(r: &Row) -> rusqlite::Result<HistoryRow> {
    Ok(HistoryRow {
        seq: r.get(0)?,
        id: r.get(1)?,
        text: r.get(2)?,
        project_name: r.get(3)?,
        terminal_id: r.get(4)?,
        terminal_label: r.get(5)?,
        at: r.get(6)?,
        favorite: r.get::<_, i64>(7)? != 0,
        folder_id: r.get(8)?,
        is_draft: r.get::<_, i64>(9)? != 0,
        images: serde_json::from_str(&r.get::<_, String>(10)?)
            .unwrap_or_else(|_| serde_json::json!({})),
        machine: None,
        machine_name: None,
    })
}

// Escape LIKE wildcards so a literal % or _ in the query matches itself.
fn escape_like(s: &str) -> String {
    s.replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_")
}

#[tauri::command(async)]
pub fn message_history_query(
    app: AppHandle,
    state: State<MessageHistoryState>,
    input: QueryInput,
) -> Result<Vec<HistoryRow>, String> {
    if input.machines {
        return crate::message_history_machines::query(&app, &input);
    }
    query_local(&state, &input)
}

pub(crate) fn query_local(
    state: &MessageHistoryState,
    input: &QueryInput,
) -> Result<Vec<HistoryRow>, String> {
    state.with_conn(|conn| query_with(conn, input))
}

pub(crate) fn query_with(conn: &Connection, input: &QueryInput) -> Result<Vec<HistoryRow>, String> {
    let mut sql = format!("SELECT {COLUMNS} FROM message_history WHERE 1 = 1");
    let mut args: Vec<SqlValue> = Vec::new();

    sql.push_str(scope_clause(
        &input.scope,
        &input.project_name,
        &input.original_project,
        &mut args,
    ));
    if input.collection == "favorites" {
        sql.push_str(" AND favorite = 1");
    } else if input.collection == "drafts" {
        sql.push_str(" AND is_draft = 1");
    } else if !input.collection.is_empty() && input.collection != "all" {
        sql.push_str(" AND folder_id = ?");
        args.push(input.collection.clone().into());
    }
    let q = input.search.trim();
    if !q.is_empty() {
        sql.push_str(
            " AND (text LIKE ? ESCAPE '\\' OR project_name LIKE ? ESCAPE '\\' \
             OR terminal_label LIKE ? ESCAPE '\\')",
        );
        let like = format!("%{}%", escape_like(q));
        args.push(like.clone().into());
        args.push(like.clone().into());
        args.push(like.into());
    }
    if let (Some(at), Some(seq)) = (input.cursor_at, input.cursor_seq) {
        sql.push_str(" AND (at < ? OR (at = ? AND seq < ?))");
        args.push(at.into());
        args.push(at.into());
        args.push(seq.into());
    }
    sql.push_str(" ORDER BY at DESC, seq DESC LIMIT ?");
    args.push(input.limit.clamp(1, MAX_PAGE).into());

    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params_from_iter(args), read_row)
        .map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

// Shared INSERT for a sent message or a draft — identical except the is_draft
// flag, so the column list lives in exactly one place.
pub(crate) fn insert_message(
    conn: &Connection,
    message: &AddInput,
    is_draft: bool,
) -> Result<String, String> {
    let id = uuid::Uuid::new_v4().to_string();
    let images = serde_json::to_string(&message.images).unwrap_or_else(|_| "{}".into());
    conn.execute(
        "INSERT INTO message_history \
         (id, text, project_name, terminal_id, terminal_label, at, favorite, images, is_draft, original_project) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, ?7, ?8, ?9)",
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
    Ok(id)
}

#[tauri::command(async)]
pub fn message_history_add(
    app: AppHandle,
    state: State<MessageHistoryState>,
    message: AddInput,
) -> Result<(), String> {
    if message_history_drafts::settle(&app, &state, &message, false)?.is_some() {
        return Ok(());
    }
    state.with_conn(|conn| {
        // Skip an immediate repeat: same text on the same terminal as the newest
        // sent row (matches the composer's ↑/↓ recall de-duping). Drafts are
        // excluded so sending a prompt right after saving it as a draft still
        // records the send.
        let is_repeat = conn
            .query_row(
                "SELECT terminal_id, text FROM message_history WHERE is_draft = 0 \
                 ORDER BY at DESC, seq DESC LIMIT 1",
                [],
                |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
            )
            .optional()
            .map_err(|e| e.to_string())?
            .map(|(tid, text)| tid == message.terminal_id && text == message.text)
            .unwrap_or(false);
        if is_repeat {
            return Ok(());
        }
        insert_message(conn, &message, false).map(|_| ())
    })
}

// Save the composer's current prompt as an unsent draft. Unlike a send this
// never de-dupes (the user asked to keep this exact text) and flags the row so
// the popover badges it and "clear history" leaves it alone. Returns what
// undoing the save takes.
#[tauri::command(async)]
pub fn message_history_save_draft(
    app: AppHandle,
    state: State<MessageHistoryState>,
    message: AddInput,
) -> Result<SavedDraft, String> {
    if let Some(saved) = message_history_drafts::settle(&app, &state, &message, true)? {
        return Ok(saved);
    }
    let id = state.with_conn(|conn| insert_message(conn, &message, true))?;
    Ok(SavedDraft { id, before: None })
}

// Answers with the message as it was, which message_history_restore puts back.
#[tauri::command(async)]
pub fn message_history_delete(
    app: AppHandle,
    state: State<MessageHistoryState>,
    id: String,
) -> Result<Option<KeptMessage>, String> {
    if let Some(sent) =
        crate::message_history_machines::forward(&app, "message_history_delete", &id)
    {
        return sent.map(|answer| message_history_undo::taken_there(&id, answer));
    }
    state.with_conn(|conn| message_history_undo::take(conn, &id))
}

#[tauri::command(async)]
pub fn message_history_toggle_favorite(
    app: AppHandle,
    state: State<MessageHistoryState>,
    id: String,
) -> Result<(), String> {
    if let Some(sent) =
        crate::message_history_machines::forward(&app, "message_history_toggle_favorite", &id)
    {
        return sent.map(|_| ());
    }
    toggle_favorite_state(&state, &id).map(|_| ())
}

// Toggle a message's favorite flag and return the resulting state, so a caller
// (the mobile remote) can ack with the new value without a second round-trip.
pub fn toggle_favorite_state(state: &MessageHistoryState, id: &str) -> Result<bool, String> {
    state.with_conn(|conn| {
        conn.execute(
            "UPDATE message_history SET favorite = 1 - favorite WHERE id = ?1",
            params![id],
        )
        .map_err(|e| e.to_string())?;
        let fav: Option<i64> = conn
            .query_row(
                "SELECT favorite FROM message_history WHERE id = ?1",
                params![id],
                |r| r.get(0),
            )
            .optional()
            .map_err(|e| e.to_string())?;
        Ok(fav.unwrap_or(0) != 0)
    })
}

// Clear keeps favorited, foldered, and draft messages, so curated saves survive
// a "clear history".
#[tauri::command(async)]
pub fn message_history_clear(
    state: State<MessageHistoryState>,
    scope: String,
    terminal_id: String,
    project_name: String,
    terminal_label: String,
    original_project: Option<String>,
) -> Result<(), String> {
    // Sent by every caller, but the project alone scopes a clear.
    let _ = (terminal_id, terminal_label);
    let original_project = original_project.unwrap_or_default();
    state.with_conn(|conn| {
        let mut sql = String::from(
            "DELETE FROM message_history WHERE favorite = 0 AND folder_id IS NULL AND is_draft = 0",
        );
        let mut args: Vec<SqlValue> = Vec::new();
        sql.push_str(scope_clause(
            &scope,
            &project_name,
            &original_project,
            &mut args,
        ));
        conn.execute(&sql, params_from_iter(args))
            .map_err(|e| e.to_string())?;
        Ok(())
    })
}

#[tauri::command(async)]
pub fn message_history_folders(state: State<MessageHistoryState>) -> Result<Vec<Folder>, String> {
    state.with_conn(|conn| {
        let mut stmt = conn
            .prepare(
                "SELECT f.id, f.name, COUNT(m.seq) \
                 FROM message_folders f \
                 LEFT JOIN message_history m ON m.folder_id = f.id \
                 GROUP BY f.id, f.name \
                 ORDER BY f.name COLLATE NOCASE",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(Folder {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    count: r.get(2)?,
                })
            })
            .map_err(|e| e.to_string())?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row.map_err(|e| e.to_string())?);
        }
        Ok(out)
    })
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
) -> Result<(), String> {
    state.with_conn(|conn| {
        conn.execute(
            "UPDATE message_history SET folder_id = ?1 WHERE id = ?2",
            params![folder_id, message_id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    })
}
