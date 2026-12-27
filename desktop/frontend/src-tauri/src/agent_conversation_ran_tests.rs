use super::*;
use crate::agent_conversation::{Body, Item};
use crate::agent_conversation_claude::ClaudeParser;
use crate::agent_conversation_codex_commands::command_run;
use serde_json::json;

const AT: &str = "2026-12-07T10:00:";

fn called(id: &str, second: u32, name: &str, input: Value) -> Value {
    json!({
        "type": "assistant", "uuid": format!("a-{id}"), "timestamp": format!("{AT}{second:02}Z"),
        "message": {"id": "m", "content": [{"type": "tool_use", "id": id, "name": name, "input": input}]},
    })
}

fn bash(id: &str, second: u32) -> Value {
    called(id, second, "Bash", json!({"command": "npm test"}))
}

fn started(id: &str, second: u32) -> Value {
    json!({"type": "call-started", "timestamp": format!("{AT}{second:02}Z"), "toolUseId": id, "name": "Bash"})
}

fn back(id: &str, second: u32, content: &str, error: bool, detail: Value) -> Value {
    json!({
        "type": "user", "uuid": format!("r-{id}"), "timestamp": format!("{AT}{second:02}Z"), "toolUseResult": detail,
        "message": {"content": [{"type": "tool_result", "tool_use_id": id, "content": content, "is_error": error}]},
    })
}

fn calls(records: &[Value]) -> Vec<ToolCall> {
    let mut parser = ClaudeParser::default();
    for record in records {
        parser.feed(&record.to_string());
    }
    let tool = |item: &Item| match &item.body {
        Body::Tool(call) => Some(call.clone()),
        _ => None,
    };
    parser.items().iter().filter_map(tool).collect()
}

fn tooks(records: &[Value]) -> Vec<Option<u64>> {
    calls(records).iter().map(|call| call.took).collect()
}

#[test]
fn a_long_command_keeps_its_time_and_a_quick_one_none() {
    let records = [
        bash("a", 0),
        back("a", 38, "ok", false, json!({})),
        bash("b", 40),
        back("b", 49, "ok", false, json!({})),
        bash("c", 50),
        back("c", 60 - 1, "ok", false, json!({})),
    ];
    assert_eq!(tooks(&records), [Some(38), None, None]);
    let failed = [bash("a", 0), back("a", 12, "Exit code 1\nboom", true, json!({}))];
    assert_eq!(tooks(&failed), [Some(12)]);
}

#[test]
fn reads_edits_and_commands_sent_away_or_turned_down_have_none() {
    let read = [
        called("a", 0, "Read", json!({"file_path": "/p/a.ts"})),
        back("a", 30, "text", false, json!({})),
    ];
    assert_eq!(tooks(&read), [None]);
    let away = [
        bash("a", 0),
        back("a", 30, "Command running in background", false, json!({"backgroundTaskId": "b"})),
    ];
    assert_eq!(tooks(&away), [None]);
    let refused = [
        bash("a", 0),
        back("a", 30, "The user doesn't want to proceed with this tool use.", true, json!("User rejected tool use")),
    ];
    assert_eq!(tooks(&refused), [None]);
}

#[test]
fn counts_from_when_claude_started_it() {
    let waiting = [bash("a", 0), started("a", 20)];
    let call = &calls(&waiting)[0];
    assert_eq!(call.began, crate::agent_usage::timestamp_millis(&waiting[1]));
    let at_once = [bash("a", 0), started("a", 0)];
    assert_eq!(calls(&at_once)[0].began, None);

    let one_by_one = [
        bash("a", 0),
        bash("b", 0),
        started("a", 0),
        back("a", 15, "ok", false, json!({})),
        started("b", 15),
        back("b", 27, "ok", false, json!({})),
    ];
    let over = calls(&one_by_one);
    assert_eq!([over[0].took, over[1].took], [Some(15), Some(12)]);
    assert_eq!(over[1].began, None);
}

#[test]
fn codex_says_how_long_a_command_ran() {
    let ran = |status: &str, secs: i64| {
        command_run(&json!({
            "command": ["/bin/zsh", "-lc", "npm test"], "status": status, "exit_code": 0,
            "duration": {"secs": secs, "nanos": 900_000_000},
        }))
        .took
    };
    assert_eq!(ran("completed", 72), Some(72));
    assert_eq!(ran("failed", 10), Some(10));
    assert_eq!(ran("completed", 9), None);
    assert_eq!(ran("declined", 72), None);
    assert_eq!(ran("in_progress", 72), None);
}
