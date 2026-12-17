use super::*;
use serde_json::json;

fn item(id: &str, mut item: Value) -> Value {
    item["id"] = json!(id);
    json!({
        "timestamp": "2026-11-23T10:00:00Z", "type": "event_msg",
        "payload": {"type": "item_completed", "turn_id": "turn", "item": item},
    })
}

fn asked(id: &str, text: &str) -> Value {
    item(
        id,
        json!({"type": "UserMessage", "content": [{"type": "text", "text": text}]}),
    )
}

fn said(id: &str, text: &str) -> Value {
    item(
        id,
        json!({"type": "AgentMessage", "phase": "final_answer", "content": [{"type": "Text", "text": text}]}),
    )
}

fn event(payload: Value) -> Value {
    json!({"type": "event_msg", "payload": payload})
}

fn parse(records: &[Value]) -> Vec<Item> {
    let mut parser = CodexParser::default();
    for record in records {
        parser.feed(&record.to_string());
    }
    parser.items().to_vec()
}

fn call(record: Value) -> ToolCall {
    match parse(&[record]).remove(0).body {
        Body::Tool(call) => call,
        other => panic!("not a call: {other:?}"),
    }
}

fn run(parsed: Value, command: &str, status: &str, exit: i64) -> ToolCall {
    call(item(
        "c",
        json!({
            "type": "CommandExecution", "command": ["/bin/zsh", "-lc", command], "cwd": "/p",
            "parsed_cmd": parsed, "status": status, "exit_code": exit,
        }),
    ))
}

#[test]
fn a_turn_reads_as_prompt_work_and_answer() {
    let items = parse(&[
        asked("1", "Fix it"),
        said("2", "Looking."),
        said("3", "Done."),
    ]);
    let shown: Vec<_> = items
        .iter()
        .map(|item| match &item.body {
            Body::Prompt { text, .. } => format!("> {text}"),
            Body::Text { text, .. } => text.clone(),
            other => format!("{other:?}"),
        })
        .collect();
    assert_eq!(shown, ["> Fix it", "Looking.", "Done."]);
    assert_eq!(items[0].id, "turn:1");
}

#[test]
fn a_command_is_told_by_what_codex_made_of_it() {
    let read = run(
        json!([{"type": "read", "path": "src/main.rs", "name": "main.rs"}]),
        "cat src/main.rs",
        "completed",
        0,
    );
    assert_eq!((read.what, read.subject.as_str()), (What::Read, "main.rs"));
    assert_eq!(read.path, "/p/src/main.rs");
    let search = run(
        json!([{"type": "search", "query": "todo", "path": null}]),
        "rg todo",
        "completed",
        0,
    );
    assert_eq!(
        (search.what, search.verb.as_str(), search.subject.as_str()),
        (What::Search, "Searched", "todo")
    );
    let ran = run(
        json!([{"type": "unknown", "cmd": "npm test"}]),
        "cd /p && npm test",
        "failed",
        1,
    );
    assert_eq!(
        (ran.verb.as_str(), ran.subject.as_str(), ran.note.as_str()),
        ("Ran", "npm test", "exit 1")
    );
    assert_eq!(ran.state, ToolState::Failed);
}

#[test]
fn a_call_still_running_reads_as_it_goes() {
    let unknown = json!([{"type": "unknown", "cmd": "npm test"}]);
    let running = run(unknown.clone(), "npm test", "in_progress", 0);
    assert_eq!(
        (running.verb.as_str(), running.state),
        ("Running", ToolState::Running)
    );
    assert_eq!(run(unknown, "npm test", "completed", 0).verb, "Ran");
    let read = json!([{"type": "read", "path": "a.rs", "name": "a.rs"}]);
    assert_eq!(run(read, "cat a.rs", "inProgress", 0).verb, "Reading");
}

