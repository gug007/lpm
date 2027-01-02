//! A database as OpenCode 2.0.27 makes it, with only the columns lpm reads, and
//! messages as its sessions hold them.
use crate::agent_conversation::{Item, Transcript};
use crate::agent_conversation_opencode::OpenCodeParser;
use crate::agent_opencode_store::{path_of, Row, Written};
use crate::agent_session_titles::AgentProvider;
use rusqlite::Connection;
use serde_json::{json, Value};
use tempfile::TempDir;

pub(crate) const SESSION: &str = "ses_1";

pub(crate) struct Db {
    pub(crate) dir: TempDir,
    connection: Connection,
    now: i64,
}

impl Db {
    pub(crate) fn new() -> Self {
        let dir = TempDir::new().unwrap();
        let connection = Connection::open(dir.path().join("opencode.db")).unwrap();
        connection
            .execute_batch(
                "PRAGMA journal_mode = WAL;
                 CREATE TABLE session_v2 (id TEXT PRIMARY KEY, directory TEXT NOT NULL,
                   title TEXT, revert TEXT, parent_id TEXT, time_created INTEGER NOT NULL DEFAULT 0,
                   time_idle INTEGER);
                 CREATE TABLE session_message (id TEXT PRIMARY KEY, session_id TEXT NOT NULL,
                   type TEXT NOT NULL, seq INTEGER NOT NULL, time_created INTEGER NOT NULL,
                   time_updated INTEGER NOT NULL, data TEXT NOT NULL);
                 CREATE UNIQUE INDEX session_message_session_seq_idx
                   ON session_message (session_id, seq);
                 INSERT INTO session_v2 (id, directory, title) VALUES ('ses_1', '/repo', 'Fix the cart');
                 INSERT INTO session_v2 (id, directory) VALUES ('ses_2', '/repo');",
            )
            .unwrap();
        Self {
            dir,
            connection,
            now: 1_000,
        }
    }

    /// A database as OpenCode 2.7.0 makes it: the parts of an answer have rows of
    /// their own, and its message holds none.
    pub(crate) fn in_parts() -> Self {
        let db = Self::new();
        db.run(
            "CREATE TABLE session_part (message_id TEXT NOT NULL, session_id TEXT NOT NULL,
               ordinal INTEGER NOT NULL, type TEXT NOT NULL, call_id TEXT,
               time_created INTEGER NOT NULL, time_updated INTEGER NOT NULL, data TEXT NOT NULL,
               PRIMARY KEY (message_id, ordinal));",
        );
        db
    }

    pub(crate) fn transcript(&self) -> Transcript {
        Transcript {
            provider: AgentProvider::OpenCode,
            path: path_of(self.dir.path(), SESSION),
        }
    }

    /// Adds message `id`, or writes it again.
    pub(crate) fn put(&mut self, session: &str, id: &str, kind: &str, seq: i64, data: &Value) {
        self.now += 1;
        self.connection
            .execute(
                "INSERT INTO session_message VALUES (?1, ?2, ?3, ?4, ?5, ?5, ?6)
                 ON CONFLICT (id) DO UPDATE SET data = ?6, time_updated = ?5",
                (id, session, kind, seq, self.now, data.to_string()),
            )
            .unwrap();
    }

    /// Adds part `ordinal` of message `id`, or writes it again. OpenCode times it by
    /// when it happened, which is before a message written earlier says it was.
    pub(crate) fn put_part(&mut self, session: &str, id: &str, ordinal: i64, data: &Value) {
        self.now += 1;
        self.connection
            .execute(
                "INSERT INTO session_part VALUES (?1, ?2, ?3, ?4, NULL, ?5, ?5, ?6)
                 ON CONFLICT (message_id, ordinal) DO UPDATE SET data = ?6, time_updated = ?5",
                (
                    id,
                    session,
                    ordinal,
                    data["type"].as_str().unwrap(),
                    self.now - 100,
                    data.to_string(),
                ),
            )
            .unwrap();
    }

    pub(crate) fn run(&self, sql: &str) {
        self.connection.execute_batch(sql).unwrap();
    }
}

pub(crate) fn row(id: &str, kind: &str, data: Value) -> Row {
    Row {
        id: id.into(),
        kind: kind.into(),
        seq: 0,
        written: Written::default(),
        hash: 0,
        data,
    }
}

/// The entries `rows` make, as a list reads them.
pub(crate) fn items(rows: &[Row]) -> Vec<Item> {
    let mut parser = OpenCodeParser::new("/repo".into());
    rows.iter().for_each(|row| parser.feed(row));
    parser.items().to_vec()
}

pub(crate) fn prompt(text: &str) -> Value {
    json!({ "time": { "created": 1_000 }, "text": text, "files": [], "agents": [] })
}

/// An answer that's over, holding `content`.
pub(crate) fn answer(content: Value) -> Value {
    json!({
        "time": { "created": 2_000, "streamed": 8_000, "completed": 9_000 },
        "agent": "build",
        "model": { "id": "big-pickle", "providerID": "opencode", "variant": "default" },
        "content": content,
        "finish": "stop",
        "cost": 0,
        "tokens": { "input": 100, "output": 20, "reasoning": 5, "cache": { "read": 900, "write": 0 } },
    })
}

/// A call of `name` that ran from 3s to 5s, in `state`.
pub(crate) fn tool(name: &str, state: Value) -> Value {
    json!({
        "type": "tool", "id": "call_1", "name": name, "executed": false, "state": state,
        "time": { "created": 2_500, "ran": 3_000, "completed": 5_000 },
    })
}

pub(crate) fn completed(input: Value, text: &str, metadata: Value) -> Value {
    json!({
        "status": "completed", "input": input,
        "content": [{ "type": "text", "text": text }], "metadata": metadata,
    })
}
