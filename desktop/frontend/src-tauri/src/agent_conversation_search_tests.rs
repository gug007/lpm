use super::*;
use serde_json::json;
use std::io::Write;

fn summary(provider: &'static str, id: &str, at: i64) -> AgentSessionSummary {
    AgentSessionSummary {
        provider,
        session_id: id.to_string(),
        title: Some(format!("{id} title")),
        preview: None,
        updated_at: at,
        git_branch: None,
        account: None,
    }
}

fn transcript(
    dir: &std::path::Path,
    provider: &'static str,
    id: &str,
    at: i64,
    records: &[Value],
) -> Transcript {
    let path = dir.join(format!("{id}.jsonl"));
    let mut file = File::create(&path).unwrap();
    for record in records {
        writeln!(file, "{record}").unwrap();
    }
    Transcript {
        summary: summary(provider, id, at),
        path,
    }
}

fn claude(role: &str, content: Value) -> Value {
    json!({ "type": role, "message": { "role": role, "content": content } })
}

fn codex(role: &str, text: &str) -> Value {
    let kind = if role == "user" {
        "input_text"
    } else {
        "output_text"
    };
    json!({ "type": "response_item", "payload": { "type": "message", "role": role, "content": [{ "type": kind, "text": text }] } })
}

const NEVER: &dyn Fn() -> bool = &|| false;

#[test]
fn finds_what_was_asked_and_answered_newest_first() {
    let dir = tempfile::tempdir().unwrap();
    let older = transcript(
        dir.path(),
        "claude",
        "old",
        1,
        &[claude(
            "user",
            json!("Where do we keep the LocalStorage key?"),
        )],
    );
    let newer = transcript(
        dir.path(),
        "codex",
        "new",
        2,
        &[
            codex(
                "user",
                "<environment_context>localStorage</environment_context>",
            ),
            codex(
                "assistant",
                "The key lives in src/store.ts as `lpm.localStorage.v2`.",
            ),
        ],
    );
    let found = search(&[newer, older], "localstorage", None, NEVER);
    let said: Vec<_> = found
        .hits
        .iter()
        .map(|h| (h.session.session_id.as_str(), h.said_by))
        .collect();
    assert_eq!(said, [("new", "reply"), ("old", "prompt")]);
    let first = &found.hits[0];
    assert_eq!(
        (first.before.as_str(), first.found.as_str()),
        ("The key lives in src/store.ts as `lpm.", "localStorage")
    );
    assert_eq!(first.after, ".v2`.");
    assert!(!found.more);
}

#[test]
fn leaves_out_the_open_chat_tool_output_and_markup() {
    let dir = tempfile::tempdir().unwrap();
    let open = transcript(
        dir.path(),
        "claude",
        "open",
        3,
        &[claude("user", json!("retry the queue"))],
    );
    let other = transcript(
        dir.path(),
        "claude",
        "other",
        2,
        &[
            claude(
                "user",
                json!([{ "type": "tool_result", "content": "retry the queue" }]),
            ),
            claude(
                "user",
                json!("<command-name>/retry</command-name> retry the queue"),
            ),
            json!({ "type": "user", "isMeta": true, "message": { "role": "user", "content": "retry the queue" } }),
            claude(
                "user",
                json!("Another Claude session sent a message:\n<teammate-message teammate_id=\"scout\" color=\"blue\">\n{\"type\":\"idle_notification\",\"from\":\"scout\",\"result\":\"I'll retry the queue.\\n\\n**Done**\"}\n</teammate-message>"),
            ),
            claude(
                "assistant",
                json!([{ "type": "tool_use", "name": "Bash", "input": { "command": "retry the queue" } }]),
            ),
        ],
    );
    assert!(
        search(&[open, other], "retry the queue", Some("open"), NEVER)
            .hits
            .is_empty()
    );
}

#[test]
fn keeps_a_few_hits_a_conversation_and_trims_long_words_around_them() {
    let dir = tempfile::tempdir().unwrap();
    let long = format!("{} needle {}", "word ".repeat(40), "tail ".repeat(60));
    let records: Vec<Value> = (0..5)
        .map(|_| claude("assistant", json!([{ "type": "text", "text": long }])))
        .collect();
    let many = transcript(dir.path(), "claude", "many", 1, &records);
    let found = search(&[many], "needle", None, NEVER);
    assert_eq!(found.hits.len(), HITS_PER_SESSION);
    let hit = &found.hits[0];
    assert!(hit.before.starts_with('…') && hit.before.ends_with(' '));
    assert!(hit.after.starts_with(' ') && hit.after.ends_with('…'));
    assert!(hit.before.chars().count() <= BEFORE_CHARS + 2);
}

#[test]
fn finds_words_json_escapes_and_stops_for_a_newer_search() {
    let dir = tempfile::tempdir().unwrap();
    let quoted = transcript(
        dir.path(),
        "claude",
        "q",
        1,
        &[claude("user", json!("rename the \"old\" flag"))],
    );
    assert_eq!(search(&[quoted], "\"old\" flag", None, NEVER).hits.len(), 1);
    let again = transcript(
        dir.path(),
        "claude",
        "q2",
        1,
        &[claude("user", json!("rename the flag"))],
    );
    assert!(search(&[again], "flag", None, &|| true).hits.is_empty());
}

#[test]
fn a_new_search_stops_only_its_askers_last_one() {
    let desktop = ticket("test-desktop");
    let phone = ticket("test-phone");
    assert!(!desktop() && !phone());
    let again = ticket("test-desktop");
    assert!(desktop() && !phone() && !again());
}
