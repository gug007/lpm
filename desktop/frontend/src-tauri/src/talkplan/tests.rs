use super::*;
use chrono::{NaiveDate, NaiveDateTime, TimeZone};

fn projects() -> Vec<TalkProject> {
    let mut list: Vec<TalkProject> = ["glimpse", "glimpse-api", "saas-app"]
        .iter()
        .map(|n| TalkProject {
            name: n.to_string(),
            ..TalkProject::default()
        })
        .collect();
    list[2].services = vec!["web".into(), "worker".into()];
    list[2].actions = vec![TalkAction {
        name: "deploy-preview".into(),
        label: "Deploy preview".into(),
        cmd: "./deploy.sh --token $TOKEN".into(),
        page: false,
    }];
    list
}

pub(super) fn agents() -> Vec<TalkAgent> {
    [("claude", "Claude Code"), ("codex", "Codex")]
        .iter()
        .map(|(id, label)| TalkAgent {
            id: id.to_string(),
            label: label.to_string(),
            ..TalkAgent::default()
        })
        .collect()
}

fn tabs() -> Vec<TalkTab> {
    vec![TalkTab {
        key: "k1".into(),
        project: "saas-app".into(),
        label: "Fix checkout bug".into(),
        agent: "claude".into(),
        ..TalkTab::default()
    }]
}

fn todos() -> Vec<TalkTodo> {
    vec![TalkTodo {
        id: "t1".into(),
        project: "saas-app".into(),
        text: "Move billing emails to the queue\nSend receipts from the jobs queue.".into(),
    }]
}

pub(super) fn ctx(can: TalkCan) -> TalkContext {
    TalkContext {
        projects: projects(),
        agents: agents(),
        tabs: tabs(),
        todos: todos(),
        can,
        ..TalkContext::default()
    }
}

pub(super) fn now() -> NaiveDateTime {
    NaiveDate::from_ymd_opt(2026, 11, 29)
        .unwrap()
        .and_hms_opt(14, 5, 0)
        .unwrap()
}

pub(super) fn ms(y: i32, m: u32, d: u32, h: u32, min: u32) -> i64 {
    let t = NaiveDate::from_ymd_opt(y, m, d)
        .unwrap()
        .and_hms_opt(h, min, 0)
        .unwrap();
    chrono::Local
        .from_local_datetime(&t)
        .earliest()
        .unwrap()
        .timestamp_millis()
}

fn read(raw: &str) -> Value {
    read_reply(raw, &ctx(TalkCan::ALL), now())
}

