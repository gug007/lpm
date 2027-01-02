use super::*;
use crate::agent_conversation::{Body, Reader};
use crate::agent_last_answer_opencode::opencode_answers;
use crate::agent_opencode_store::fixture::{answer, completed, prompt, tool, Db, SESSION};
use serde_json::json;

fn ids(items: &[Item]) -> Vec<&str> {
    items.iter().map(|item| item.id.as_str()).collect()
}

fn says(text: &str) -> serde_json::Value {
    answer(json!([{ "type": "text", "text": text }]))
}

/// A prompt and its answer for each of `turns`, two places apart.
fn talk(turns: i64) -> Db {
    let mut db = Db::new();
    for n in 0..turns {
        db.put(SESSION, &format!("u{n}"), "user", n * 10, &prompt("Go"));
        db.put(
            SESSION,
            &format!("a{n}"),
            "assistant",
            n * 10 + 5,
            &says("Done."),
        );
    }
    db
}

fn open(db: &Db, want: usize) -> Rows {
    Rows::open(&db.transcript().path, want).unwrap()
}

#[test]
fn an_answer_is_followed_as_it_grows() {
    let mut db = talk(1);
    let mut rows = open(&db, 10);
    assert_eq!(ids(rows.items()), ["u0", "a0:0"]);
    assert_eq!(rows.poll(), Polled::Same);
    db.put(SESSION, "u1", "user", 10, &prompt("More"));
    db.put(SESSION, "a1", "assistant", 15, &answer(json!([])));
    assert_eq!(rows.poll(), Polled::Grown);
    assert_eq!(ids(rows.items()), ["u0", "a0:0", "u1"]);
    db.put(SESSION, "a1", "assistant", 15, &says("Looking."));
    assert_eq!(rows.poll(), Polled::Grown);
    assert_eq!(ids(rows.items()), ["u0", "a0:0", "u1", "a1:0"]);
    assert_eq!(rows.poll(), Polled::Same);
    let whole = Rows::open_whole(&db.transcript().path).unwrap();
    assert_eq!(rows.items(), whole.items());
}

#[test]
fn another_sessions_messages_change_nothing() {
    let mut db = talk(2);
    let mut rows = open(&db, 10);
    db.put("ses_2", "x1", "user", 1, &prompt("Elsewhere"));
    assert_eq!(rows.poll(), Polled::Same);
    assert_eq!(rows.items().len(), 4);
}

#[test]
fn an_older_message_can_change_after_newer_ones() {
    let mut db = talk(3);
    let mut rows = open(&db, 10);
    db.put(SESSION, "a0", "assistant", 5, &says("Done, at last."));
    assert_eq!(rows.poll(), Polled::Grown);
    assert_eq!(
        ids(rows.items()),
        ["u0", "a0:0", "u1", "a1:0", "u2", "a2:0"]
    );
    assert!(matches!(&rows.items()[1].body, Body::Text { text, .. } if text == "Done, at last."));
    assert_eq!(
        rows.items(),
        Rows::open_whole(&db.transcript().path).unwrap().items()
    );
}

#[test]
fn an_undone_turn_is_left_out_and_reads_anew() {
    let mut db = talk(3);
    let mut rows = open(&db, 10);
    db.run("UPDATE session_v2 SET revert = '{\"messageID\":\"u2\"}' WHERE id = 'ses_1'");
    assert_eq!(rows.poll(), Polled::Gone);
    let mut rows = open(&db, 10);
    assert_eq!(ids(rows.items()), ["u0", "a0:0", "u1", "a1:0"]);
    assert_eq!(rows.poll(), Polled::Same);
    db.run(
        "UPDATE session_v2 SET revert = NULL WHERE id = 'ses_1';
         DELETE FROM session_message WHERE id IN ('u2', 'a2');",
    );
    db.put(SESSION, "u3", "user", 40, &prompt("Instead"));
    assert_eq!(rows.poll(), Polled::Gone);
    assert_eq!(
        ids(open(&db, 10).items()),
        ["u0", "a0:0", "u1", "a1:0", "u3"]
    );
}

#[test]
fn messages_taken_away_are_noticed() {
    let mut db = talk(2);
    let mut rows = open(&db, 10);
    db.run("DELETE FROM session_message WHERE id = 'a1'");
    assert_eq!(rows.poll(), Polled::Gone);
    let mut rows = open(&db, 10);
    db.run("DELETE FROM session_message WHERE id = 'u1'");
    db.put(SESSION, "u2", "user", 30, &prompt("Instead"));
    assert_eq!(rows.poll(), Polled::Gone);
}

