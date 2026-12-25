//! What is written in a chat and not sent yet, its text and its files, kept in
//! the same encrypted database as the notes.
use super::{Attachment, Store};
use rusqlite::params;
use serde::Serialize;

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Draft {
    pub chat_id: String,
    pub text: String,
    pub files: Vec<DraftFile>,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct DraftFile {
    pub id: String,
    #[serde(flatten)]
    pub file: Attachment,
}

impl Store {
    pub(super) fn ensure_draft_tables(&self) -> Result<(), String> {
        self.conn
            .lock()
            .unwrap()
            .execute_batch(
                r#"
                CREATE TABLE IF NOT EXISTS drafts (
                    chat_id TEXT PRIMARY KEY,
                    text TEXT NOT NULL,
                    FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE
                );
                CREATE TABLE IF NOT EXISTS draft_files (
                    seq INTEGER PRIMARY KEY AUTOINCREMENT,
                    id TEXT UNIQUE NOT NULL,
                    chat_id TEXT NOT NULL,
                    hash TEXT NOT NULL,
                    name TEXT NOT NULL,
                    size INTEGER NOT NULL,
                    mime_type TEXT NOT NULL,
                    FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE
                );
                CREATE INDEX IF NOT EXISTS idx_draft_files_hash ON draft_files(hash);
                "#,
            )
            .map_err(|e| format!("notes: create drafts: {e}"))
    }

    pub fn list_drafts(&self) -> Result<Vec<Draft>, String> {
        let failed = |e: rusqlite::Error| format!("notes: list drafts: {e}");
        let conn = self.conn.lock().unwrap();
        let mut out: Vec<Draft> = conn
            .prepare("SELECT chat_id, text FROM drafts")
            .and_then(|mut stmt| {
                stmt.query_map([], |r| {
                    Ok(Draft {
                        chat_id: r.get(0)?,
                        text: r.get(1)?,
                        files: Vec::new(),
                    })
                })?
                .collect()
            })
            .map_err(failed)?;
        let files: Vec<(String, DraftFile)> = conn
            .prepare(
                "SELECT chat_id, id, hash, name, size, mime_type FROM draft_files ORDER BY seq",
            )
            .and_then(|mut stmt| {
                stmt.query_map([], |r| {
                    Ok((
                        r.get(0)?,
                        DraftFile {
                            id: r.get(1)?,
                            file: Attachment {
                                hash: r.get(2)?,
                                name: r.get(3)?,
                                size: r.get(4)?,
                                mime_type: r.get(5)?,
                            },
                        },
                    ))
                })?
                .collect()
            })
            .map_err(failed)?;
        for (chat_id, file) in files {
            match out.iter_mut().find(|d| d.chat_id == chat_id) {
                Some(draft) => draft.files.push(file),
                None => out.push(Draft {
                    chat_id,
                    text: String::new(),
                    files: vec![file],
                }),
            }
        }
        Ok(out)
    }

    /// Keeps the chat's unsent text; a blank one leaves nothing behind.
    pub fn save_draft_text(&self, chat_id: &str, text: &str) -> Result<(), String> {
        let conn = self.conn.lock().unwrap();
        if text.trim().is_empty() {
            conn.execute("DELETE FROM drafts WHERE chat_id = ?", params![chat_id])
        } else {
            conn.execute(
                "INSERT INTO drafts (chat_id, text) VALUES (?, ?) \
                 ON CONFLICT(chat_id) DO UPDATE SET text = excluded.text",
                params![chat_id, text],
            )
        }
        .map(|_| ())
        .map_err(|e| format!("notes: save draft: {e}"))
    }

    pub fn add_draft_file(&self, chat_id: &str, id: &str, file: &Attachment) -> Result<(), String> {
        self.conn
            .lock()
            .unwrap()
            .execute(
                "INSERT INTO draft_files (id, chat_id, hash, name, size, mime_type) \
                 VALUES (?, ?, ?, ?, ?, ?)",
                params![id, chat_id, file.hash, file.name, file.size, file.mime_type],
            )
            .map(|_| ())
            .map_err(|e| format!("notes: save draft file: {e}"))
    }

    /// Takes files off a draft, sent or not wanted any more, and returns the
    /// blobs nothing refers to now. One that is already gone is no error.
    pub fn remove_draft_files(&self, ids: &[String]) -> Result<Vec<String>, String> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        let mut hashes = Vec::new();
        for id in ids {
            let mut stmt = tx
                .prepare_cached("DELETE FROM draft_files WHERE id = ? RETURNING hash")
                .map_err(|e| format!("notes: remove draft file: {e}"))?;
            let gone = stmt
                .query_map(params![id], |r| r.get::<_, String>(0))
                .and_then(|rows| rows.collect::<Result<Vec<_>, _>>())
                .map_err(|e| format!("notes: remove draft file: {e}"))?;
            hashes.extend(gone);
        }
        let orphans = super::orphans_among(&tx, &hashes)?;
        tx.commit().map_err(|e| e.to_string())?;
        Ok(orphans)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store(dir: &std::path::Path) -> Store {
        Store::open(dir, &[7u8; 32]).unwrap()
    }

    fn file(hash: &str, name: &str) -> Attachment {
        Attachment {
            hash: hash.repeat(64),
            name: name.into(),
            size: 3,
            mime_type: "text/plain".into(),
        }
    }

    #[test]
    fn a_draft_is_there_after_a_restart_and_gone_once_cleared() {
        let dir = tempfile::tempdir().unwrap();
        let chat = {
            let s = store(dir.path());
            let chat = s.create_chat("Ops").unwrap().id;
            s.save_draft_text(&chat, "half a").unwrap();
            s.save_draft_text(&chat, "half a thought").unwrap();
            s.add_draft_file(&chat, "f1", &file("a", "one.txt"))
                .unwrap();
            s.add_draft_file(&chat, "f2", &file("b", "two.txt"))
                .unwrap();
            chat
        };
        let s = store(dir.path());
        let drafts = s.list_drafts().unwrap();
        assert_eq!(drafts.len(), 1);
        assert_eq!(drafts[0].chat_id, chat);
        assert_eq!(drafts[0].text, "half a thought");
        let names: Vec<_> = drafts[0]
            .files
            .iter()
            .map(|f| f.file.name.as_str())
            .collect();
        assert_eq!(names, ["one.txt", "two.txt"]);

        s.save_draft_text(&chat, " \n").unwrap();
        assert_eq!(s.list_drafts().unwrap()[0].text, "");
        s.remove_draft_files(&["f1".into(), "f2".into(), "gone".into()])
            .unwrap();
        assert!(s.list_drafts().unwrap().is_empty());
    }

    #[test]
    fn deleting_a_chat_drops_its_draft_only() {
        let dir = tempfile::tempdir().unwrap();
        let s = store(dir.path());
        let gone = s.create_chat("gone").unwrap().id;
        let kept = s.create_chat("kept").unwrap().id;
        for chat in [&gone, &kept] {
            s.save_draft_text(chat, "text").unwrap();
            s.add_draft_file(chat, &format!("f-{chat}"), &file("a", "one.txt"))
                .unwrap();
        }
        s.delete_chat(&gone).unwrap();
        let left = s.list_drafts().unwrap();
        assert_eq!(left.len(), 1);
        assert_eq!(left[0].chat_id, kept);
        assert!(s.save_draft_text(&gone, "too late").is_err());
        assert!(s
            .add_draft_file(&gone, "late", &file("c", "late.txt"))
            .is_err());
    }

    #[test]
    fn deleting_a_chat_gives_up_the_files_only_its_draft_held() {
        let dir = tempfile::tempdir().unwrap();
        let s = store(dir.path());
        let gone = s.create_chat("gone").unwrap().id;
        let kept = s.create_chat("kept").unwrap().id;
        let (own, shared) = (file("a", "own.txt"), file("b", "shared.txt"));
        s.add_draft_file(&gone, "f1", &own).unwrap();
        s.add_draft_file(&gone, "f2", &shared).unwrap();
        s.add_message(&kept, "", std::slice::from_ref(&shared))
            .unwrap();
        assert_eq!(s.delete_chat(&gone).unwrap(), [own.hash]);
    }

    #[test]
    fn a_file_is_kept_while_a_note_or_a_draft_still_holds_it() {
        let dir = tempfile::tempdir().unwrap();
        let s = store(dir.path());
        let chat = s.create_chat("Ops").unwrap().id;
        let shot = file("a", "shot.png");
        s.add_draft_file(&chat, "f1", &shot).unwrap();
        assert!(s.all_attachment_hashes().unwrap().contains(&shot.hash));

        let note = s
            .add_message(&chat, "", std::slice::from_ref(&shot))
            .unwrap();
        assert!(s.remove_draft_files(&["f1".into()]).unwrap().is_empty());

        s.add_draft_file(&chat, "f2", &shot).unwrap();
        assert!(s.delete_message(&note.id).unwrap().is_empty());
        assert_eq!(s.remove_draft_files(&["f2".into()]).unwrap(), [shot.hash]);
    }
}
