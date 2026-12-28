use crate::agent_conversation_codex::CodexParser;
use crate::agent_conversation_search::{search, Transcript};
use crate::agent_sessions::AgentSessionSummary;
use serde_json::{json, Value};

fn message(at: &str, role: &str, text: &str) -> Value {
    json!({ "timestamp": at, "type": "response_item", "payload": {
        "type": "message", "role": role, "content": [{ "type": "input_text", "text": text }],
    } })
}

fn typed(at: &str, kind: &str, id: &str, text: &str) -> Value {
    json!({ "timestamp": at, "type": "event_msg", "payload": {
        "type": "item_completed", "turn_id": "t1",
        "item": { "type": kind, "id": id, "content": [{ "type": "text", "text": text }] },
    } })
}

/// What the search finds for "lamp", each with what the chat's own entry of that
/// name says.
fn found(records: &[Value]) -> Vec<(String, Option<String>)> {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("c.jsonl");
    let lines: Vec<String> = records.iter().map(Value::to_string).collect();
    std::fs::write(&path, lines.join("\n")).unwrap();
    let mut parser = CodexParser::default();
    lines.iter().for_each(|line| parser.feed(line));
    let transcript = Transcript {
        path,
        summary: AgentSessionSummary {
            provider: "codex",
            session_id: "c".into(),
            title: None,
            preview: None,
            updated_at: 1,
            git_branch: None,
            account: None,
        },
    };
    let entry = |id: &str| {
        let item = parser.items().iter().find(|item| item.id == id)?;
        let item = serde_json::to_value(item).unwrap();
        Some(item["text"].as_str()?.to_string())
    };
    search(&[transcript], "lamp", None, &|| false)
        .hits
        .iter()
        .map(|hit| {
            (
                format!("{}{}{}", hit.before, hit.found, hit.after),
                entry(&hit.item),
            )
        })
        .collect()
}

fn same(texts: &[&str]) -> Vec<(String, Option<String>)> {
    let pair = |text: &&str| (text.to_string(), Some(text.to_string()));
    texts.iter().map(pair).collect()
}

#[test]
fn a_hit_names_the_typed_record_beside_its_message() {
    let records = [
        message("1", "user", "a lamp for the desk"),
        typed("2", "UserMessage", "u1", "a lamp for the desk"),
        typed("3", "AgentMessage", "a1", "The lamp is on"),
        message("4", "assistant", "The lamp is on"),
        typed("5", "AgentMessage", "a2", "Nothing of it"),
        message("6", "assistant", "Nothing of it"),
        message("7", "user", "another lamp"),
        json!({ "timestamp": "8", "type": "turn_context", "payload": { "lamp": 1 } }),
        typed("9", "UserMessage", "u2", "another lamp"),
        typed("9", "AgentMessage", "a3", "One lamp too many"),
        message("9", "assistant", "One lamp too many"),
    ];
    let want = same(&["a lamp for the desk", "The lamp is on", "another lamp"]);
    assert_eq!(found(&records), want);
}

#[test]
fn a_prompt_in_markup_is_found_by_its_typed_record() {
    let records = [
        message(
            "1",
            "user",
            "<environment_context>a lamp</environment_context>",
        ),
        message("2", "user", "<b>Why is the lamp off?</b>"),
        typed("3", "UserMessage", "u1", "<b>Why is the lamp off?</b>"),
        message("4", "user", "another lamp"),
        typed("5", "UserMessage", "u2", "another lamp"),
        typed("6", "AgentMessage", "a1", "<lamp on>"),
        message("7", "assistant", "<lamp on>"),
    ];
    let want = same(&["<b>Why is the lamp off?</b>", "another lamp", "<lamp on>"]);
    assert_eq!(found(&records), want);
}

#[test]
fn a_rollout_without_typed_records_goes_by_the_messages_time() {
    let records = [
        message("1", "user", "a lamp for the desk"),
        message("2", "assistant", "The lamp is on"),
    ];
    assert_eq!(
        found(&records),
        same(&["a lamp for the desk", "The lamp is on"])
    );
}
