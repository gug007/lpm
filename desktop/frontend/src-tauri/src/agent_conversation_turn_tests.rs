use super::*;
use crate::agent_conversation_claude::ClaudeParser;
use crate::agent_conversation_codex::CodexParser;
use serde_json::json;

fn turn_of(items: &[Item], at: usize) -> Option<Turn> {
    match &items[at].body {
        Body::Prompt { turn, .. } => turn.clone(),
        other => panic!("not a prompt: {other:?}"),
    }
}

fn asked(uuid: &str) -> Value {
    json!({
        "type": "user", "uuid": uuid, "origin": {"kind": "human"},
        "message": {"role": "user", "content": "Fix it"},
    })
}

fn reply(uuid: &str, message: &str, output: u64, effort: &str) -> Value {
    json!({
        "type": "assistant", "uuid": uuid, "effort": "high", "perTurnEffort": effort,
        "message": {
            "id": message, "model": "claude-fable-5-2",
            "content": [{"type": "text", "text": "Working."}],
            "usage": {
                "input_tokens": 10, "cache_creation_input_tokens": 100,
                "cache_read_input_tokens": 1000, "output_tokens": output,
            },
        },
    })
}

#[test]
fn a_claude_turn_adds_up_each_reply_once() {
    let mut parser = ClaudeParser::default();
    for record in [
        asked("p1"),
        reply("a", "m1", 5, ""),
        reply("b", "m1", 40, ""),
        reply("c", "m2", 7, "max"),
    ] {
        parser.feed(&record.to_string());
    }
    let turn = turn_of(parser.items(), 0).unwrap();
    assert_eq!(turn.model, "claude-fable-5-2");
    assert_eq!(turn.effort, "max");
    assert_eq!(turn.tokens.output_tokens, 47);
    assert_eq!(turn.tokens.cache_read_input_tokens, 2000);
    assert_eq!(
        parser.context(),
        Some(Context {
            used: 1117,
            window: None
        })
    );
}

#[test]
fn a_new_prompt_starts_counting_again() {
    let mut parser = ClaudeParser::default();
    for record in [
        asked("p1"),
        reply("a", "m1", 5, ""),
        asked("p2"),
        reply("b", "m2", 9, ""),
    ] {
        parser.feed(&record.to_string());
    }
    let items = parser.items();
    assert_eq!(turn_of(items, 0).unwrap().tokens.output_tokens, 5);
    assert_eq!(turn_of(items, 2).unwrap().tokens.output_tokens, 9);
}

#[test]
fn a_prompt_not_answered_yet_says_nothing() {
    let mut parser = ClaudeParser::default();
    parser.feed(&asked("p1").to_string());
    assert_eq!(turn_of(parser.items(), 0), None);
    assert_eq!(parser.context(), None);
}

fn codex_count(total: u64, last: u64) -> Value {
    json!({"type": "event_msg", "payload": {"type": "token_count", "info": {
        "total_token_usage": {"input_tokens": total, "output_tokens": total / 10},
        "last_token_usage": {"input_tokens": last, "cached_input_tokens": 100, "output_tokens": last / 10, "total_tokens": last + last / 10},
        "model_context_window": 258_400,
    }}})
}

#[test]
fn a_codex_turn_counts_each_response_once() {
    let mut parser = CodexParser::default();
    for record in [
        json!({"type": "turn_context", "payload": {"turn_id": "t", "model": "gpt-6-astra", "effort": "medium"}}),
        json!({"timestamp": "2026-11-23T10:00:00Z", "type": "event_msg", "payload": {
            "type": "item_completed", "turn_id": "t",
            "item": {"id": "1", "type": "UserMessage", "content": [{"type": "text", "text": "Fix it"}]},
        }}),
        codex_count(1000, 1000),
        codex_count(1000, 1000),
        codex_count(3000, 2000),
    ] {
        parser.feed(&record.to_string());
    }
    let turn = turn_of(parser.items(), 0).unwrap();
    assert_eq!(
        (turn.model.as_str(), turn.effort.as_str()),
        ("gpt-6-astra", "medium")
    );
    assert_eq!(turn.tokens.input_tokens, 3000);
    assert_eq!(turn.tokens.output_tokens, 300);
    assert_eq!(
        parser.context(),
        Some(Context {
            used: 2200,
            window: Some(258_400)
        })
    );
}
