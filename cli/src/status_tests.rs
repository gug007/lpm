use super::*;

fn entry(value: &str, paused_at: i64, shells: &[&str]) -> StatusEntry {
    StatusEntry {
        key: "claude_code_s1".into(),
        value: value.into(),
        timestamp: now_millis(),
        pane_id: "lpm-1".into(),
        paused_at,
        shells: shells.iter().map(|s| s.to_string()).collect(),
        ..Default::default()
    }
}

#[test]
fn a_turn_waiting_on_shells_reads_as_paused_with_what_it_waits_on() {
    let groups = vec![(
        "web".to_string(),
        vec![entry("Running", now_millis(), &["Run the test suite"])],
    )];
    let out = render_human(&Style { on: false }, &groups, false);
    assert!(
        out.contains("  Paused  claude_code_s1  [lpm-1]  for 0s\n"),
        "{out}"
    );
    assert!(out.contains("waiting on: Run the test suite"), "{out}");
    let json = render_json(&groups, &[], None);
    let status = &json["projects"][0]["statuses"][0];
    assert_eq!(status["value"], "Running");
    assert_eq!(status["shells"][0], "Run the test suite");
    assert!(status["pausedAt"].as_i64().unwrap() > 0);
}

#[test]
fn a_working_turn_is_left_as_it_was() {
    let groups = vec![("web".to_string(), vec![entry("Running", 0, &[])])];
    let out = render_human(&Style { on: false }, &groups, false);
    assert!(
        out.contains("  Running  claude_code_s1  [lpm-1]  for 0s\n"),
        "{out}"
    );
    assert!(!out.contains("waiting on"));
    let json = render_json(&groups, &[], None);
    assert!(json["projects"][0]["statuses"][0].get("pausedAt").is_none());
}

#[test]
fn says_whether_the_window_is_up_only_when_the_app_does() {
    assert_eq!(render_json(&[], &[], Some(false))["windowReady"], false);
    assert_eq!(render_json(&[], &[], Some(true))["windowReady"], true);
    assert!(render_json(&[], &[], None).get("windowReady").is_none());
}

fn names(names: &[&str]) -> Vec<String> {
    names.iter().map(|n| n.to_string()).collect()
}

#[test]
fn a_project_the_app_is_silent_about_hides_no_other() {
    let (groups, unanswered) = gather(names(&["api", "docs", "web"]), |name| {
        (name != "docs").then(|| vec![entry("Running", 0, &[])])
    });
    let shown: Vec<&str> = groups.iter().map(|(name, _)| name.as_str()).collect();
    assert_eq!(shown, ["api", "web"]);
    assert_eq!(unanswered, ["docs"]);
    assert_eq!(
        render_json(&groups, &unanswered, None)["unanswered"],
        json!(["docs"])
    );
    assert!(render_json(&groups, &[], None).get("unanswered").is_none());
}

#[test]
fn an_app_that_answers_nothing_is_soon_left_alone() {
    let mut asked = 0;
    let (groups, unanswered) = gather(names(&["a", "b", "c", "d", "e"]), |_| {
        asked += 1;
        None
    });
    assert_eq!(asked, MAX_UNANSWERED);
    assert!(groups.is_empty());
    assert_eq!(unanswered.len(), 5);
}

fn agent(value: &str, tab: &str, minutes: i64) -> StatusEntry {
    StatusEntry {
        key: format!("codex_{tab}"),
        value: value.into(),
        pane_id: tab.into(),
        timestamp: now_millis() - minutes * 60_000,
        ..Default::default()
    }
}

#[test]
fn the_projects_with_someone_waiting_come_first_under_the_counts() {
    let groups = vec![
        (
            "auth-service".to_string(),
            vec![agent("Running", "a-3", 2), agent("Done", "a-2", 25)],
        ),
        ("docs-site".to_string(), vec![agent("Running", "d-2", 1)]),
        ("ml-pipeline".to_string(), vec![agent("Error", "m-1", 9)]),
        ("mobile-app".to_string(), vec![agent("Done", "o-4", 70)]),
        (
            "saas-app".to_string(),
            vec![agent("Running", "s-7", 4), agent("Waiting", "s-9", 18)],
        ),
        ("web".to_string(), vec![agent("Waiting", "w-1", 30)]),
    ];
    let out = render_human(&Style { on: false }, &groups, true);
    let lines: Vec<&str> = out.lines().collect();
    assert_eq!(lines[..2], ["2 waiting, 1 error, 3 running, 2 done", ""]);
    let heads: Vec<&str> = lines[2..]
        .iter()
        .copied()
        .filter(|l| !l.starts_with(' '))
        .collect();
    assert_eq!(
        heads,
        [
            "web",
            "saas-app",
            "ml-pipeline",
            "auth-service",
            "docs-site",
            "mobile-app"
        ]
    );
    let waiting = lines.iter().position(|l| l.contains("s-9")).unwrap();
    assert_eq!(lines[waiting + 1], "  Running  codex_s-7  [s-7]  for 4m");

    let one = render_human(&Style { on: false }, &groups[4..5], false);
    assert!(one.starts_with("saas-app\n  Waiting  codex_s-9"), "{one}");
    let json = render_json(&groups, &[], None);
    assert_eq!(json["projects"][0]["name"], "auth-service");
    assert_eq!(json["projects"][4]["statuses"][0]["value"], "Running");
}

#[test]
fn json_says_whose_tab_it_is_and_when_the_turn_ran() {
    let mut done = agent("Done", "a-2", 25);
    (done.tab, done.turn_start, done.ended_at) = (Some("Fix the total".into()), 100, 400);
    let groups = vec![("api".to_string(), vec![done, entry("Running", 0, &[])])];
    let json = render_json(&groups, &[], None);
    let first = &json["projects"][0]["statuses"][0];
    assert_eq!(
        (&first["key"], &first["tab"], &first["agent"]),
        (
            &json!("codex_a-2"),
            &json!("Fix the total"),
            &json!("codex")
        )
    );
    assert_eq!(
        (&first["turnStart"], &first["endedAt"]),
        (&json!(100), &json!(400))
    );
    assert_eq!(first["timestampRelative"], "25m ago");
    let second = &json["projects"][0]["statuses"][1];
    assert_eq!(
        (&second["tab"], &second["turnStart"]),
        (&Value::Null, &Value::Null)
    );
}
