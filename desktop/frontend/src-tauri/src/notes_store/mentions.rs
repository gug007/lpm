//! Notes to put in a prompt: the newest, or those with the words typed, each
//! with its whole text.
use super::search::like;
use super::Store;
use rusqlite::params_from_iter;
use serde::Serialize;

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MentionNote {
    pub id: String,
    pub chat_title: String,
    #[serde(rename = "ts")]
    pub timestamp: i64,
    pub text: String,
}

impl Store {
    /// Newest first. A note of files alone has nothing to put in.
    pub fn mentions(&self, query: &str, limit: i64) -> Result<Vec<MentionNote>, String> {
        let words: Vec<String> = query.split_whitespace().map(like).collect();
        let conn = self.conn.lock().unwrap();
        let lower = crate::agent_sessions_fold::lower_fn(&conn);
        let has_word = format!(r" AND {lower}(m.text) LIKE ? ESCAPE '\'").repeat(words.len());
        let sql = format!(
            "SELECT m.id, c.title, m.ts, m.text FROM messages m JOIN chats c ON c.id = m.chat_id \
             WHERE trim(m.text) <> ''{has_word} ORDER BY m.ts DESC LIMIT {limit}"
        );
        let read = || {
            conn.prepare(&sql)?
                .query_map(params_from_iter(&words), |r| {
                    Ok(MentionNote {
                        id: r.get(0)?,
                        chat_title: r.get(1)?,
                        timestamp: r.get(2)?,
                        text: r.get(3)?,
                    })
                })?
                .collect::<rusqlite::Result<_>>()
        };
        read().map_err(|e| format!("notes: mentions: {e}"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_notes_by_their_words_with_their_whole_text() {
        let dir = tempfile::tempdir().unwrap();
        let s = Store::open(dir.path(), &[7u8; 32]).unwrap();
        let general = s.create_chat("General").unwrap();
        let other = s.create_chat("Errors").unwrap();
        let note = "Before the billing release:\n1. run `npm run migrate`\n2. check 100% of plans";
        s.add_message(&general.id, note, &[]).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(2));
        s.add_message(&other.id, "ECONNRESET in the worker", &[])
            .unwrap();
        s.add_message(&other.id, " ", &[]).ok();

        let said = |query: &str, limit| -> Vec<(String, String)> {
            s.mentions(query, limit)
                .unwrap()
                .into_iter()
                .map(|n| (n.chat_title, n.text))
                .collect()
        };
        let billing = ("General".to_string(), note.to_string());
        let error = ("Errors".to_string(), "ECONNRESET in the worker".to_string());
        assert_eq!(said("", 20), [error.clone(), billing.clone()]);
        assert_eq!(said("", 1), [error]);
        assert_eq!(said("Bill", 20), [billing.clone()]);
        assert_eq!(said("100%", 20), [billing]);
        assert!(said("migrate_", 20).is_empty());
    }
}