#[test]
fn each_changed_file_is_its_own_entry() {
    let items = parse(&[item(
        "f",
        json!({
            "type": "FileChange", "status": "completed",
            "changes": {
                "/p/a.ts": {"type": "update", "unified_diff": "--- a\n+++ b\n@@ -1 +1,2 @@\n-x\n+y\n+z\n"},
                "/p/b.ts": {"type": "add", "content": "1\n2\n3\n"},
                "/p/c.ts": {"type": "delete", "content": "1\n"},
            },
        }),
    )]);
    let calls: Vec<_> = items
        .iter()
        .map(|item| match &item.body {
            Body::Tool(call) => (
                item.id.as_str(),
                call.verb.as_str(),
                call.subject.as_str(),
                call.added,
                call.removed,
            ),
            other => panic!("{other:?}"),
        })
        .collect();
    assert_eq!(
        calls,
        [
            ("turn:f#0", "Edited", "a.ts", Some(2), Some(1)),
            ("turn:f#1", "Created", "b.ts", Some(3), None),
            ("turn:f#2", "Deleted", "c.ts", None, None),
        ]
    );
}

#[test]
fn other_items_read_as_lines() {
    let tool = call(item(
        "m",
        json!({"type": "McpToolCall", "server": "linear", "tool": "get_issue", "status": "completed"}),
    ));
    assert_eq!(
        (
            tool.verb.as_str(),
            tool.subject.as_str(),
            tool.note.as_str()
        ),
        ("Used", "get_issue", "linear")
    );
    let failed = call(item(
        "m2",
        json!({"type": "McpToolCall", "server": "linear", "tool": "get_issue", "status": "failed",
               "error": {"message": "tool call failed\nissue LIN-9 not found"}}),
    ));
    assert_eq!(
        (failed.state, failed.note.as_str()),
        (ToolState::Failed, "issue LIN-9 not found")
    );
    let search = call(item(
        "w",
        json!({"type": "Extension", "kind": "web.search", "query": "tauri 2", "action": {"type": "search"}}),
    ));
    assert_eq!(
        (search.verb.as_str(), search.subject.as_str()),
        ("Searched the web", "tauri 2")
    );
    let page = call(item(
        "w",
        json!({"type": "Extension", "kind": "web.search", "query": "", "action": {"type": "open_page", "url": "https://a.b"}}),
    ));
    assert_eq!(
        (page.verb.as_str(), page.subject.as_str()),
        ("Fetched", "https://a.b")
    );
}

#[test]
fn going_back_takes_whole_turns_away() {
    let items = parse(&[
        asked("1", "one"),
        said("2", "first"),
        asked("3", "two"),
        said("4", "second"),
        event(json!({"type": "thread_rolled_back", "num_turns": 1})),
    ]);
    assert_eq!(items.len(), 2);
}

#[test]
fn an_interrupted_turn_says_so() {
    let items = parse(&[
        asked("1", "one"),
        event(json!({"type": "turn_aborted", "turn_id": "turn"})),
    ]);
    assert_eq!(
        items[1].body,
        Body::Notice {
            text: "Interrupted".into(),
            notice: NoticeKind::Interrupted,
            turn: None,
            resumed: false,
        }
    );
    assert_eq!(items[1].id, "turn:aborted");
}

fn message(role: &str, kind: &str, text: &str) -> Value {
    json!({
        "timestamp": "2026-01-01T00:00:00Z", "type": "response_item",
        "payload": {"type": "message", "role": role, "content": [{"type": kind, "text": text}]},
    })
}

#[test]
fn an_older_rollout_is_read_from_its_messages() {
    let old = [
        message("user", "input_text", "# AGENTS.md instructions for /p"),
        message("user", "input_text", "<environment_context>"),
        message("user", "input_text", "Fix it"),
        message("developer", "input_text", "rules"),
        message("assistant", "output_text", "Done."),
    ];
    assert_eq!(parse(&old).len(), 2);
    let both = [old.as_slice(), &[asked("1", "Fix it")]].concat();
    assert_eq!(parse(&both).len(), 1);
}

