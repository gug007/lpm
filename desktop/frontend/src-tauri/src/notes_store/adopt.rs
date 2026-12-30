//! Takes over the notes a copy wrote before copies shared their original's.
use super::{load_attachments, Message, Store, DEFAULT_CHAT_TITLE};
use rusqlite::{params, Transaction};

/// How many notes' files are read at once.
const AT_ONCE: usize = 500;

impl Store {
    /// Puts every chat of `from` that holds something into this store, named
    /// after `copy`. A chat already here from a move that was cut short is left
    /// as it is.
    pub fn adopt(&self, from: &Store, copy: &str) -> Result<(), String> {
        let chats = from.list_chats()?;
        let mut drafts = from.list_drafts()?;
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        for chat in chats {
            let notes = from.notes_of(&chat.id)?;
            let draft = drafts
                .iter()
                .position(|d| d.chat_id == chat.id)
                .map(|at| drafts.swap_remove(at));
            if notes.is_empty() && draft.is_none() {
                continue;
            }
            let title = match chat.title.as_str() {
                DEFAULT_CHAT_TITLE => copy.to_string(),
                title => format!("{copy}: {title}"),
            };
            let added = tx
                .execute(
                    "INSERT OR IGNORE INTO chats (id, title, created_ts, updated_ts, pinned) \
                     VALUES (?, ?, ?, ?, ?)",
                    params![
                        chat.id,
                        title,
                        chat.created_at,
                        chat.updated_at,
                        chat.pinned
                    ],
                )
                .map_err(failed)?;
            if added == 0 {
                continue;
            }
            for note in &notes {
                add_note(&tx, note).map_err(failed)?;
            }
            if let Some(draft) = draft {
                if !draft.text.is_empty() {
                    tx.execute(
                        "INSERT INTO drafts (chat_id, text) VALUES (?, ?)",
                        params![chat.id, draft.text],
                    )
                    .map_err(failed)?;
                }
                for kept in draft.files {
                    let f = kept.file;
                    tx.execute(
                        "INSERT OR IGNORE INTO draft_files (id, chat_id, hash, name, size, mime_type) \
                         VALUES (?, ?, ?, ?, ?, ?)",
                        params![kept.id, chat.id, f.hash, f.name, f.size, f.mime_type],
                    )
                    .map_err(failed)?;
                }
            }
        }
        tx.commit().map_err(failed)
    }

    fn notes_of(&self, chat_id: &str) -> Result<Vec<Message>, String> {
        let conn = self.conn.lock().unwrap();
        let mut notes = conn
            .prepare("SELECT id, ts, text, edited_ts FROM messages WHERE chat_id = ? ORDER BY seq")
            .map_err(failed)?
            .query_map(params![chat_id], |r| {
                Ok(Message {
                    id: r.get(0)?,
                    chat_id: chat_id.to_string(),
                    timestamp: r.get(1)?,
                    text: r.get(2)?,
                    edited_at: r.get(3)?,
                    attachments: None,
                })
            })
            .map_err(failed)?
            .collect::<rusqlite::Result<Vec<_>>>()
            .map_err(failed)?;
        for part in notes.chunks_mut(AT_ONCE) {
            load_attachments(&conn, part)?;
        }
        Ok(notes)
    }
}

fn add_note(tx: &Transaction, note: &Message) -> rusqlite::Result<()> {
    tx.execute(
        "INSERT INTO messages (id, chat_id, ts, text, edited_ts) VALUES (?, ?, ?, ?, ?)",
        params![
            note.id,
            note.chat_id,
            note.timestamp,
            note.text,
            note.edited_at
        ],
    )?;
    for f in note.attachments.iter().flatten() {
        tx.execute(
            "INSERT INTO attachments (message_id, hash, name, size, mime_type) VALUES (?, ?, ?, ?, ?)",
            params![note.id, f.hash, f.name, f.size, f.mime_type],
        )?;
    }
    Ok(())
}

fn failed(e: rusqlite::Error) -> String {
    format!("notes: take over a copy's notes: {e}")
}
