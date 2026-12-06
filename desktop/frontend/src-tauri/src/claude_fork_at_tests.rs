use super::*;
use serde_json::json;

const SESSION: &str = "11111111-1111-1111-1111-111111111111";
const FORK: &str = "22222222-2222-2222-2222-222222222222";

fn said(uuid: &str, parent: Option<&str>, text: &str) -> Value {
    json!({
        "type": "user", "uuid": uuid, "parentUuid": parent, "sessionId": SESSION,
        "origin": {"kind": "human"}, "message": {"role": "user", "content": text},
    })
}

fn answer(uuid: &str, parent: &str, text: &str) -> Value {
    json!({
        "type": "assistant", "uuid": uuid, "parentUuid": parent, "sessionId": SESSION,
        "message": {"id": uuid, "model": "claude", "content": [{"type": "text", "text": text}]},
    })
}

fn turn_over(uuid: &str, parent: &str) -> Value {
    json!({
        "type": "system", "subtype": "turn_duration", "uuid": uuid, "parentUuid": parent,
        "sessionId": SESSION,
    })
}

fn transcript(records: &[Value]) -> String {
    records.iter().map(|r| format!("{r}\n")).collect()
}

fn three_turns() -> Vec<Value> {
    vec![
        json!({"type": "ai-title", "sessionId": SESSION, "aiTitle": "Numbers"}),
        said("u1", None, "one"),
        answer("a1", "u1", "first"),
        turn_over("s1", "a1"),
        said("u2", Some("s1"), "two"),
        answer("a2", "u2", "second"),
        turn_over("s2", "a2"),
        said("u3", Some("s2"), "three"),
        answer("a3", "u3", "third"),
        turn_over("s3", "a3"),
    ]
}

#[test]
fn a_fork_from_a_prompt_ends_with_its_turn() {
    let records = three_turns();
    let text = transcript(&records);
    assert_eq!(
        through_turn(&text, "u2").unwrap(),
        transcript(&records[..7])
    );
}

#[test]
fn a_fork_from_an_answer_ends_with_its_turn() {
    let records = three_turns();
    let text = transcript(&records);
    assert_eq!(
        through_turn(&text, "a1").unwrap(),
        transcript(&records[..4])
    );
}

#[test]
fn a_fork_from_the_last_turn_takes_the_whole_conversation() {
    let text = transcript(&three_turns());
    assert_eq!(through_turn(&text, "u3").unwrap(), text);
    assert_eq!(through_turn(&text, "a3").unwrap(), text);
}

#[test]
fn a_line_still_being_written_is_left_out() {
    let text = transcript(&three_turns());
    let writing = format!("{text}{{\"type\":\"assistant\",\"uuid\":\"a4");
    assert_eq!(through_turn(&writing, "a3").unwrap(), text);
}

#[test]
fn a_fork_follows_the_conversation_after_a_rewind() {
    let mut records = three_turns();
    records.push(said("u2b", Some("s1"), "two again"));
    records.push(answer("a2b", "u2b", "second again"));
    let text = transcript(&records);
    assert_eq!(
        through_turn(&text, "u1").unwrap(),
        transcript(&records[..4])
    );
    assert!(through_turn(&text, "u2").is_err());
    assert_eq!(through_turn(&text, "u2b").unwrap(), text);
}

#[test]
fn a_message_not_in_the_conversation_is_refused() {
    let text = transcript(&three_turns());
    assert!(through_turn(&text, "nope").is_err());
}

#[test]
fn the_fork_is_written_under_its_own_session_id() {
    let dir = tempfile::tempdir().unwrap();
    let source = dir.path().join(format!("{SESSION}.jsonl"));
    let dest = dir.path().join(format!("{FORK}.jsonl"));
    let records = three_turns();
    std::fs::write(&source, transcript(&records)).unwrap();

    write(&source, &dest, SESSION, FORK, "a2").unwrap();

    let fork = std::fs::read_to_string(&dest).unwrap();
    let lines: Vec<Value> = fork
        .lines()
        .map(|l| serde_json::from_str(l).unwrap())
        .collect();
    assert_eq!(lines.len(), 7);
    assert!(lines.iter().all(|r| r["sessionId"] == FORK));
    assert_eq!(lines[6]["uuid"], "s2");
    assert_eq!(
        std::fs::read_to_string(&source).unwrap(),
        transcript(&records)
    );
    #[cfg(unix)]
    assert_eq!(
        crate::fsperm::mode(&std::fs::metadata(&dest).unwrap()) & 0o777,
        0o600
    );
}

#[test]
fn a_fork_is_checked_without_writing_anything() {
    let dir = tempfile::tempdir().unwrap();
    let source = dir.path().join(format!("{SESSION}.jsonl"));
    std::fs::write(&source, transcript(&three_turns())).unwrap();
    assert!(check(&source, "u2").is_ok());
    assert!(check(&source, "nope").is_err());
    assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
}
