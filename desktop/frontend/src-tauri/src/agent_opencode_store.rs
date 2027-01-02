//! OpenCode 2's store: every session's messages in one `opencode.db`, a row for
//! each that the CLI writes again as it changes. A session there is named by a
//! path, the database's with the session's id after it, so a conversation kept
//! in one goes wherever a transcript file's does. Newer databases keep the parts
//! of an answer apart from it (agent_opencode_parts.rs); here they're together.
//!
//! The database is opened for each reading and let go: a connection held open
//! would keep OpenCode from folding its log away as it quits.
use crate::agent_opencode_parts::{self as parts, Parts};
use crate::agent_sessions::open_store;
use rusqlite::{Connection, OptionalExtension, Row as SqlRow};
use serde_json::Value;
use std::fs::{File, Metadata};
use std::hash::{DefaultHasher, Hash, Hasher};
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::time::SystemTime;

const FILE: &str = "opencode.db";
/// How much of the `-shm` file says whether the log grew: one copy of its
/// header, which counts every commit.
const LOG_HEADER: usize = 48;

#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Session {
    db: PathBuf,
    id: String,
}

/// What the database looked like when it was read. Any write changes it.
#[derive(Debug, Clone, Default, PartialEq)]
pub(crate) struct Stamp {
    db: Option<(SystemTime, u64)>,
    log: Option<(SystemTime, u64)>,
    commits: Option<[u8; LOG_HEADER]>,
}

impl Stamp {
    /// There was no database.
    pub(crate) fn gone(&self) -> bool {
        self.db.is_none()
    }
}

/// One message, as it stands.
pub(crate) struct Row {
    pub(crate) id: String,
    pub(crate) kind: String,
    pub(crate) seq: i64,
    pub(crate) written: Written,
    /// What its words hash to, to tell whether it changed.
    pub(crate) hash: u64,
    pub(crate) data: Value,
}

/// When a message and its parts were last written, each by a clock of its own.
#[derive(Debug, Clone, Copy, Default)]
pub(crate) struct Written {
    message: i64,
    parts: i64,
}

impl Written {
    pub(crate) fn newest(self, other: Self) -> Self {
        Self {
            message: self.message.max(other.message),
            parts: self.parts.max(other.parts),
        }
    }
}

/// A sub-agent's session.
pub(crate) struct Agent {
    pub(crate) id: String,
    /// Its work is over.
    pub(crate) idle: bool,
}

/// The path that names `session` in the OpenCode data folder `data`.
pub(crate) fn path_of(data: &Path, session: &str) -> PathBuf {
    data.join(FILE).join(session)
}

impl Session {
    pub(crate) fn at(path: &Path) -> Option<Self> {
        Some(Self {
            db: path.parent()?.to_path_buf(),
            id: path.file_name()?.to_str()?.to_string(),
        })
    }

    /// Whether the database has the session, kept the way OpenCode 2 does.
    pub(crate) fn exists(&self) -> bool {
        self.open().is_ok_and(|store| store.directory().is_ok())
    }

    pub(crate) fn open(&self) -> io::Result<Store<'_>> {
        let connection = open_store(&self.db)
            .ok_or_else(|| io::Error::other("OpenCode's sessions can't be read."))?;
        // Every statement of one reading sees the same database.
        connection
            .execute_batch("BEGIN")
            .map_err(io::Error::other)?;
        Ok(Store {
            part_rows: parts::have_rows(&connection),
            connection,
            id: &self.id,
        })
    }

    pub(crate) fn stamp(&self) -> Stamp {
        Stamp {
            db: std::fs::metadata(&self.db).ok().and_then(written),
            log: std::fs::metadata(self.beside("-wal"))
                .ok()
                .and_then(written),
            commits: self.commits(),
        }
    }

    fn commits(&self) -> Option<[u8; LOG_HEADER]> {
        let mut header = [0; LOG_HEADER];
        File::open(self.beside("-shm"))
            .ok()?
            .read_exact(&mut header)
            .ok()?;
        Some(header)
    }

    fn beside(&self, suffix: &str) -> PathBuf {
        let mut name = self.db.clone().into_os_string();
        name.push(suffix);
        name.into()
    }
}

fn written(meta: Metadata) -> Option<(SystemTime, u64)> {
    Some((meta.modified().ok()?, meta.len()))
}

