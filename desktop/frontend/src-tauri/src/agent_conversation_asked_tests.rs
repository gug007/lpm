use super::*;
use crate::agent_conversation::PROMPT_CHARS;
use crate::agent_conversation_detail::{read, Style};
use serde_json::json;
use tempfile::TempDir;

fn written(provider: AgentProvider, records: &[Value]) -> (TempDir, Transcript) {
    let dir = TempDir::new().unwrap();
    let path = dir.path().join("s.jsonl");
    let text: String = records.iter().map(|record| format!("{record}\n")).collect();
    std::fs::write(&path, text).unwrap();
    (dir, Transcript { provider, path })
}

fn long() -> String {
    let log = "10:00 saved\n".repeat(PROMPT_CHARS / 10);
    format!("Count the log:\n{log}10:01 the end")
}

#[test]
fn a_claude_prompt_is_read_whole_wherever_it_was_typed() {
    let (_dir, transcript) = written(
        AgentProvider::Claude,
        &[
            json!({"type": "user", "uuid": "u", "message": {"content": long()}}),
            json!({"type": "user", "uuid": "p", "parentUuid": "u", "message": {"content": [
                {"type": "text", "text": format!("[Image #1] {}", long())},
                {"type": "image", "source": {}},
            ]}}),
            json!({"type": "attachment", "uuid": "q", "parentUuid": "p", "attachment": {
                "type": "queued_command", "commandMode": "prompt", "prompt": long(),
            }}),
            json!({"type": "user", "uuid": "s", "isSidechain": true, "message": {"content": format!(
                "<teammate-message teammate_id=\"user\">{}</teammate-message>", long()
            )}}),
            json!({"type": "assistant", "uuid": "a", "message": {"content": [
                {"type": "tool_use", "id": "toolu_1", "name": "Bash", "input": {}},
            ]}}),
        ],
    );
    for id in ["u", "p", "q", "s"] {
        assert_eq!(text(&transcript, id).unwrap(), Some(long()), "{id}");
    }
    assert_eq!(text(&transcript, "gone").unwrap(), None);
    assert_eq!(text(&transcript, "toolu_1").unwrap(), None);

    let parts = read(&transcript, "q", 6_000).unwrap().unwrap();
    assert_eq!(parts.len(), 1);
    assert_eq!(
        (parts[0].style, parts[0].text.clone()),
        (Style::Markdown, long())
    );
    assert_eq!(read(&transcript, "gone", 6_000).unwrap(), None);
}

#[test]
fn a_codex_prompt_is_read_whole() {
    let done = |item: Value| {
        json!({"type": "event_msg", "payload": {
            "type": "item_completed", "turn_id": "t1", "item": item,
        }})
    };
    let (_dir, transcript) = written(
        AgentProvider::Codex,
        &[
            done(json!({"type": "UserMessage", "id": "m1", "content": [
                {"type": "text", "text": long()},
            ]})),
            done(json!({"type": "AgentMessage", "id": "m2", "content": [
                {"type": "text", "text": "Done."},
            ]})),
        ],
    );
    assert_eq!(text(&transcript, "t1:m1").unwrap(), Some(long()));
    assert_eq!(text(&transcript, "t1:m2").unwrap(), None);
    assert_eq!(read(&transcript, "t1:m1", 6_000).unwrap().unwrap()[0].text, long());
}
