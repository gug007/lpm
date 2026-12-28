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
fn finds_what_a_person_or_the_agent_wrote_in_markup() {
    let dir = tempfile::tempdir().unwrap();
    let pasted = "<div class=\"flamingo\">Why is this not centered?</div>";
    let chat = transcript(
        dir.path(),
        "claude",
        "html",
        1,
        &[
            claude("user", json!(pasted)),
            claude(
                "assistant",
                json!([{ "type": "text", "text": "<p class=\"flamingo\"> needs auto margins." }]),
            ),
            claude(
                "user",
                json!([
                    { "type": "text", "text": "<system-reminder>flamingo</system-reminder>" },
                    { "type": "text", "text": "And the other flamingo?" },
                ]),
            ),
        ],
    );
    let left_out = transcript(
        dir.path(),
        "claude",
        "cli",
        2,
        &[
            claude("user", json!("<system-reminder>flamingo</system-reminder>")),
            claude(
                "user",
                json!("<local-command-stdout>flamingo</local-command-stdout>"),
            ),
            claude("user", json!("<bash-stdout>flamingo</bash-stdout>")),
            claude(
                "user",
                json!("<task-notification>flamingo</task-notification>"),
            ),
            claude("user", json!("<bash-input>echo flamingo</bash-input>")),
            claude(
                "user",
                json!("<command-name>/find</command-name><command-args>flamingo</command-args>"),
            ),
            json!({ "type": "user", "origin": { "kind": "peer" }, "message": { "role": "user", "content": "flamingo" } }),
        ],
    );
    let found = search(&[left_out, chat], "flamingo", None, NEVER);
    let said: Vec<String> = found
        .hits
        .iter()
        .map(|h| format!("{} {}{}{}", h.said_by, h.before, h.found, h.after))
        .collect();
    assert_eq!(
        said,
        [
            format!("prompt {pasted}"),
            "reply <p class=\"flamingo\"> needs auto margins.".to_string(),
            "prompt And the other flamingo?".to_string(),
        ]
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

#[test]
fn a_claude_hit_names_the_entry_the_chat_shows_it_as() {
    let dir = tempfile::tempdir().unwrap();
    let with = |uuid: &str, mut record: Value| {
        record["uuid"] = json!(uuid);
        record["timestamp"] = json!("2026-12-27T10:00:00.000Z");
        record
    };
    let mut summary = with("s", claude("user", json!("A lamp, as summed up")));
    summary["isCompactSummary"] = json!(true);
    let records = [
        with(
            "p",
            claude(
                "user",
                json!([{ "type": "text", "text": "Where is the lamp?" }]),
            ),
        ),
        summary,
        with(
            "r",
            claude(
                "assistant",
                json!([
                    { "type": "text", "text": "Looking for it." },
                    { "type": "tool_use", "id": "c", "name": "Bash", "input": { "command": "ls lamp" } },
                    { "type": "text", "text": "The lamp is on the desk." },
                ]),
            ),
        ),
    ];
    let chat = transcript(dir.path(), "claude", "c", 1, &records);
    let mut parser = crate::agent_conversation_claude::ClaudeParser::default();
    records
        .iter()
        .for_each(|record| parser.feed(&record.to_string()));
    let hits = search(&[chat], "lamp", None, NEVER).hits;
    let items: Vec<&str> = hits.iter().map(|hit| hit.item.as_str()).collect();
    assert_eq!(items, ["p", "r:2"]);
    assert!(items
        .iter()
        .all(|id| parser.items().iter().any(|item| item.id == *id)));
}
