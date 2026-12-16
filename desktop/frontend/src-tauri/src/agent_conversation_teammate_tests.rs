use super::*;
use crate::agent_conversation::{Body, ToolState};
use crate::agent_conversation_claude::ClaudeParser;
use serde_json::json;

const NOTE: &str = "\n\nThis came from another Claude session — not typed by your user, but very likely working on their behalf.";

fn delivery(messages: &[&str]) -> Value {
    let mut text = String::from("Another Claude session sent a message:\n");
    text.push_str(&messages.join("\n\n"));
    text.push_str(NOTE);
    Value::String(text)
}

fn only(content: Value) -> TeammateMessage {
    let mut messages = delivered(&content).expect("a teammate's");
    assert_eq!(messages.len(), 1);
    messages.remove(0)
}

#[test]
fn a_finished_session_reports_its_result_as_markdown() {
    let message = only(delivery(&[
        r#"<teammate-message teammate_id="ios-port" color="blue">
{"type":"idle_notification","from":"ios-port","timestamp":"2026-12-03T18:15:01.779Z","idleReason":"available","summary":"[to android-port] Icons mapped","result":"All 73 unit tests pass.\n\n- **Part 1**"}
</teammate-message>"#,
    ]));
    assert_eq!(
        message,
        TeammateMessage {
            from: "ios-port".into(),
            color: "blue".into(),
            summary: String::new(),
            state: TeammateState::Finished,
            text: "All 73 unit tests pass.\n\n- **Part 1**".into(),
        }
    );
}

#[test]
fn a_message_keeps_its_words_and_summary() {
    let message = only(delivery(&[
        r#"<teammate-message teammate_id="ui-building" color="green" summary="Screenshot tool can&apos;t capture &quot;maps&quot;">
The map is an iframe, so **it can't** be captured.
</teammate-message>"#,
    ]));
    assert_eq!(message.from, "ui-building");
    assert_eq!(message.color, "green");
    assert_eq!(message.summary, r#"Screenshot tool can't capture "maps""#);
    assert_eq!(message.state, TeammateState::Message);
    assert_eq!(
        message.text,
        "The map is an iframe, so **it can't** be captured."
    );
}

#[test]
fn a_session_that_stopped_says_why() {
    let message = only(delivery(&[
        r#"<teammate-message teammate_id="pane-a" color="purple">
{"type":"idle_notification","from":"pane-a","idleReason":"failed","failureReason":"API Error: Can't reach the API server (ENOTFOUND)"}
</teammate-message>"#,
    ]));
    assert_eq!(message.state, TeammateState::Failed);
    assert_eq!(
        message.text,
        "API Error: Can't reach the API server (ENOTFOUND)"
    );
}

#[test]
fn idle_with_nothing_to_say_has_no_text() {
    let message = only(delivery(&[
        r#"<teammate-message teammate_id="w" color="yellow">{"type":"idle_notification","from":"w"}</teammate-message>"#,
    ]));
    assert_eq!(message.state, TeammateState::Idle);
    assert_eq!(message.text, "");
}

#[test]
fn an_older_notice_without_a_reason_still_reports() {
    let message = only(delivery(&[
        r#"<teammate-message teammate_id="ios" color="blue">{"type":"idle_notification","from":"ios","result":"Waiting for the screenshot."}</teammate-message>"#,
    ]));
    assert_eq!(message.state, TeammateState::Finished);
    assert_eq!(message.text, "Waiting for the screenshot.");
}

#[test]
fn another_kind_of_notice_reads_as_a_message() {
    let named = only(delivery(&[
        r#"<teammate-message teammate_id="lead">{"type":"shutdown_request","from":"lead"}</teammate-message>"#,
    ]));
    assert_eq!(named.state, TeammateState::Message);
    assert_eq!(named.text, "Shutdown request");
    let said = only(delivery(&[
        r#"<teammate-message teammate_id="lead">{"type":"plan_approval","reason":"looks right"}</teammate-message>"#,
    ]));
    assert_eq!(said.text, "Looks right");
}

#[test]
fn one_delivery_can_carry_several() {
    let messages = delivered(&delivery(&[
        r#"<teammate-message teammate_id="a" color="green">first</teammate-message>"#,
        r#"<teammate-message teammate_id="b" color="red" summary="x > y">second</teammate-message>"#,
    ]))
    .unwrap();
    let said: Vec<_> = messages
        .iter()
        .map(|m| (m.from.as_str(), m.summary.as_str(), m.text.as_str()))
        .collect();
    assert_eq!(said, [("a", "", "first"), ("b", "x > y", "second")]);
}

#[test]
fn the_sender_comes_from_the_notice_when_the_tag_leaves_it_out() {
    let message = only(json!(
        r#"<teammate-message>{"type":"idle_notification","from":"solo","result":"done"}</teammate-message>"#
    ));
    assert_eq!(message.from, "solo");
}

#[test]
fn text_blocks_are_read_too() {
    let content = json!([{"type": "text", "text": "<teammate-message teammate_id=\"a\">hi</teammate-message>"}]);
    assert_eq!(only(content).text, "hi");
}

#[test]
fn a_person_quoting_the_tag_is_not_a_teammate() {
    for text in [
        "Why does <teammate-message> show up?",
        "Another Claude session sent a message:",
        "fix the bug",
    ] {
        assert_eq!(delivered(&json!(text)), None, "{text}");
    }
}

#[test]
fn an_attribute_is_found_by_its_whole_name() {
    let attributes = r#" bgcolor="red" color="blue" teammate_id = "x""#;
    assert_eq!(attribute(attributes, "color").as_deref(), Some("blue"));
    assert_eq!(attribute(attributes, "teammate_id").as_deref(), Some("x"));
    assert_eq!(attribute(attributes, "summary"), None);
}

fn record(kind: &str, content: Value) -> String {
    json!({"type": kind, "uuid": format!("{kind}-{}", content.to_string().len()), "message": {"content": content}}).to_string()
}

fn started(parser: &mut ClaudeParser, id: &str, name: &str) {
    let call = json!([{"type": "tool_use", "id": id, "name": "Agent", "input": {"description": format!("Run {name}"), "name": name}}]);
    parser.feed(&record("assistant", call));
    let result = json!({
        "type": "user", "uuid": format!("r-{id}"),
        "message": {"content": [{"type": "tool_result", "tool_use_id": id, "content": "Spawned successfully. (This tool result is internal metadata.)"}]},
        "toolUseResult": {"status": "teammate_spawned", "agentId": format!("a{name}-1"), "name": name},
    });
    parser.feed(&result.to_string());
}

fn agent_call<'a>(parser: &'a ClaudeParser, id: &str) -> &'a ToolCall {
    parser
        .items()
        .iter()
        .find_map(|item| match &item.body {
            Body::Tool(call) if item.id == id => Some(call),
            _ => None,
        })
        .expect("the call")
}

