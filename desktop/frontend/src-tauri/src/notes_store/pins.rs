use super::{Store, NO_ROWS};
use rusqlite::params;

impl Store {
    pub(super) fn ensure_chat_pinned_column(&self) -> Result<(), String> {
        let conn = self.conn.lock().unwrap();
        let has_pinned: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM pragma_table_info('chats') WHERE name = 'pinned'",
                [],
                |r| r.get(0),
            )
            .map_err(|e| format!("notes: probe chats schema: {e}"))?;
        if has_pinned > 0 {
            return Ok(());
        }
        conn.execute_batch("ALTER TABLE chats ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;")
            .map_err(|e| format!("notes: add pinned column: {e}"))
    }

    /// A pinned chat lists above the others. Its `updated_ts` is left alone, so
    /// unpinning puts it back where its last note belongs.
    pub fn set_chat_pinned(&self, id: &str, pinned: bool) -> Result<(), String> {
        let conn = self.conn.lock().unwrap();
        let n = conn
            .execute(
                "UPDATE chats SET pinned = ? WHERE id = ?",
                params![pinned, id],
            )
            .map_err(|e| format!("notes: pin chat: {e}"))?;
        if n == 0 {
            return Err(NO_ROWS.into());
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn key() -> [u8; 32] {
        [7u8; 32]
    }

    fn titles(s: &Store) -> Vec<String> {
        s.list_chats()
            .unwrap()
            .into_iter()
            .map(|c| c.title)
            .collect()
    }

    #[test]
    fn a_pinned_chat_stays_above_newer_ones() {
        let dir = tempfile::tempdir().unwrap();
        let s = Store::open(dir.path(), &key()).unwrap();
        let old = s.create_chat("old").unwrap();
        std::thread::sleep(std::time::Duration::from_millis(2));
        let new = s.create_chat("new").unwrap();
        assert_eq!(titles(&s), ["new", "old"]);
        assert!(!s.list_chats().unwrap()[0].pinned);

        s.set_chat_pinned(&old.id, true).unwrap();
        assert_eq!(titles(&s), ["old", "new"]);
        assert!(s.list_chats().unwrap()[0].pinned);

        std::thread::sleep(std::time::Duration::from_millis(2));
        s.add_message(&new.id, "a later note", &[]).unwrap();
        assert_eq!(titles(&s), ["old", "new"]);
    }

    #[test]
    fn unpinning_returns_a_chat_to_its_recency_order() {
        let dir = tempfile::tempdir().unwrap();
        let s = Store::open(dir.path(), &key()).unwrap();
        let old = s.create_chat("old").unwrap();
        std::thread::sleep(std::time::Duration::from_millis(2));
        s.create_chat("new").unwrap();
        let before = s.list_chats().unwrap();

        s.set_chat_pinned(&old.id, true).unwrap();
        s.set_chat_pinned(&old.id, false).unwrap();

        let after = s.list_chats().unwrap();
        assert_eq!(titles(&s), ["new", "old"]);
        assert_eq!(after[1].updated_at, before[1].updated_at);
        assert_eq!(s.set_chat_pinned("nope", true).unwrap_err(), NO_ROWS);
    }

    #[test]
    fn a_database_from_before_pins_opens_with_every_chat_unpinned() {
        let dir = tempfile::tempdir().unwrap();
        {
            let s = Store::open(dir.path(), &key()).unwrap();
            s.create_chat("kept").unwrap();
            let conn = s.conn.lock().unwrap();
            conn.execute_batch("ALTER TABLE chats DROP COLUMN pinned;")
                .unwrap();
        }
        let s = Store::open(dir.path(), &key()).unwrap();
        let chats = s.list_chats().unwrap();
        assert_eq!(chats.len(), 1);
        assert!(!chats[0].pinned);
        s.set_chat_pinned(&chats[0].id, true).unwrap();
        assert!(s.list_chats().unwrap()[0].pinned);
    }
}
