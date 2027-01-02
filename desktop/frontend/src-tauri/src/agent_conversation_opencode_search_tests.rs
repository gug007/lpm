use super::*;
use crate::agent_conversation_search::search;
use crate::agent_opencode_store::fixture::{answer, prompt, tool, Db, SESSION};
use serde_json::json;

#[test]
fn prompts_and_replies_are_searched_and_what_tools_print_is_not() {
    let mut db = Db::new();
    let ran = json!({ "status": "completed", "content": [{ "type": "text", "text": "coupon" }] });
    let content = json!([tool("shell", ran), { "type": "text", "text": "The coupon \"HALF\" applies twice." }]);
    db.put(
        SESSION,
        "msg_1",
        "user",
        1,
        &prompt("Why is the COUPON applied twice?"),
    );
    db.put(SESSION, "msg_2", "assistant", 2, &answer(content));
    db.put("ses_2", "msg_3", "user", 1, &prompt("Something else"));
    let transcripts = transcripts(Some(db.dir.path()), "/repo", 50);
    assert_eq!(transcripts.len(), 2);

    let found = search(&transcripts, "coupon", None, &|| false);
    let said: Vec<(&str, &str)> = found
        .hits
        .iter()
        .map(|hit| (hit.said_by, hit.found.as_str()))
        .collect();
    assert_eq!(said, [("prompt", "COUPON"), ("reply", "coupon")]);
    let entries: Vec<&str> = found.hits.iter().map(|hit| hit.item.as_str()).collect();
    assert_eq!(entries, ["msg_1", "msg_2:1"]);
    assert_eq!(found.hits[0].session.provider, "opencode");
    assert_eq!(found.hits[0].session.title.as_deref(), Some("Fix the cart"));
    assert_eq!(found.searched, 2);
    assert_eq!(
        search(&transcripts, "\"half\"", None, &|| false).hits.len(),
        1
    );
    assert!(search(&transcripts, "coupon", Some(SESSION), &|| false)
        .hits
        .is_empty());
}

#[test]
fn replies_kept_in_rows_of_their_own_are_searched() {
    let mut db = Db::in_parts();
    let ran = json!({ "status": "completed", "content": [{ "type": "text", "text": "coupon" }] });
    db.put(SESSION, "msg_1", "user", 1, &prompt("Go"));
    db.put(SESSION, "msg_2", "assistant", 2, &answer(json!([])));
    db.put_part(SESSION, "msg_2", 0, &tool("shell", ran));
    let text = json!({ "type": "text", "text": "The coupon \"HALF\" applies twice." });
    db.put_part(SESSION, "msg_2", 1, &text);
    let last = json!([{ "type": "text", "text": "No voucher." }]);
    db.put(SESSION, "msg_3", "assistant", 3, &answer(last));
    db.put_part(
        SESSION,
        "msg_3",
        0,
        &json!({ "type": "text", "text": "So:" }),
    );
    let transcripts = transcripts(Some(db.dir.path()), "/repo", 50);
    let entries = |words: &str| -> Vec<String> {
        let found = search(&transcripts, words, None, &|| false);
        found.hits.into_iter().map(|hit| hit.item).collect()
    };
    assert_eq!(entries("coupon \"half\""), ["msg_2:1"]);
    assert_eq!(entries("voucher"), ["msg_3:1"]);
}

#[test]
fn opencode_1_has_nothing_to_search() {
    let db = Db::new();
    db.run("DROP TABLE session_message");
    assert!(transcripts(Some(db.dir.path()), "/repo", 50).is_empty());
    assert!(transcripts(None, "/repo", 50).is_empty());
}
