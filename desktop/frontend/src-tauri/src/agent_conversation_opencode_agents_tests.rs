use super::*;
use crate::agent_conversation::{Polled, Reader, ToolCall};
use crate::agent_opencode_store::fixture::{answer, completed, prompt, tool, Db, SESSION};
use serde_json::json;

fn call(reader: &Reader) -> &ToolCall {
    match &reader.items()[1].body {
        Body::Tool(call) => call,
        body => panic!("not a call: {body:?}"),
    }
}

fn run(reader: &Reader) -> (&str, Option<u64>, bool) {
    let run = call(reader).agent.as_ref().unwrap();
    (run.now.as_str(), run.tokens, run.ended)
}

/// A conversation that has sent an agent off, which is still working.
fn sent_off() -> Db {
    let mut db = Db::new();
    let asked = json!({ "agent": "explore", "description": "Find the cart", "prompt": "Find it" });
    let sent = json!({ "status": "running", "input": asked, "metadata": {} });
    db.put(SESSION, "msg_1", "user", 1, &prompt("Go"));
    db.put(
        SESSION,
        "msg_2",
        "assistant",
        2,
        &answer(json!([tool("subagent", sent)])),
    );
    db.run(
        "INSERT INTO session_v2 (id, directory, title, parent_id, time_created) VALUES
           ('ses_old', '/repo', 'Find the cart', 'ses_1', 100),
           ('ses_9', '/repo', 'Find the cart', 'ses_1', 2600),
           ('ses_other', '/repo', 'Find the cart', 'ses_2', 2600);",
    );
    db
}

#[test]
fn an_agent_at_work_says_what_it_is_at() {
    let mut db = sent_off();
    let mut reader = Reader::open(db.transcript(), 50).unwrap();
    assert_eq!(run(&reader), ("", None, false));
    let mut working = answer(json!([
        { "type": "text", "text": "Looking." },
        tool("read", json!({ "status": "running", "input": { "path": "src/cart.ts" } })),
    ]));
    working["tokens"] = json!(null);
    db.put("ses_9", "msg_10", "assistant", 1, &working);
    assert_eq!(reader.poll(), Polled::Grown);
    assert_eq!(run(&reader), ("Reading cart.ts", None, false));
    let read = completed(json!({ "path": "src/cart.ts" }), "1: let a", json!({}));
    db.put(
        "ses_9",
        "msg_10",
        "assistant",
        1,
        &answer(json!([tool("read", read)])),
    );
    assert_eq!(reader.poll(), Polled::Grown);
    assert_eq!(run(&reader), ("Read cart.ts", Some(1_025), false));
    db.put("ses_2", "msg_20", "user", 1, &prompt("Elsewhere"));
    assert_eq!(reader.poll(), Polled::Same);
    db.run("UPDATE session_v2 SET time_idle = 9000 WHERE id = 'ses_9'");
    assert_eq!(reader.poll(), Polled::Grown);
    assert!(run(&reader).2);
}

#[test]
fn an_agents_own_conversation_is_found_at_work_and_back() {
    let mut db = sent_off();
    let path = db.transcript().path;
    assert_eq!(find(&path, "msg_2:0"), Some(path.with_file_name("ses_9")));
    assert_eq!(find(&path, "msg_1:0"), None);
    let asked = json!({ "agent": "explore", "description": "Something else" });
    let back = completed(
        asked,
        "",
        json!({ "sessionID": "ses_7", "status": "completed" }),
    );
    db.put(
        SESSION,
        "msg_2",
        "assistant",
        2,
        &answer(json!([tool("subagent", back)])),
    );
    assert_eq!(find(&path, "msg_2:0"), Some(path.with_file_name("ses_7")));
}
