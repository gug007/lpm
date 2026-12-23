use super::*;

const NOW: i64 = 1_000_000;

fn entry(project: &str, key: &str, value: &str, pane: &str) -> (String, StatusEntry) {
    let entry = StatusEntry {
        key: key.into(),
        value: value.into(),
        pane_id: pane.into(),
        timestamp: NOW - 60_000,
        ..Default::default()
    };
    (project.into(), entry)
}

fn count(entries: &[(String, StatusEntry)]) -> usize {
    waiting(entries, &Default::default(), NOW, || false).tabs
}

#[test]
fn only_agents_that_wait_are_counted_a_tab_at_a_time() {
    let entries = [
        entry("web", "claude_code_1", "Waiting", "p1"),
        entry("web", "codex_1", "Waiting", "p1"),
        entry("web", "claude_code_2", "Running", "p2"),
        entry("api", "claude_code_3", "Waiting", "p3"),
        entry("api", "claude_code_4", "Done", "p4"),
        entry("__global__", "claude_code_5", "Waiting", "p5"),
    ];
    let heard = waiting(&entries, &Default::default(), NOW, || false);
    assert_eq!(heard.tabs, 2, "the phone doesn't list the global Terminals");
    assert_eq!(heard.keys.len(), 3, "each status can end on its own");
    assert_eq!(count(&[]), 0);
}

#[test]
fn a_project_the_phone_set_to_off_is_left_out() {
    let levels = [
        ("web".to_string(), "off".to_string()),
        ("api".to_string(), "waiting".to_string()),
    ]
    .into();
    let entries = [
        entry("web", "claude_code_1", "Waiting", "p1"),
        entry("api", "claude_code_2", "Waiting", "p2"),
    ];
    let heard = waiting(&entries, &levels, NOW, || false);
    assert_eq!(heard.keys, [("api".to_string(), "claude_code_2".to_string())]);
}

#[test]
fn a_codex_approval_its_reviewer_may_answer_counts_once_its_alert_is_due() {
    let mut codex = entry("web", "codex_1", "Waiting", "p1");
    codex.1.timestamp = NOW - 5_000;
    let claude = entry("web", "claude_code_1", "Waiting", "p2");
    let entries = [codex.clone(), claude];
    let tabs = |entries: &[(String, StatusEntry)], reviewed: bool| {
        waiting(entries, &Default::default(), NOW, || reviewed).tabs
    };
    assert_eq!(tabs(&entries, true), 1);
    assert_eq!(tabs(&entries, false), 2, "no reviewer: it needs you now");
    codex.1.timestamp = NOW - CODEX_WAITING_PUSH_GRACE.as_millis() as i64;
    assert_eq!(tabs(&[codex], true), 1);
}

#[test]
fn a_count_is_written_beside_what_the_push_says() {
    let mut payload = json!({ "status": "Waiting" });
    Count { waiting: 3, at: 9 }.write(&mut payload);
    assert_eq!(payload, json!({ "status": "Waiting", "waiting": 3, "waitingAt": 9 }));
}