#[test]
fn a_long_conversation_opens_on_its_newest_part() {
    let db = talk(200);
    let rows = open(&db, 20);
    assert!(rows.partial());
    assert_eq!(rows.items().len(), FIRST_ROWS);
    assert_eq!(rows.items().last().unwrap().id, "a199:0");
    let more = open(&db, 100);
    assert!(more.items().len() >= 100);
    let whole = Reader::open_whole(db.transcript()).unwrap();
    assert!(!whole.partial());
    assert_eq!(whole.items().len(), 400);
    let start = whole.items().len() - more.items().len();
    assert_eq!(&whole.items()[start..], more.items());
}

#[test]
fn a_session_is_there_only_in_a_database_kept_as_opencode_2_does() {
    let db = talk(1);
    let at =
        |id: &str| Session::at(&crate::agent_opencode_store::path_of(db.dir.path(), id)).unwrap();
    assert!(at(SESSION).exists());
    assert!(!at("ses_none").exists());
    let other = tempfile::TempDir::new().unwrap();
    let path = crate::agent_opencode_store::path_of(other.path(), SESSION);
    assert!(!Session::at(&path).unwrap().exists());
    db.run("DROP TABLE session_message");
    assert!(!at(SESSION).exists());
}

#[test]
fn the_newest_answer_is_the_last_one_with_words() {
    let mut db = talk(2);
    db.put(SESSION, "a1", "assistant", 15, &says("The last words."));
    db.put(SESSION, "a2", "assistant", 16, &answer(json!([])));
    let answers = opencode_answers(&db.transcript().path, 1).unwrap();
    assert_eq!(answers.len(), 1);
    assert_eq!(answers[0].text, "The last words.");
    assert_eq!(opencode_answers(&db.transcript().path, 9).unwrap().len(), 2);
    let none = opencode_answers(
        &crate::agent_opencode_store::path_of(db.dir.path(), "ses_none"),
        1,
    );
    assert!(none.unwrap().is_empty());
}

fn text(text: &str) -> serde_json::Value {
    json!({ "type": "text", "text": text })
}

fn said(rows: &Rows) -> Vec<&str> {
    let texts = rows.items().iter().filter_map(|item| match &item.body {
        Body::Text { text, .. } => Some(text.as_str()),
        _ => None,
    });
    texts.collect()
}

#[test]
fn an_answer_kept_in_rows_of_its_own_is_followed_as_it_grows() {
    let mut db = Db::in_parts();
    db.put(SESSION, "u0", "user", 0, &prompt("Go"));
    db.put(SESSION, "a0", "assistant", 5, &answer(json!([])));
    let mut rows = open(&db, 10);
    assert_eq!(ids(rows.items()), ["u0"]);

    db.put_part(SESSION, "a0", 0, &text("Look"));
    assert_eq!(rows.poll(), Polled::Grown);
    assert_eq!(said(&rows), ["Look"]);
    db.put_part(SESSION, "a0", 0, &text("Looking."));
    assert_eq!(rows.poll(), Polled::Grown);
    assert_eq!(said(&rows), ["Looking."]);
    assert_eq!(rows.poll(), Polled::Same);

    let ran = completed(json!({ "command": "ls" }), "a.js", json!({}));
    db.put_part(SESSION, "a0", 1, &tool("shell", ran));
    db.put_part(SESSION, "a0", 2, &text("Done."));
    assert_eq!(rows.poll(), Polled::Grown);
    assert_eq!(ids(rows.items()), ["u0", "a0:0", "a0:1", "a0:2"]);
    assert_eq!(said(&rows), ["Looking.", "Done."]);
    assert_eq!(rows.items(), open(&db, 10).items());

    let answers = opencode_answers(&db.transcript().path, 1).unwrap();
    assert_eq!(answers[0].text, "Looking.\n\nDone.");
}

#[test]
fn a_part_that_happened_before_the_newest_one_read_is_noticed() {
    let mut db = Db::in_parts();
    db.put(SESSION, "a0", "assistant", 5, &answer(json!([])));
    db.put_part(SESSION, "a0", 0, &text("One."));
    db.put_part(SESSION, "a0", 1, &text("Two."));
    let mut rows = open(&db, 10);
    db.run(
        "UPDATE session_part SET data = '{\"type\":\"text\",\"text\":\"One, late.\"}',
           time_updated = time_updated - 1 WHERE ordinal = 0",
    );
    assert_eq!(rows.poll(), Polled::Grown);
    assert_eq!(said(&rows), ["One, late.", "Two."]);
}

#[test]
fn what_a_message_still_holds_comes_after_its_own_rows() {
    let mut db = Db::in_parts();
    db.put(
        SESSION,
        "a0",
        "assistant",
        5,
        &says("All of it, as before."),
    );
    db.put(SESSION, "a1", "assistant", 15, &says("Last."));
    db.put_part(SESSION, "a1", 0, &text("First."));
    let rows = open(&db, 10);
    assert_eq!(ids(rows.items()), ["a0:0", "a1:0", "a1:1"]);
    assert_eq!(said(&rows), ["All of it, as before.", "First.", "Last."]);
}
