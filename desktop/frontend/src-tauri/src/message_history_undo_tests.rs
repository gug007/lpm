use super::*;
use crate::message_history::{prepare, query_with, QueryInput};

fn history() -> Connection {
    let conn = Connection::open_in_memory().unwrap();
    prepare(&conn).unwrap();
    conn.execute_batch(
        r#"INSERT INTO message_folders (id, name, created_at) VALUES ('f1', 'Release', 1);
           INSERT INTO message_history
             (seq, id, text, project_name, terminal_id, terminal_label, at, favorite, images,
              folder_id, is_draft, original_project)
           VALUES
             (1, 'old', 'Rename Plan.price', 'web', 'hk', 'Codex', 10, 0, '{}', NULL, 0, 'web'),
             (2, 'kept', 'Run [Image #1]', 'web-ab12cd', 'hk', 'Claude', 20, 1,
              '{"1":"/tmp/shot.png"}', 'f1', 0, 'web'),
             (3, 'twin', 'Sent the same moment', 'web', 'hk', 'Claude', 20, 0, '{}', NULL, 0, 'web'),
             (4, 'draft', 'Write the release notes', 'web', 'hk', 'Claude', 30, 0, '{}', NULL, 1, 'web');"#,
    )
    .unwrap();
    conn
}

fn ids(conn: &Connection) -> Vec<String> {
    let input = QueryInput {
        scope: "project".into(),
        project_name: "web".into(),
        original_project: "web".into(),
        limit: 50,
        ..Default::default()
    };
    let rows = query_with(conn, &input).unwrap();
    rows.into_iter().map(|row| row.id).collect()
}

#[test]
fn undo_puts_a_message_back_as_it_was_in_its_place() {
    let conn = history();
    let before = serde_json::to_value(read(&conn, "kept").unwrap()).unwrap();
    let kept = take(&conn, "kept").unwrap().unwrap();
    assert_eq!(ids(&conn), ["draft", "twin", "old"]);
    put_back(&conn, &kept).unwrap();
    put_back(&conn, &kept).unwrap();
    assert_eq!(ids(&conn), ["draft", "twin", "kept", "old"]);
    let after = serde_json::to_value(read(&conn, "kept").unwrap()).unwrap();
    assert_eq!(after, before);
    assert_eq!(after["folderId"], "f1");
    assert_eq!(after["images"]["1"], "/tmp/shot.png");
    assert_eq!(after["originalProject"], "web");
}

#[test]
fn a_message_goes_through_the_window_and_back_unchanged() {
    let conn = history();
    let kept = take(&conn, "kept").unwrap();
    let wire = serde_json::to_value(kept).unwrap();
    assert_eq!(wire["id"], "kept");
    assert_eq!(wire["favorite"], true);
    put_back(&conn, &serde_json::from_value(wire.clone()).unwrap()).unwrap();
    assert_eq!(
        serde_json::to_value(read(&conn, "kept").unwrap()).unwrap(),
        wire
    );
}

#[test]
fn undo_leaves_out_a_folder_deleted_since() {
    let conn = history();
    let kept = take(&conn, "kept").unwrap().unwrap();
    conn.execute_batch("DELETE FROM message_folders;").unwrap();
    put_back(&conn, &kept).unwrap();
    let back = read(&conn, "kept").unwrap().unwrap();
    assert_eq!(back.row.folder_id, None);
    assert!(back.row.favorite);
}

#[test]
fn undo_never_goes_over_a_draft_sent_since() {
    let conn = history();
    let draft = read(&conn, "draft").unwrap().unwrap();
    conn.execute_batch(
        "UPDATE message_history SET text = 'Sent', is_draft = 0 WHERE id = 'draft';",
    )
    .unwrap();
    put_back(&conn, &draft).unwrap();
    assert_eq!(read(&conn, "draft").unwrap().unwrap().row.text, "Sent");
}

#[test]
fn taking_out_a_message_already_gone_says_nothing_was_there() {
    let conn = history();
    assert!(take(&conn, "missing").unwrap().is_none());
}

#[test]
fn a_paired_computers_message_keeps_the_id_it_has_here() {
    let conn = history();
    let answer = serde_json::to_value(take(&conn, "kept").unwrap()).unwrap();
    let kept = taken_there("peer-0a1b2c3d-kept", answer).unwrap();
    assert_eq!(kept.row.id, "peer-0a1b2c3d-kept");
    assert_eq!(kept.row.folder_id.as_deref(), Some("f1"));
    assert!(taken_there("peer-0a1b2c3d-kept", Value::Null).is_none());
}
