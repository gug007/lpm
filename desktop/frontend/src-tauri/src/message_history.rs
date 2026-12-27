// Terminal composer message history, backed by SQLite (~/.lpm/message-history.db).
//
// Unlike the JSON-file stores (groups/settings/terminals), history can grow
// unbounded, so it's a real table: each send is an indexed INSERT and the
// popover pages results with keyset pagination (ORDER BY at DESC, seq DESC) +
// a WHERE cursor, rather than loading everything. One serialized connection
// behind a Mutex, opened lazily on first use (mirrors notes_store).
use crate::rt::AppHandle;
use rusqlite::types::Value as SqlValue;
use rusqlite::{params, params_from_iter, Connection, Row};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::State;

use crate::config;
use crate::message_history_drafts::{self, SavedDraft};
use crate::message_history_original::{original_of, scope_clause};
use crate::message_history_repeats::{self, images_json, scope_or_project};
use crate::message_history_search;
use crate::message_history_undo::KeptMessage;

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
    conn.execute_batch(message_history_repeats::INDEX)
        .map_err(|e| e.to_string())
}

pub(crate) fn now_millis() -> i64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn once() -> i64 {
    1
}

fn is_once(sends: &i64) -> bool {
    *sends == 1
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
    // How often it was sent, in the scope listed; absent for once.
    #[serde(default = "once", skip_serializing_if = "is_once")]
    pub sends: i64,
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
    // A row for every send, for what goes by the tab each was sent in.
    #[serde(default)]
    pub every_send: bool,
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
        sends: 1,
        machine: None,
        machine_name: None,
    })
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
    let mut sql = format!("SELECT {COLUMNS} FROM message_history m WHERE 1 = 1");
    let mut args: Vec<SqlValue> = Vec::new();

    sql.push_str(scope_clause(
        &input.scope,
        &input.project_name,
        &input.original_project,
        &mut args,
    ));
    let any_send = |condition| message_history_repeats::any_send(&input.scope, condition);
    if input.collection == "favorites" {
        sql.push_str(&format!(" AND {}", any_send(" AND n.favorite = 1")));
    } else if input.collection == "drafts" {
        sql.push_str(" AND is_draft = 1");
    } else if !input.collection.is_empty() && input.collection != "all" {
        sql.push_str(&format!(" AND {}", any_send(" AND n.folder_id = ?")));
        args.push(input.collection.clone().into());
    }
    let terms = message_history_search::terms(&input.search);
    sql.push_str(&message_history_search::clause(&terms, "m", &mut args));
    if !input.every_send {
        let found = message_history_search::clause(&terms, "n", &mut args);
        let last = message_history_repeats::last_send(&input.scope, &found);
        sql.push_str(&format!(" AND {last}"));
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
    let mut rows = stmt
        .query_map(params_from_iter(args), read_row)
        .and_then(Iterator::collect::<rusqlite::Result<Vec<_>>>)
        .map_err(|e| e.to_string())?;
    if !input.every_send {
        message_history_repeats::gather(conn, &mut rows, &input.scope)?;
    }
    Ok(rows)
}

// Shared INSERT for a sent message or a draft — identical except the is_draft
// flag, so the column list lives in exactly one place.
pub(crate) fn insert_message(
    conn: &Connection,
    message: &AddInput,
    is_draft: bool,
) -> Result<String, String> {
    let id = uuid::Uuid::new_v4().to_string();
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
            images_json(&message.images),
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
    state.with_conn(|conn| insert_message(conn, &message, false).map(drop))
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

// Deletes every send of the message in `scope`, the one it was listed in.
// Answers with it as it was, which message_history_restore puts back.
#[tauri::command(async)]
pub fn message_history_delete(
    app: AppHandle,
    state: State<MessageHistoryState>,
    id: String,
    scope: Option<String>,
) -> Result<Option<KeptMessage>, String> {
    let scope = scope_or_project(scope);
    if let Some(sent) =
        crate::message_history_machines::forward_scoped(&app, "message_history_delete", &id, &scope)
    {
        return sent.map(|answer| crate::message_history_undo::taken_there(&id, answer));
    }
    state.with_conn(|conn| message_history_repeats::take_all(conn, &id, &scope))
}

#[tauri::command(async)]
pub fn message_history_toggle_favorite(
    app: AppHandle,
    state: State<MessageHistoryState>,
    id: String,
    scope: Option<String>,
) -> Result<(), String> {
    toggle_favorite(&app, &state, &id, &scope_or_project(scope)).map(drop)
}

// Toggle a message's star, on the computer that holds it, and return the
// resulting state, so a caller (the mobile remote) can ack with the new value
// without a second round-trip.
pub fn toggle_favorite(
    app: &AppHandle,
    state: &MessageHistoryState,
    id: &str,
    scope: &str,
) -> Result<bool, String> {
    const CMD: &str = "message_history_toggle_favorite";
    match crate::message_history_machines::forward_scoped(app, CMD, id, scope) {
        Some(sent) => sent.map(|starred| starred.as_bool().unwrap_or(false)),
        None => state.with_conn(|conn| message_history_repeats::toggle_favorite(conn, id, scope)),
    }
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
    state.with_conn(|conn| clear(conn, &scope, &project_name, &original_project))
}

pub(crate) fn clear(
    conn: &Connection,
    scope: &str,
    project_name: &str,
    original_project: &str,
) -> Result<(), String> {
    let mut args: Vec<SqlValue> = Vec::new();
    let kept = message_history_repeats::any_send(
        scope,
        " AND (n.favorite = 1 OR n.folder_id IS NOT NULL)",
    );
    let within = scope_clause(scope, project_name, original_project, &mut args);
    conn.execute(
        &format!("DELETE FROM message_history AS m WHERE is_draft = 0 AND NOT {kept}{within}"),
        params_from_iter(args),
    )
    .map(drop)
    .map_err(|e| e.to_string())
}
