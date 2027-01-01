//! Finding notes by their words and by the names of their files.
use super::Store;
use rusqlite::{params_from_iter, Connection};
use serde::Serialize;

#[derive(Serialize, Debug)]
pub struct SearchHit {
    #[serde(rename = "id")]
    pub message_id: String,
    #[serde(rename = "chatId")]
    pub chat_id: String,
    #[serde(rename = "chatTitle")]
    pub chat_title: String,
    #[serde(rename = "ts")]
    pub timestamp: i64,
    pub snippet: String,
    /// Its files whose name has one of the words.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub files: Vec<FoundFile>,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct FoundFile {
    pub name: String,
    pub size: i64,
}

impl Store {
    /// Notes with every word of `query`, each in the text or a file's name,
    /// newest first.
    pub fn search(&self, query: &str, limit: i64) -> Result<Vec<SearchHit>, String> {
        let limit = if limit <= 0 || limit > 200 { 50 } else { limit };
        let words: Vec<String> = query.split_whitespace().map(like).collect();
        if words.is_empty() {
            return Ok(Vec::new());
        }
        let conn = self.conn.lock().unwrap();
        find(&conn, query, &words, limit).map_err(|e| format!("notes: search: {e}"))
    }
}

fn find(
    conn: &Connection,
    query: &str,
    words: &[String],
    limit: i64,
) -> rusqlite::Result<Vec<SearchHit>> {
    let lower = crate::agent_sessions_fold::lower_fn(conn);
    let named = format!(r"{lower}(a.name) LIKE ? ESCAPE '\'");
    let has_word = format!(
        r"({lower}(m.text) LIKE ? ESCAPE '\' OR EXISTS
          (SELECT 1 FROM attachments a WHERE a.message_id = m.id AND {named}))"
    );
    let sql = format!(
        "SELECT m.id, m.chat_id, c.title, m.ts, m.text \
         FROM messages m JOIN chats c ON c.id = m.chat_id \
         WHERE {} ORDER BY m.ts DESC LIMIT {limit}",
        vec![has_word.as_str(); words.len()].join(" AND ")
    );
    let mut stmt = conn.prepare(&sql)?;
    let twice = words.iter().flat_map(|w| [w, w]);
    let mut hits: Vec<SearchHit> = stmt
        .query_map(params_from_iter(twice), |r| {
            let text: String = r.get(4)?;
            Ok(SearchHit {
                message_id: r.get(0)?,
                chat_id: r.get(1)?,
                chat_title: r.get(2)?,
                timestamp: r.get(3)?,
                snippet: build_snippet(&text, query),
                files: Vec::new(),
            })
        })?
        .collect::<rusqlite::Result<_>>()?;
    let any = vec![named.as_str(); words.len()].join(" OR ");
    let mut files = conn.prepare(&format!(
        "SELECT a.name, a.size FROM attachments a WHERE a.message_id = ? AND ({any}) ORDER BY a.rowid"
    ))?;
    for hit in &mut hits {
        let args = std::iter::once(&hit.message_id).chain(words);
        hit.files = files
            .query_map(params_from_iter(args), |r| {
                Ok(FoundFile {
                    name: r.get(0)?,
                    size: r.get(1)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
    }
    Ok(hits)
}

pub(super) fn like(word: &str) -> String {
    format!("%{}%", escape_like(&word.to_lowercase()))
}

/// Backslash escapes itself because the SQL uses ESCAPE '\'.
pub(super) fn escape_like(s: &str) -> String {
    s.replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_")
}

/// The words around the first of `query` that the note says; its start when only
/// its files have them.
fn build_snippet(text: &str, query: &str) -> String {
    let text = &crate::notes_plain::plain(text);
    const BEFORE: usize = 80;
    const AFTER: usize = 160;
    let lower_text = text.to_lowercase();
    let found = query
        .split_whitespace()
        .find_map(|word| Some((lower_text.find(&word.to_lowercase())?, word)));
    let Some((idx, term)) = found else {
        return head_snippet(text, BEFORE + AFTER);
    };
    // idx is a byte offset in the lowercased text; lowercasing can shift offsets
    // (rare Unicode case-folding). Clamp + align to char boundaries of the
    // original text; if anything still looks off, fall back to the head.
    let mut start = idx.saturating_sub(BEFORE).min(text.len());
    let mut end = (idx + term.len() + AFTER).min(text.len());
    start = align_start(text, start);
    end = align_end(text, end);
    if start > end || !text.is_char_boundary(start) || !text.is_char_boundary(end) {
        return head_snippet(text, BEFORE + AFTER);
    }
    let mut out = String::new();
    if start > 0 {
        out.push('…');
    }
    out.push_str(&text[start..end]);
    if end < text.len() {
        out.push('…');
    }
    out
}

fn head_snippet(text: &str, n: usize) -> String {
    if text.len() <= n {
        return text.to_string();
    }
    let mut end = align_end(text, n);
    while end < text.len() && !text.is_char_boundary(end) {
        end += 1;
    }
    format!("{}…", &text[..end])
}

/// Walks left off UTF-8 continuation bytes so text[i..] starts on a rune.
fn align_start(text: &str, mut i: usize) -> usize {
    let b = text.as_bytes();
    while i > 0 && i < b.len() && (b[i] & 0xC0) == 0x80 {
        i -= 1;
    }
    i
}

/// Walks right off UTF-8 continuation bytes so text[..i] ends on a rune.
fn align_end(text: &str, mut i: usize) -> usize {
    let b = text.as_bytes();
    while i < b.len() && (b[i] & 0xC0) == 0x80 {
        i += 1;
    }
    i
}

#[cfg(test)]
mod tests {
    use super::super::Attachment;
    use super::*;

    fn named(name: &str) -> Attachment {
        Attachment {
            hash: name.into(),
            name: name.into(),
            size: 412,
            mime_type: String::new(),
        }
    }

    #[test]
    fn finds_a_note_by_the_name_of_its_file() {
        let dir = tempfile::tempdir().unwrap();
        let s = Store::open(dir.path(), &[7u8; 32]).unwrap();
        let c = s.create_chat("Staging access").unwrap();
        let with = s
            .add_message(
                &c.id,
                "VPN is only for the admin panel",
                &[named("staging.env"), named("plan.pdf")],
            )
            .unwrap();
        let alone = s
            .add_message(&c.id, "", &[named("Staging-DB.png")])
            .unwrap();
        s.add_message(&c.id, "nothing here", &[named("other.txt")])
            .unwrap();

        let found = |q: &str| -> Vec<(String, Vec<String>)> {
            s.search(q, 50)
                .unwrap()
                .into_iter()
                .map(|h| (h.message_id, h.files.into_iter().map(|f| f.name).collect()))
                .collect()
        };
        let (with, alone) = (with.id, alone.id);
        assert_eq!(
            found("STAGING"),
            [
                (alone, vec!["Staging-DB.png".to_string()]),
                (with.clone(), vec!["staging.env".to_string()]),
            ]
        );
        // One word in its text, the other in the name of its file.
        assert_eq!(
            found("vpn staging"),
            [(with.clone(), vec!["staging.env".to_string()])]
        );
        assert_eq!(found("admin"), [(with, vec![])]);
        assert!(found("admin other").is_empty());
        assert!(found("100%").is_empty());
    }
}
