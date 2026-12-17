use super::*;
use crate::agent_conversation::{Reader, Transcript};
use crate::agent_session_titles::AgentProvider;
use serde_json::json;
use tempfile::TempDir;

const FIRST: &str = "01a28271-0000-7000-8000-000000000001";
const SECOND: &str = "01a28271-0000-7000-8000-000000000002";
const THIRD: &str = "01a28271-0000-7000-8000-000000000003";

fn meta(ordinal: u64, id: &str, from: Option<(&str, u64)>) -> Value {
    let mut payload = json!({"id": id});
    if let Some((from, until)) = from {
        payload["forked_from_id"] = json!(from);
        payload["forked_from_ordinal_exclusive"] = json!(until);
    }
    json!({"timestamp": "2026-11-23T10:00:00Z", "ordinal": ordinal, "type": "session_meta", "payload": payload})
}

fn asked(ordinal: u64, text: &str) -> Value {
    json!({
        "timestamp": "2026-11-23T10:00:00Z", "ordinal": ordinal, "type": "event_msg",
        "payload": {"type": "item_completed", "turn_id": text, "item": {
            "type": "UserMessage", "id": "u", "content": [{"type": "text", "text": text}],
        }},
    })
}

fn rollout(home: &Path, id: &str, records: &[Value]) -> PathBuf {
    let dir = home.join("sessions/2026/11/23");
    std::fs::create_dir_all(&dir).unwrap();
    let path = dir.join(format!("rollout-2026-11-23T10-00-00-{id}.jsonl"));
    let lines: String = records.iter().map(|r| format!("{r}\n")).collect();
    std::fs::write(&path, lines).unwrap();
    path
}

fn transcript(path: PathBuf) -> Transcript {
    Transcript {
        provider: AgentProvider::Codex,
        path,
    }
}

fn turns(reader: &Reader) -> Vec<&str> {
    let id = |item: &'_ crate::agent_conversation::Item| item.id.len() - ":u".len();
    reader
        .items()
        .iter()
        .map(|item| &item.id[..id(item)])
        .collect()
}

#[test]
fn a_fork_opens_with_what_was_said_before_it_branched() {
    let home = TempDir::new().unwrap();
    rollout(
        home.path(),
        FIRST,
        &[meta(0, FIRST, None), asked(1, "one"), asked(2, "two")],
    );
    let fork = rollout(
        home.path(),
        SECOND,
        &[meta(2, SECOND, Some((FIRST, 2))), asked(3, "three")],
    );
    let reader = Reader::open(transcript(fork), 10).unwrap();
    assert_eq!(turns(&reader), ["one", "three"]);
    assert!(!reader.partial());
}

#[test]
fn a_fork_of_a_fork_goes_back_to_the_first() {
    let home = TempDir::new().unwrap();
    rollout(
        home.path(),
        FIRST,
        &[meta(0, FIRST, None), asked(1, "one"), asked(2, "two")],
    );
    rollout(
        home.path(),
        SECOND,
        &[meta(3, SECOND, Some((FIRST, 3))), asked(4, "three")],
    );
    let third = |until: u64| {
        let records = [meta(until, THIRD, Some((SECOND, until))), asked(9, "four")];
        let reader = Reader::open(transcript(rollout(home.path(), THIRD, &records)), 10);
        turns(&reader.unwrap())
            .into_iter()
            .map(String::from)
            .collect::<Vec<_>>()
    };
    assert_eq!(third(5), ["one", "two", "three", "four"]);
    assert_eq!(third(2), ["one", "four"]);
}

#[test]
fn a_fork_whose_start_is_gone_shows_its_own_part() {
    let home = TempDir::new().unwrap();
    let records = [meta(2, SECOND, Some((FIRST, 2))), asked(3, "three")];
    let fork = rollout(home.path(), SECOND, &records);
    assert_eq!(earlier(&fork), []);
    let reader = Reader::open(transcript(fork), 10).unwrap();
    assert_eq!(turns(&reader), ["three"]);
}

#[test]
fn a_step_from_before_a_fork_opens() {
    let home = TempDir::new().unwrap();
    rollout(
        home.path(),
        FIRST,
        &[meta(0, FIRST, None), asked(1, "one"), asked(2, "two")],
    );
    let records = [meta(2, SECOND, Some((FIRST, 2))), asked(3, "three")];
    let fork = transcript(rollout(home.path(), SECOND, &records));
    let found = |id: &str| {
        crate::agent_conversation_detail::codex_item(&fork, id)
            .unwrap()
            .is_some()
    };
    assert!(found("one:u"));
    assert!(found("three:u"));
    assert!(!found("two:u"));
}

#[test]
fn a_record_says_its_number_wherever_it_is_written() {
    assert_eq!(
        ordinal(br#"{"timestamp":"t","ordinal":38,"type":"x"}"#),
        Some(38)
    );
    let late = format!(r#"{{"text":"{}","ordinal":7}}"#, "a".repeat(200));
    assert_eq!(ordinal(late.as_bytes()), Some(7));
    assert_eq!(ordinal(br#"{"type":"x"}"#), None);
}