#[test]
fn a_reply_becomes_a_plan() {
    let raw = r#"```json
{"project": "glimpse", "candidates": [], "where": "copy", "agent": "claude", "prompt": "fix the latest github issue assigned to me", "label": "latest  issue", "unsupported": null}
```"#;
    let r = read(raw);
    assert_eq!(r["ok"], true);
    assert_eq!(r["plan"]["kind"], "agent");
    assert_eq!(r["plan"]["project"], "glimpse");
    assert_eq!(r["plan"]["where"], "copy");
    assert_eq!(r["plan"]["agent"], "claude");
    assert_eq!(r["plan"]["label"], "latest issue");
    assert_eq!(r["plan"]["when"], "now");
    assert_eq!(r["candidates"], json!([]));
}

#[test]
fn an_unknown_project_is_asked_about() {
    let raw = r#"{"project": "glimps", "candidates": ["glimpse", "glimpse-api", "nope"], "where": "here", "agent": "cursor", "prompt": "add tests", "label": "tests"}"#;
    let r = read(raw);
    assert_eq!(r["plan"]["project"], "");
    assert_eq!(r["candidates"], json!(["glimpse", "glimpse-api"]));
    assert_eq!(r["plan"]["agent"], "claude");
    assert_eq!(r["plan"]["label"], "");
}

#[test]
fn a_label_names_the_project_it_shows_as() {
    let mut list = projects();
    list[2].label = "Storefront".into();
    let c = TalkContext {
        projects: list,
        agents: agents(),
        tabs: tabs(),
        todos: todos(),
        can: TalkCan::ALL,
        ..TalkContext::default()
    };
    let raw = r#"{"project": "storefront", "where": "worktree", "agent": "CODEX", "prompt": "bump deps"}"#;
    let r = read_reply(raw, &c, now());
    assert_eq!(r["plan"]["project"], "saas-app");
    assert_eq!(r["plan"]["where"], "worktree");
    assert_eq!(r["plan"]["agent"], "codex");
}

#[test]
fn what_a_plan_cannot_do_is_said() {
    let raw = r#"{"project": null, "prompt": "", "unsupported": "A plan can't delete projects."}"#;
    let r = read(raw);
    assert_eq!(r["ok"], false);
    assert_eq!(r["unsupported"], true);
    assert_eq!(r["error"], "A plan can't delete projects.");
    assert_eq!(read("no json here")["unsupported"], false);
}

#[test]
fn a_message_goes_to_an_open_tab() {
    let raw =
        r#"{"kind": "send", "tab": "k1", "prompt": "add tests for the fix too", "when": "done"}"#;
    let r = read(raw);
    assert_eq!(r["ok"], true);
    assert_eq!(r["plan"]["kind"], "send");
    assert_eq!(r["plan"]["tab"], "k1");
    assert_eq!(r["plan"]["project"], "saas-app");
    assert_eq!(r["plan"]["agent"], "claude");
    assert_eq!(r["plan"]["when"], "done");
    assert_eq!(r["tabs"][0]["label"], "Fix checkout bug");
    let by_label = read(r#"{"kind": "send", "tab": "fix checkout bug", "prompt": "go on"}"#);
    assert_eq!(by_label["plan"]["tab"], "k1");
    let unknown = read(r#"{"kind": "send", "tab": "nope", "prompt": "go on"}"#);
    assert_eq!(unknown["ok"], false);
}

#[test]
fn steps_name_real_services_and_actions() {
    let raw = r#"{"kind": "steps", "steps": [{"do": "start", "project": "saas-app", "services": ["Web"]}, {"do": "action", "project": "saas-app", "action": "deploy preview"}]}"#;
    let r = read(raw);
    assert_eq!(r["ok"], true);
    assert_eq!(
        r["plan"]["steps"][0],
        json!({ "do": "start", "project": "saas-app", "services": ["web"], "action": "", "label": "" })
    );
    assert_eq!(r["plan"]["steps"][1]["action"], "deploy-preview");
    assert_eq!(r["plan"]["steps"][1]["label"], "Deploy preview");
    assert_eq!(
        r["plan"]["steps"][1]["cmd"],
        "./deploy.sh --token $TOKEN"
    );
    let missing = read(
        r#"{"kind": "steps", "steps": [{"do": "stop", "project": "saas-app", "services": ["db"]}]}"#,
    );
    assert_eq!(missing["error"], "saas-app has no service called “db”.");
    let empty = read(r#"{"kind": "steps", "steps": [{"do": "start", "project": "glimpse"}]}"#);
    assert_eq!(empty["ok"], false);
}

#[test]
fn a_time_is_read_as_local_and_moved_past_now() {
    let raw = r#"{"project": "saas-app", "prompt": "update deps", "when": "at", "at": "2026-11-29 22:00"}"#;
    let r = read(raw);
    assert_eq!(r["plan"]["when"], "at");
    assert_eq!(r["plan"]["at"], ms(2026, 11, 29, 22, 0));
    assert_eq!(r["plan"]["repeat"], "");
    let gone = read(
        r#"{"project": "saas-app", "prompt": "x", "when": "at", "at": "2026-11-29 09:00", "repeat": "weekdays"}"#,
    );
    assert_eq!(gone["plan"]["at"], ms(2026, 11, 30, 9, 0));
    assert_eq!(gone["plan"]["repeat"], "weekdays");
    let garbled = read(r#"{"project": "saas-app", "prompt": "x", "when": "at", "at": "tonight"}"#);
    assert_eq!(garbled["ok"], false);
    let repeated_send = read(
        r#"{"kind": "send", "tab": "k1", "prompt": "x", "when": "at", "at": "2026-11-29 22:00", "repeat": "daily"}"#,
    );
    assert_eq!(repeated_send["plan"]["repeat"], "");
}

#[test]
fn an_older_phone_gets_only_agents_started_now() {
    let older = ctx(TalkCan::default());
    let send = read_reply(
        r#"{"kind": "send", "tab": "k1", "prompt": "x"}"#,
        &older,
        now(),
    );
    assert_eq!(send["unsupported"], true);
    let timed = read_reply(
        r#"{"project": "saas-app", "prompt": "x", "when": "at", "at": "2026-11-29 22:00"}"#,
        &older,
        now(),
    );
    assert_eq!(timed["plan"]["when"], "now");
    assert_eq!(timed["plan"]["at"], 0);
    assert!(timed.get("tabs").is_none());
    let text = instruction(&older, now());
    assert!(!text.contains("\"send\""));
    assert!(text.contains("doing it later or on a schedule"));
}

#[test]
fn the_instruction_lists_tabs_services_and_the_time() {
    let text = instruction(&ctx(TalkCan::ALL), now());
    assert!(text.contains("Now: 2026-11-29 14:05, Sunday"));
    assert!(text.contains(
        "- saas-app. Services: web, worker. Actions: deploy-preview (\"Deploy preview\")"
    ));
    assert!(!text.contains("deploy.sh"));
    assert!(text.contains("- key \"k1\": \"Fix checkout bug\", claude in saas-app"));
}

#[test]
fn an_approved_plan_is_checked_again() {
    let c = ctx(TalkCan::ALL);
    let now_ms = ms(2026, 11, 29, 14, 5);
    let plan = json!({ "project": "glimpse", "where": "copy", "agent": "claude", "prompt": "fix it", "label": "fix" });
    assert!(checked(&plan, &c, now_ms).is_ok());
    let mut wrong = plan.clone();
    wrong["project"] = json!("elsewhere");
    assert!(checked(&wrong, &c, now_ms).is_err());
    let mut blank = plan.clone();
    blank["prompt"] = json!("  ");
    assert!(checked(&blank, &c, now_ms).is_err());
    let mut place = plan.clone();
    place["where"] = json!("elsewhere");
    assert!(checked(&place, &c, now_ms).is_err());
    let mut agent = plan.clone();
    agent["agent"] = json!("cursor");
    assert!(checked(&agent, &c, now_ms).is_err());
    let no_agents = TalkContext {
        agents: Vec::new(),
        ..ctx(TalkCan::ALL)
    };
    assert!(checked(&agent, &no_agents, now_ms).is_ok());
    let mut late = plan.clone();
    late["when"] = json!("at");
    late["at"] = json!(now_ms - 3_600_000);
    assert!(checked(&late, &c, now_ms).is_err());
    late["repeat"] = json!("daily");
    assert!(checked(&late, &c, now_ms).is_ok());
}

#[test]
fn an_approved_send_or_steps_plan_is_checked_again() {
    let c = ctx(TalkCan::ALL);
    let now_ms = ms(2026, 11, 29, 14, 5);
    let send = json!({ "kind": "send", "tab": "k1", "prompt": "go on", "when": "done" });
    assert!(checked(&send, &c, now_ms).is_ok());
    let gone = json!({ "kind": "send", "tab": "k9", "prompt": "go on" });
    assert!(checked(&gone, &c, now_ms).is_err());
    let repeat = json!({ "kind": "send", "tab": "k1", "prompt": "go on", "when": "at", "at": now_ms + 60_000, "repeat": "daily" });
    assert!(checked(&repeat, &c, now_ms).is_err());
    let steps = json!({ "kind": "steps", "steps": [{ "do": "restart", "project": "saas-app", "services": ["web"] }] });
    assert!(checked(&steps, &c, now_ms).is_ok());
    let bad = json!({ "kind": "steps", "steps": [{ "do": "action", "project": "saas-app", "action": "nope" }] });
    assert!(checked(&bad, &c, now_ms).is_err());
    let done_agent =
        json!({ "project": "glimpse", "agent": "claude", "prompt": "x", "when": "done" });
    assert!(checked(&done_agent, &c, now_ms).is_err());
}

#[test]
fn a_todo_is_saved_with_its_project_title_and_prompt() {
    let raw = r#"{"kind": "todo", "project": "saas-app", "title": "Add retries to the Stripe webhook", "prompt": "retry three times with backoff", "when": "at", "at": "2026-11-29 22:00"}"#;
    let r = read(raw);
    assert_eq!(r["plan"]["kind"], "todo");
    assert_eq!(r["plan"]["project"], "saas-app");
    assert_eq!(r["plan"]["label"], "Add retries to the Stripe webhook");
    assert_eq!(r["plan"]["prompt"], "retry three times with backoff");
    assert_eq!(r["plan"]["when"], "now");
    let inbox =
        read(r#"{"kind": "todo", "project": null, "title": "", "prompt": "try postgres 18"}"#);
    assert_eq!(inbox["plan"]["project"], "");
    assert_eq!(inbox["plan"]["label"], "try postgres 18");
}

#[test]
fn a_saved_todo_runs_as_an_agent_with_its_own_text() {
    let r =
        read(r#"{"kind": "agent", "todo": "t1", "project": null, "agent": "codex", "prompt": ""}"#);
    assert_eq!(r["plan"]["kind"], "agent");
    assert_eq!(r["plan"]["todo"], "t1");
    assert_eq!(r["plan"]["project"], "saas-app");
    assert_eq!(r["plan"]["agent"], "codex");
    assert_eq!(
        r["plan"]["prompt"],
        "Move billing emails to the queue\nSend receipts from the jobs queue."
    );
}

#[test]
fn a_phone_without_todos_neither_saves_nor_sees_them() {
    let older = ctx(TalkCan {
        todo: false,
        ..TalkCan::ALL
    });
    let r = read_reply(r#"{"kind": "todo", "prompt": "x"}"#, &older, now());
    assert_eq!(r["unsupported"], true);
    let text = instruction(&older, now());
    assert!(!text.contains("Saved to-dos"));
    assert!(text.contains("saving to-dos"));
    assert!(instruction(&ctx(TalkCan::ALL), now())
        .contains("- id \"t1\": \"Move billing emails to the queue\", in saas-app"));
}

#[test]
fn an_approved_todo_plan_is_checked_again() {
    let c = ctx(TalkCan::ALL);
    let now_ms = ms(2026, 11, 29, 14, 5);
    assert!(checked(
        &json!({ "kind": "todo", "project": "", "label": "x", "prompt": "" }),
        &c,
        now_ms
    )
    .is_ok());
    assert!(checked(
        &json!({ "kind": "todo", "project": "nope", "label": "x" }),
        &c,
        now_ms
    )
    .is_err());
    assert!(checked(
        &json!({ "kind": "todo", "label": " ", "prompt": "" }),
        &c,
        now_ms
    )
    .is_err());
}
