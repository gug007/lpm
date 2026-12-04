use super::*;
use crate::agent_conversation::{Body, Item};
use crate::agent_conversation_claude::ClaudeParser;
use crate::agent_conversation_codex::CodexParser;
use serde_json::json;

const URL: &str = "https://claude.ai/artifact/N7KUPNcPs33FA5jDbbwD5M";
const SLUG: &str = "aaf1c223-ba8a-4812-a238-62848810b87c";
const TITLE: &str = "20 improvements for agent replies";

fn calls(items: &[Item]) -> Vec<ToolCall> {
    items
        .iter()
        .filter_map(|item| match &item.body {
            Body::Tool(call) => Some(call.clone()),
            _ => None,
        })
        .collect()
}

fn claude(records: &[Value]) -> Vec<ToolCall> {
    let mut parser = ClaudeParser::default();
    for record in records {
        parser.feed(&record.to_string());
    }
    calls(parser.items())
}

fn called(id: &str, name: &str, input: Value) -> Value {
    json!({
        "type": "assistant", "uuid": format!("a-{id}"),
        "message": {"id": id, "model": "claude", "content": [
            {"type": "tool_use", "id": id, "name": name, "input": input},
        ]},
    })
}

fn published(id: &str, tool: &str, input: Value) -> Value {
    called(id, &format!("mcp__claude-artifacts__{tool}"), input)
}

fn answered(id: &str, answer: Value) -> Value {
    json!({
        "type": "user", "uuid": format!("r-{id}"),
        "message": {"content": [{"type": "tool_result", "tool_use_id": id, "content": [
            {"type": "text", "text": answer.to_string()},
            {"type": "text", "text": "Once this session's watch on this artifact connects…"},
        ]}]},
    })
}

fn refused(id: &str) -> Value {
    json!({
        "type": "user", "uuid": format!("r-{id}"),
        "message": {"content": [{"type": "tool_result", "tool_use_id": id, "is_error": true,
            "content": "Conflict: 1796394170-9ce0 is no longer live"}]},
    })
}

fn line(call: &ToolCall) -> (&str, &str, &str) {
    (&call.verb, &call.subject, &call.link)
}

#[test]
fn each_publish_names_the_artifact_and_links_to_it() {
    let calls = claude(&[
        published(
            "c",
            "create_from_type",
            json!({"slug": "type-slug", "title": TITLE}),
        ),
        answered(
            "c",
            json!({"slug": SLUG, "title": TITLE, "url": URL, "version": "1"}),
        ),
        published(
            "p",
            "publish_files",
            json!({"slug": SLUG, "base_version": "1", "mode": "patch"}),
        ),
        answered("p", json!({"slug": SLUG, "url": URL, "version": "2"})),
    ]);
    assert_eq!(line(&calls[0]), ("Created artifact", TITLE, URL));
    assert_eq!(line(&calls[1]), ("Updated artifact", TITLE, URL));
    assert!(!calls[1].code);
}

#[test]
fn a_publish_still_running_says_what_it_is_changing() {
    let calls = claude(&[
        published(
            "c",
            "create_from_type",
            json!({"slug": "type-slug", "title": TITLE}),
        ),
        answered("c", json!({"slug": SLUG, "title": TITLE, "url": URL})),
        published(
            "e",
            "edit_version",
            json!({"slug": SLUG, "base_version": "1", "edits": []}),
        ),
    ]);
    assert_eq!(line(&calls[1]), ("Updating artifact", TITLE, ""));
    assert_eq!(calls[1].state, ToolState::Running);
    assert_eq!(calls[1].done, Some("Updated artifact"));
}

#[test]
fn a_publish_without_a_slug_makes_one() {
    let calls = claude(&[
        published(
            "v",
            "publish_version",
            json!({"title": "Q3 plan", "content": "<!DOCTYPE html>"}),
        ),
        answered("v", json!({"slug": SLUG, "url": URL})),
        published(
            "w",
            "publish_version",
            json!({"slug": SLUG, "base_version": "1", "content": "…"}),
        ),
        answered("w", json!({"slug": SLUG, "url": URL})),
    ]);
    assert_eq!(line(&calls[0]), ("Created artifact", "Q3 plan", URL));
    assert_eq!(line(&calls[1]), ("Updated artifact", "Q3 plan", URL));
}

#[test]
fn an_artifact_made_before_what_was_read_still_links() {
    let calls = claude(&[
        published(
            "p",
            "publish_files",
            json!({"slug": SLUG, "base_version": "1"}),
        ),
        answered("p", json!({"slug": SLUG, "url": URL})),
    ]);
    assert_eq!(line(&calls[0]), ("Updated artifact", "", URL));
}

#[test]
fn a_refused_publish_tried_and_has_no_link() {
    let calls = claude(&[
        published(
            "p",
            "publish_files",
            json!({"slug": SLUG, "base_version": "1"}),
        ),
        refused("p"),
    ]);
    assert_eq!(line(&calls[0]), ("Tried to update artifact", "", ""));
    assert_eq!(calls[0].state, ToolState::Failed);
    assert_eq!(calls[0].note, "Conflict: 1796394170-9ce0 is no longer live");
}

#[test]
fn only_a_web_address_is_a_link() {
    let calls = claude(&[
        published("p", "publish_files", json!({"slug": SLUG})),
        answered("p", json!({"slug": SLUG, "url": "javascript:alert(1)"})),
        published("q", "publish_files", json!({"slug": SLUG})),
        answered(
            "q",
            json!({"slug": SLUG, "url": "http://claude.ai/artifact/x"}),
        ),
    ]);
    assert_eq!(calls[0].link, "");
    assert_eq!(calls[1].link, "");
}

#[test]
fn other_calls_read_as_before() {
    let calls = claude(&[
        published(
            "r",
            "read_file",
            json!({"slug": SLUG, "path": "project/canvas.json"}),
        ),
        answered("r", json!({"slug": SLUG, "url": URL})),
        called(
            "l",
            "mcp__linear__create_from_type",
            json!({"title": "LIN-9"}),
        ),
        answered("l", json!({"url": "https://linear.app/i/LIN-9"})),
    ]);
    assert_eq!(line(&calls[0]), ("Used", "read_file", ""));
    assert_eq!(calls[0].note, "claude-artifacts");
    assert_eq!(line(&calls[1]), ("Used", "create_from_type", ""));
}

#[test]
fn codex_publishes_read_the_same() {
    let answer = json!({"slug": SLUG, "title": TITLE, "url": URL}).to_string();
    let record = json!({
        "timestamp": "2026-11-23T10:00:00Z", "type": "event_msg",
        "payload": {"type": "item_completed", "turn_id": "turn", "item": {
            "id": "m", "type": "McpToolCall", "server": "claude-artifacts",
            "tool": "create_from_type", "arguments": {"slug": "type-slug", "title": TITLE},
            "status": "completed", "result": {"content": [{"type": "text", "text": answer}]},
        }},
    });
    let mut parser = CodexParser::default();
    parser.feed(&record.to_string());
    let calls = calls(parser.items());
    assert_eq!(line(&calls[0]), ("Created artifact", TITLE, URL));
}