#[test]
fn an_older_rollouts_ids_do_not_depend_on_where_the_reading_started() {
    let records = [
        message("user", "input_text", "one"),
        message("assistant", "output_text", "two"),
        message("user", "input_text", "three"),
    ];
    let ids = |records: &[Value]| -> Vec<String> {
        parse(records).into_iter().map(|item| item.id).collect()
    };
    let mut later = records[2].clone();
    later["timestamp"] = json!("2026-11-24T00:00:01Z");
    let whole = ids(&[records[0].clone(), records[1].clone(), later.clone()]);
    assert_eq!(ids(&[later])[0], whole[2]);
    assert_ne!(whole[0], whole[1]);
}

#[test]
fn an_entry_is_at_the_time_its_item_started() {
    let mut ran = item(
        "c",
        json!({"type": "CommandExecution", "command": ["ls"], "status": "completed", "exit_code": 0}),
    );
    ran["payload"]["started_at_ms"] = json!(1_796_043_861_343_i64);
    let mut aborted = event(json!({"type": "turn_aborted", "turn_id": "turn"}));
    aborted["timestamp"] = json!("2026-11-30T13:05:00Z");
    let items = parse(&[
        ran,
        asked("1", "one"),
        aborted,
        event(json!({"type": "turn_aborted"})),
    ]);
    let times: Vec<_> = items.iter().map(|item| item.at).collect();
    assert_eq!(
        times,
        [
            Some(1_796_043_861_343),
            Some(1_795_428_000_000),
            Some(1_796_043_900_000),
            None
        ]
    );
}

#[test]
fn a_command_says_how_its_tests_went() {
    let tested = |status: &str, exit: i64, output: &str| {
        let unknown = json!([{"type": "unknown", "cmd": "npm test"}]);
        call(item(
            "c",
            json!({
                "type": "CommandExecution", "command": ["/bin/zsh", "-lc", "npm test"],
                "parsed_cmd": unknown, "status": status, "exit_code": exit,
                "aggregated_output": output,
            }),
        ))
        .note
    };
    assert_eq!(tested("completed", 0, "  23 passing (40ms)\n"), "23 passed");
    let failed = "test result: FAILED. 21 passed; 2 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.01s\n";
    assert_eq!(tested("failed", 101, failed), "2 failed, 21 passed");
    assert_eq!(tested("failed", 1, "boom\n"), "exit 1 · boom");
    assert_eq!(tested("failed", 1, ""), "exit 1");
    assert_eq!(tested("completed", 0, "built\n"), "");
}

#[test]
fn reasoning_reads_how_long_it_took_and_its_summary() {
    let reasoned = |id: &str, took: i64, summary: Value| {
        let mut record = item(
            id,
            json!({"type": "Reasoning", "summary_text": summary, "raw_content": []}),
        );
        record["payload"]["started_at_ms"] = json!(1_000);
        record["payload"]["completed_at_ms"] = json!(1_000 + took);
        record
    };
    let items = parse(&[
        asked("1", "Fix it"),
        reasoned(
            "2",
            7_900,
            json!(["**Planning the fix**", "Start with the queue."]),
        ),
        said("3", "Looking."),
        reasoned("4", 1_200, json!([])),
        said("5", "Done."),
    ]);
    assert_eq!(items.len(), 4);
    let Body::Tool(thought) = &items[1].body else {
        panic!("not a thought")
    };
    assert_eq!(thought.what, What::Think);
    assert_eq!(thought.verb, "Thought for 8s");
    assert_eq!(
        thought.thinking,
        "**Planning the fix**\n\nStart with the queue."
    );
}

#[test]
fn a_pasted_picture_leaves_no_mark_in_the_words() {
    let items = parse(&[item(
        "1",
        json!({"type": "UserMessage", "content": [
            {"type": "local_image", "path": "/tmp/shot.png"},
            {"type": "text", "text": "[Image #1] make it taller"},
        ]}),
    )]);
    match &items[0].body {
        Body::Prompt { text, images, .. } => {
            assert_eq!((text.as_str(), *images), ("make it taller", 1));
        }
        other => panic!("not a prompt: {other:?}"),
    }
    let written = parse(&[asked("1", "what is [Image #1]?")]);
    assert!(matches!(&written[0].body, Body::Prompt { text, .. } if text == "what is [Image #1]?"));
}
