use crate::agent_conversation::{Body, Item};
use crate::agent_conversation_codex::CodexParser;
use serde_json::{json, Value};

fn event(second: u32, payload: Value) -> Value {
    json!({
        "timestamp": format!("2026-11-23T10:00:{second:02}.000Z"),
        "type": "event_msg", "payload": payload,
    })
}

fn at(second: u32) -> i64 {
    1_795_428_000_000 + i64::from(second) * 1000
}

fn started(second: u32, turn: &str) -> Value {
    event(second, json!({"type": "task_started", "turn_id": turn}))
}

fn complete(second: u32, turn: &str) -> Value {
    event(second, json!({"type": "task_complete", "turn_id": turn}))
}

fn aborted(second: u32, turn: &str) -> Value {
    event(second, json!({"type": "turn_aborted", "turn_id": turn}))
}

fn item(written: u32, began: u32, turn: &str, item: Value) -> Value {
    event(
        written,
        json!({"type": "item_completed", "turn_id": turn, "started_at_ms": at(began), "item": item}),
    )
}

fn asked(second: u32, turn: &str, text: &str) -> Value {
    let content = json!([{"type": "text", "text": text}]);
    let message = json!({"type": "UserMessage", "id": "u", "content": content});
    item(second, second, turn, message)
}

fn said(second: u32, turn: &str, text: &str) -> Value {
    let content = json!([{"type": "Text", "text": text}]);
    let message = json!({"type": "AgentMessage", "id": "a", "content": content});
    item(second, second, turn, message)
}

fn ran(written: u32, began: u32, turn: &str, source: &str) -> Value {
    let command = json!({
        "type": "CommandExecution", "id": "c", "source": source,
        "command": ["/bin/zsh", "-lc", "npm test"], "status": "completed", "exit_code": 0,
        "parsed_cmd": [{"type": "unknown", "cmd": "npm test"}],
    });
    item(written, began, turn, command)
}

fn compacted(second: u32, turn: &str) -> Value {
    item(
        second,
        second,
        turn,
        json!({"type": "ContextCompaction", "id": "k"}),
    )
}

fn line(item: &Item) -> String {
    match &item.body {
        Body::Prompt { text, .. } => format!("> {text}"),
        Body::Text { text, .. } => text.clone(),
        Body::Tool(call) => format!("{} {}", call.verb, call.subject),
        Body::Notice { text, .. } => format!("[{text}]"),
        other => format!("{other:?}"),
    }
}

fn shown(records: &[Value]) -> Vec<String> {
    let mut parser = CodexParser::default();
    for record in records {
        parser.feed(&record.to_string());
    }
    parser.items().iter().map(line).collect()
}

#[test]
fn a_command_that_outlives_its_turn_stays_in_it() {
    let stopped = [
        started(0, "t1"),
        asked(1, "t1", "test it"),
        aborted(4, "t1"),
        started(6, "t2"),
        asked(7, "t2", "list them"),
        said(8, "t2", "Three."),
        complete(9, "t2"),
        ran(16, 2, "t1", "unified_exec_startup"),
    ];
    assert_eq!(
        shown(&stopped),
        [
            "> test it",
            "Ran npm test",
            "[Interrupted]",
            "> list them",
            "Three."
        ]
    );
    let left_running = [
        started(0, "t1"),
        asked(1, "t1", "start it"),
        said(3, "t1", "It's running."),
        complete(4, "t1"),
        ran(16, 2, "t1", "unified_exec_startup"),
    ];
    assert_eq!(
        shown(&left_running),
        ["> start it", "Ran npm test", "It's running."]
    );
}

#[test]
fn commands_of_the_turn_going_on_keep_the_order_they_ended_in() {
    let records = [
        started(0, "t1"),
        asked(1, "t1", "test it"),
        said(5, "t1", "Looking."),
        ran(6, 2, "t1", "unified_exec_startup"),
    ];
    assert_eq!(shown(&records), ["> test it", "Looking.", "Ran npm test"]);
}

#[test]
fn a_turn_goes_on_with_its_own_prompt_after_a_late_command() {
    let mut parser = CodexParser::default();
    for record in [
        started(0, "t1"),
        asked(1, "t1", "test it"),
        aborted(4, "t1"),
        started(6, "t2"),
        asked(7, "t2", "list them"),
        ran(8, 2, "t1", "unified_exec_startup"),
        event(
            9,
            json!({"type": "token_count", "info": {"last_token_usage": {"output_tokens": 9}}}),
        ),
    ] {
        parser.feed(&record.to_string());
    }
    let counted: Vec<bool> = parser
        .items()
        .iter()
        .filter_map(|item| match &item.body {
            Body::Prompt { turn, .. } => Some(turn.is_some()),
            _ => None,
        })
        .collect();
    assert_eq!(counted, [false, true]);
}

#[test]
fn a_command_typed_with_a_bang_is_a_prompt() {
    let records = [
        started(0, "t1"),
        asked(1, "t1", "say hi"),
        said(2, "t1", "Hi."),
        complete(3, "t1"),
        started(5, "t2"),
        ran(6, 5, "t2", "user_shell"),
        complete(6, "t2"),
    ];
    assert_eq!(
        shown(&records),
        ["> say hi", "Hi.", "> ! npm test", "Ran npm test"]
    );
}

#[test]
fn a_compact_is_the_prompt_it_was() {
    let records = [
        started(0, "t1"),
        asked(1, "t1", "say hi"),
        said(2, "t1", "Hi."),
        complete(3, "t1"),
        started(40, "t2"),
        compacted(41, "t2"),
        complete(42, "t2"),
    ];
    assert_eq!(
        shown(&records),
        ["> say hi", "Hi.", "> /compact", "[Conversation compacted]"]
    );
}

#[test]
fn codex_making_room_by_itself_is_no_prompt() {
    let records = [
        started(0, "t1"),
        compacted(1, "t1"),
        asked(2, "t1", "go on"),
        said(3, "t1", "Done."),
        complete(4, "t1"),
    ];
    assert_eq!(
        shown(&records),
        ["[Conversation compacted]", "> go on", "Done."]
    );
}

#[test]
fn a_turn_that_fails_says_why() {
    let failed = event(
        2,
        json!({
            "type": "task_complete", "turn_id": "t1",
            "error": {"message": "You've hit your usage limit.", "codex_error_info": "usage_limit_exceeded"},
        }),
    );
    let records = [started(0, "t1"), asked(1, "t1", "add it"), failed];
    assert_eq!(
        shown(&records),
        ["> add it", "[You've hit your usage limit.]"]
    );
}