/// A session of an open database.
pub(crate) struct Store<'a> {
    connection: Connection,
    id: &'a str,
    /// The database keeps the parts of an answer in rows of their own.
    part_rows: bool,
}

const COLUMNS: &str = "id, type, seq, time_updated, data";

impl Store<'_> {
    pub(crate) fn id(&self) -> &str {
        self.id
    }

    /// The folder the session runs in, which its tools name files from.
    pub(crate) fn directory(&self) -> rusqlite::Result<String> {
        self.connection.query_row(
            "SELECT COALESCE(s.directory, '') FROM session_v2 s \
             WHERE s.id = ?1 AND (SELECT count(*) FROM pragma_table_info('session_message') \
             WHERE name IN ('session_id', 'seq', 'time_updated', 'data')) = 4",
            [self.id],
            |row| row.get(0),
        )
    }

    /// Where the conversation ends: the messages from here on were undone and
    /// only wait to be brought back.
    pub(crate) fn undone_from(&self) -> rusqlite::Result<i64> {
        let seq: Option<i64> = self
            .connection
            .query_row(
                "SELECT m.seq FROM session_v2 s JOIN session_message m \
                 ON m.id = json_extract(s.revert, '$.messageID') AND m.session_id = s.id \
                 WHERE s.id = ?1 AND s.revert IS NOT NULL",
                [self.id],
                |row| row.get(0),
            )
            .optional()?;
        Ok(seq.unwrap_or(i64::MAX))
    }

    /// The newest `limit` messages before `end`, oldest first, and whether there
    /// are older ones.
    pub(crate) fn newest(&self, end: i64, limit: usize) -> rusqlite::Result<(Vec<Row>, bool)> {
        let limit = i64::try_from(limit).unwrap_or(i64::MAX - 1);
        let mut statement = self.connection.prepare(&format!(
            "SELECT {COLUMNS} FROM session_message \
             WHERE session_id = ?1 AND seq < ?2 ORDER BY seq DESC LIMIT ?3"
        ))?;
        let mut rows: Vec<Row> = statement
            .query_map((self.id, end, limit.saturating_add(1)), |row| self.row(row))?
            .collect::<Result<_, _>>()?;
        let more = rows.len() as i64 > limit;
        if more {
            rows.pop();
        }
        rows.reverse();
        Ok((rows, more))
    }

    /// The messages in `from..end`, oldest first.
    pub(crate) fn between(&self, from: i64, end: i64) -> rusqlite::Result<Vec<Row>> {
        let mut statement = self.connection.prepare(&format!(
            "SELECT {COLUMNS} FROM session_message \
             WHERE session_id = ?1 AND seq >= ?2 AND seq < ?3 ORDER BY seq"
        ))?;
        let rows = statement
            .query_map((self.id, from, end), |row| self.row(row))?
            .collect();
        rows
    }

    /// Those of them written at `since` or later: their place and their hash.
    pub(crate) fn written_since(
        &self,
        from: i64,
        end: i64,
        since: Written,
    ) -> rusqlite::Result<Vec<(i64, u64)>> {
        let changed = match self.part_rows {
            true => format!("OR {}", parts::written_since(since.parts)),
            false => String::new(),
        };
        let mut statement = self.connection.prepare(&format!(
            "SELECT {COLUMNS} FROM session_message m \
             WHERE session_id = ?1 AND seq >= ?2 AND seq < ?3 AND (time_updated >= ?4 {changed}) \
             ORDER BY seq"
        ))?;
        let rows = statement
            .query_map((self.id, from, end, since.message), |row| {
                let (data, parts) = self.stored(row)?;
                Ok((row.get(2)?, hash_of(data, &parts)))
            })?
            .collect();
        rows
    }

    /// How many messages `from..end` holds.
    pub(crate) fn count(&self, from: i64, end: i64) -> rusqlite::Result<usize> {
        let held: i64 = self.connection.query_row(
            "SELECT count(*) FROM session_message \
             WHERE session_id = ?1 AND seq >= ?2 AND seq < ?3",
            (self.id, from, end),
            |row| row.get(0),
        )?;
        Ok(usize::try_from(held).unwrap_or(0))
    }

    /// The message that says work sent to the background is over.
    pub(crate) fn came_back(&self, work: &str) -> rusqlite::Result<Option<Value>> {
        let found = self
            .connection
            .query_row(
                &format!(
                    "SELECT {COLUMNS} FROM session_message \
                     WHERE session_id = ?1 AND type = 'synthetic' AND ?2 IN \
                     (json_extract(data, '$.metadata.childID'), \
                      json_extract(data, '$.metadata.shellID')) \
                     ORDER BY seq DESC LIMIT 1"
                ),
                (self.id, work),
                |row| self.row(row),
            )
            .optional()?;
        Ok(found.map(|row| row.data))
    }

    /// The agent the session sent off at `sent` or later to do `asked`.
    pub(crate) fn agent(&self, asked: &str, sent: i64) -> rusqlite::Result<Option<Agent>> {
        self.connection
            .query_row(
                "SELECT id, time_idle IS NOT NULL FROM session_v2 \
                 WHERE parent_id = ?1 AND title = ?2 AND time_created >= ?3 \
                 ORDER BY time_created LIMIT 1",
                (self.id, asked, sent),
                |row| {
                    Ok(Agent {
                        id: row.get(0)?,
                        idle: row.get(1)?,
                    })
                },
            )
            .optional()
    }

    /// Hands `each` the answers of session `id` before `end`, newest first, until
    /// it answers false.
    pub(crate) fn answers(
        &self,
        id: &str,
        end: i64,
        mut each: impl FnMut(&Value) -> bool,
    ) -> rusqlite::Result<()> {
        let mut statement = self.connection.prepare(&format!(
            "SELECT {COLUMNS} FROM session_message \
             WHERE session_id = ?1 AND type = 'assistant' AND seq < ?2 ORDER BY seq DESC"
        ))?;
        let mut rows = statement.query((id, end))?;
        while let Some(row) = rows.next()? {
            if !each(&self.row(row)?.data) {
                break;
            }
        }
        Ok(())
    }

    /// Hands `each` every prompt and answer as written, oldest first, until it
    /// answers false.
    pub(crate) fn each_said(
        &self,
        mut each: impl FnMut(&str, &[u8]) -> bool,
    ) -> rusqlite::Result<()> {
        let mut statement = self.connection.prepare(&format!(
            "SELECT {COLUMNS} FROM session_message \
             WHERE session_id = ?1 AND type IN ('user', 'assistant') ORDER BY seq"
        ))?;
        let mut rows = statement.query([self.id])?;
        while let Some(row) = rows.next()? {
            let (data, parts) = self.stored(row)?;
            let whole = parts.raw(data);
            if !each(row.get_ref(0)?.as_str()?, whole.as_deref().unwrap_or(data)) {
                break;
            }
        }
        Ok(())
    }

    /// The message `id` is.
    pub(crate) fn message(&self, id: &str) -> rusqlite::Result<Option<Row>> {
        self.connection
            .query_row(
                &format!("SELECT {COLUMNS} FROM session_message WHERE id = ?2 AND session_id = ?1"),
                (self.id, id),
                |row| self.row(row),
            )
            .optional()
    }

    /// The message in `row`, its `COLUMNS`.
    fn row(&self, row: &SqlRow) -> rusqlite::Result<Row> {
        let (stored, parts) = self.stored(row)?;
        let mut data = serde_json::from_slice(stored).unwrap_or(Value::Null);
        parts.join(&mut data);
        Ok(Row {
            id: row.get(0)?,
            kind: row.get(1)?,
            seq: row.get(2)?,
            written: Written {
                message: row.get(3)?,
                parts: parts.updated,
            },
            hash: hash_of(stored, &parts),
            data,
        })
    }

    /// What `row` holds as written, and the parts kept apart from it.
    fn stored<'r>(&self, row: &'r SqlRow) -> rusqlite::Result<(&'r [u8], Parts)> {
        let parts = match self.part_rows && row.get_ref(1)?.as_bytes()? == b"assistant" {
            true => parts::of(&self.connection, row.get_ref(0)?.as_str()?)?,
            false => Parts::default(),
        };
        Ok((row.get_ref(4)?.as_bytes()?, parts))
    }
}

fn hash_of(data: &[u8], parts: &Parts) -> u64 {
    let mut hasher = DefaultHasher::new();
    data.hash(&mut hasher);
    parts.rows.hash(&mut hasher);
    hasher.finish()
}

#[cfg(test)]
#[path = "agent_opencode_store_fixture.rs"]
pub(crate) mod fixture;
