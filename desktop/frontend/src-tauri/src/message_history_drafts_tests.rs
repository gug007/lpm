use super::*;
use crate::message_history::prepare;
use crate::message_history_undo::put_back;

fn history() -> Connection {
    let conn = Connection::open_in_memory().unwrap();
    prepare(&conn).unwrap();
    conn.execute_batch(
        r#"INSERT INTO message_folders (id, name, created_at) VALUES ('f1', 'Release', 1);
           INSERT INTO message_history
             (id, text, project_name, terminal_id, terminal_label, at, favorite, images, folder_id,
              is_draft, original_project)
           VALUES ('d', 'Write the notes', 'web', 'hk', 'Claude', 10, 1, '{}', 'f1', 1, 'web');"#,
    )
    .unwrap();
    conn
}

fn prompt(text: &str) -> AddInput {
    AddInput {
        text: text.into(),
        project_name: "api".into(),
        terminal_id: "hk2".into(),
        terminal_label: "Codex".into(),
        images: [("1".to_string(), "/tmp/a.png".to_string())].into(),
        original_project: "api".into(),
        draft_id: Some("d".into()),
    }
}

fn rows(conn: &Connection) -> i64 {
    conn.query_row("SELECT COUNT(*) FROM message_history", [], |r| r.get(0))
        .unwrap()
}

#[test]
fn sending_a_draft_makes_it_the_sent_message() {
    let conn = history();
    write_over(&conn, "d", &prompt("Write the notes for 2.4"), false).unwrap();
    let sent = read(&conn, "d").unwrap().unwrap();
    assert_eq!(rows(&conn), 1);
    assert_eq!(sent.row.text, "Write the notes for 2.4");
    assert_eq!(sent.row.terminal_label, "Codex");
    assert_eq!(sent.original_project, "api");
    assert_eq!(sent.row.images["1"], "/tmp/a.png");
    assert!(sent.row.at > 10);
    assert!(sent.row.favorite && !sent.row.is_draft);
    assert_eq!(sent.row.folder_id.as_deref(), Some("f1"));
}

#[test]
fn a_draft_sent_once_is_nobodys_draft_any_more() {
    let conn = history();
    write_over(&conn, "d", &prompt("First"), false).unwrap();
    assert!(write_over(&conn, "d", &prompt("Second"), false)
        .unwrap()
        .is_none());
    assert!(take_draft(&conn, "d").unwrap().is_none());
    assert_eq!(read(&conn, "d").unwrap().unwrap().row.text, "First");
}

#[test]
fn saving_a_draft_again_updates_it_and_undo_brings_the_old_words_back() {
    let conn = history();
    let before = write_over(&conn, "d", &prompt("Better notes"), true)
        .unwrap()
        .unwrap();
    let saved = read(&conn, "d").unwrap().unwrap();
    assert_eq!(rows(&conn), 1);
    assert!(saved.row.is_draft && saved.row.favorite);
    assert_eq!(saved.row.text, "Better notes");
    put_back(&conn, &before).unwrap();
    let back = read(&conn, "d").unwrap().unwrap();
    assert_eq!(back.row.text, "Write the notes");
    assert_eq!(back.row.at, 10);
    assert!(back.row.is_draft);
}