#[test]
fn a_teammate_is_out_until_it_reports_and_its_call_says_nothing_meant_for_claude() {
    let mut parser = ClaudeParser::default();
    parser.feed(&json!({"type": "user", "uuid": "p", "origin": {"kind": "human"}, "message": {"content": "start scout and counter"}}).to_string());
    started(&mut parser, "t1", "scout");
    started(&mut parser, "t2", "counter");
    for id in ["t1", "t2"] {
        let call = agent_call(&parser, id);
        assert_eq!(call.verb, "Started agent");
        assert_eq!(call.note, AWAY);
        assert_eq!(call.agent.as_ref().unwrap().report, "");
    }
    let finished = delivery(&[r#"<teammate-message teammate_id="scout" color="blue">
{"type":"idle_notification","from":"scout","idleReason":"available","result":"4 exported functions"}
</teammate-message>"#]);
    parser
        .feed(&json!({"type": "user", "uuid": "m1", "message": {"content": finished}}).to_string());
    let scout = agent_call(&parser, "t1");
    assert_eq!(scout.note, "");
    assert_eq!(scout.agent.as_ref().unwrap().report, "4 exported functions");
    assert_eq!(agent_call(&parser, "t2").note, AWAY);
    let failed = delivery(&[r#"<teammate-message teammate_id="counter" color="green">
{"type":"idle_notification","from":"counter","idleReason":"failed","failureReason":"API Error"}
</teammate-message>"#]);
    let during_a_turn = json!({
        "type": "attachment", "uuid": "m2",
        "attachment": {"type": "queued_command", "commandMode": "prompt", "prompt": failed},
    });
    parser.feed(&during_a_turn.to_string());
    let counter = agent_call(&parser, "t2");
    assert_eq!(counter.state, ToolState::Failed);
    assert_eq!(counter.note, "failed");
}
