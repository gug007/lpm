//! A chat made without a name takes the first words of its first note.
use rusqlite::{params, Connection};

/// What a chat is called until it is named, on every device.
pub const NEW_CHAT_TITLE: &str = "New chat";

const LONGEST: usize = 32;

/// Names `chat_id` after the note just put in it, when that is its first and
/// nobody has named it.
pub(super) fn name_after_first_note(
    conn: &Connection,
    chat_id: &str,
    text: &str,
    file: Option<&str>,
) -> rusqlite::Result<()> {
    let Some(title) = first_words(text).or_else(|| file.map(cut)) else {
        return Ok(());
    };
    conn.execute(
        "UPDATE chats SET title = ?1 WHERE id = ?2 AND title = ?3 \
         AND (SELECT COUNT(*) FROM messages WHERE chat_id = ?2) = 1",
        params![title, chat_id, NEW_CHAT_TITLE],
    )
    .map(|_| ())
}

fn first_words(text: &str) -> Option<String> {
    let plain = crate::notes_plain::plain(text);
    let line = plain.lines().map(str::trim).find(|line| !line.is_empty())?;
    Some(cut(&line.split_whitespace().collect::<Vec<_>>().join(" ")))
}

/// Whole words while they fit; a first word longer than that is cut itself.
fn cut(line: &str) -> String {
    if line.chars().count() <= LONGEST {
        return line.to_string();
    }
    let head: String = line.chars().take(LONGEST).collect();
    let words = match line.chars().nth(LONGEST) {
        Some(next) if !next.is_alphanumeric() => head.as_str(),
        _ => head
            .rsplit_once(' ')
            .map_or(head.as_str(), |(words, _)| words),
    };
    format!(
        "{}…",
        words.trim_end_matches([' ', ',', ';', ':', '.', '-'])
    )
}

#[cfg(test)]
mod tests {
    use super::super::{Attachment, Store};
    use super::*;

    #[test]
    fn a_new_chat_is_called_by_its_first_note_only() {
        let dir = tempfile::tempdir().unwrap();
        let s = Store::open(dir.path(), &[7u8; 32]).unwrap();
        let title = |id: &str| {
            let chats = s.list_chats().unwrap();
            chats.into_iter().find(|c| c.id == id).unwrap().title
        };
        let c = s.create_chat(NEW_CHAT_TITLE).unwrap();
        s.add_message(
            &c.id,
            "\n**Ask legal** about the data export terms\nBefore Friday",
            &[],
        )
        .unwrap();
        assert_eq!(title(&c.id), "Ask legal about the data export…");
        s.add_message(&c.id, "Something else", &[]).unwrap();
        assert_eq!(title(&c.id), "Ask legal about the data export…");

        // Named back to it on purpose, or before this was there.
        s.rename_chat(&c.id, NEW_CHAT_TITLE).unwrap();
        s.add_message(&c.id, "Third", &[]).unwrap();
        assert_eq!(title(&c.id), NEW_CHAT_TITLE);

        let named = s.create_chat("Billing").unwrap();
        s.add_message(&named.id, "Prices", &[]).unwrap();
        assert_eq!(title(&named.id), "Billing");

        let file = Attachment {
            hash: "h".into(),
            name: "staging.env".into(),
            size: 1,
            mime_type: String::new(),
        };
        let alone = s.create_chat(NEW_CHAT_TITLE).unwrap();
        s.add_message(&alone.id, "", &[file]).unwrap();
        assert_eq!(title(&alone.id), "staging.env");
    }

    #[test]
    fn a_long_name_is_cut_between_words() {
        assert_eq!(cut("Short one"), "Short one");
        assert_eq!(
            cut("Reset the staging database first, then deploy"),
            "Reset the staging database first…"
        );
        assert_eq!(cut(&"x".repeat(40)), format!("{}…", "x".repeat(32)));
        assert_eq!(cut(&"ü".repeat(40)), format!("{}…", "ü".repeat(32)));
    }
}
