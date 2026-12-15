use super::tests::{agents, ctx, ms, now};
use super::*;
use serde_json::json;

fn agents_with_models() -> Vec<TalkAgent> {
    let mut list = agents();
    list[0].models = vec![
        TalkModel {
            value: String::new(),
            label: "Default".into(),
            efforts: vec![TalkOption {
                value: "high".into(),
                label: "High".into(),
            }],
        },
        TalkModel {
            value: "opus".into(),
            label: "Opus".into(),
            efforts: vec![
                TalkOption {
                    value: "high".into(),
                    label: "High".into(),
                },
                TalkOption {
                    value: "max".into(),
                    label: "Max".into(),
                },
            ],
        },
    ];
    list
}

fn full() -> TalkContext {
    TalkContext {
        agents: agents_with_models(),
        ..ctx(TalkCan::ALL)
    }
}

#[test]
fn one_sentence_makes_several_plans_in_order() {
    let raw = r#"{"kind": "parts", "parts": [
        {"kind": "steps", "steps": [{"do": "restart", "project": "saas-app", "services": ["web"]}]},
        {"kind": "agent", "project": null, "candidates": ["glimpse", "glimpse-api"], "where": "worktree", "agent": "claude", "prompt": "fix the flaky test", "label": "flaky test"}
    ]}"#;
    let r = read_reply(raw, &full(), now());
    assert_eq!(r["ok"], true, "{r}");
    assert_eq!(r["plan"]["kind"], "parts");
    assert_eq!(r["plan"]["parts"][0]["kind"], "steps");
    assert_eq!(r["plan"]["parts"][1]["where"], "worktree");
    assert_eq!(
        r["plan"]["parts"][1]["candidates"],
        json!(["glimpse", "glimpse-api"])
    );
    assert_eq!(r["candidates"], json!([]));
}

#[test]
fn a_plan_of_one_part_is_that_plan_and_too_many_are_refused() {
    let one = r#"{"kind": "parts", "parts": [{"kind": "agent", "project": null, "candidates": ["glimpse"], "agent": "claude", "prompt": "x"}]}"#;
    let r = read_reply(one, &full(), now());
    assert_eq!(r["plan"]["kind"], "agent");
    assert_eq!(r["candidates"], json!(["glimpse"]));
    assert!(r["plan"].get("candidates").is_none());
    let part = r#"{"kind": "todo", "title": "x", "prompt": "x"}"#;
    let five = format!(r#"{{"kind": "parts", "parts": [{part}, {part}, {part}, {part}, {part}]}}"#);
    assert_eq!(read_reply(&five, &full(), now())["unsupported"], true);
    let nested =
        format!(r#"{{"kind": "parts", "parts": [{part}, {{"kind": "parts", "parts": []}}]}}"#);
    assert_eq!(read_reply(&nested, &full(), now())["unsupported"], true);
    let older = TalkContext {
        can: TalkCan {
            parts: false,
            ..TalkCan::ALL
        },
        ..full()
    };
    let two = format!(r#"{{"kind": "parts", "parts": [{part}, {part}]}}"#);
    assert_eq!(read_reply(&two, &older, now())["unsupported"], true);
}

#[test]
fn a_named_model_and_level_are_kept_when_the_agent_offers_them() {
    let raw = r#"{"project": "glimpse", "agent": "claude", "model": "Opus", "effort": "max", "prompt": "x"}"#;
    let r = read_reply(raw, &full(), now());
    assert_eq!(r["plan"]["model"], "opus");
    assert_eq!(r["plan"]["effort"], "max");
    let unknown = r#"{"project": "glimpse", "agent": "claude", "model": "gpt-9", "effort": "max", "prompt": "x"}"#;
    let r = read_reply(unknown, &full(), now());
    assert!(r["plan"].get("model").is_none());
    assert!(
        r["plan"].get("effort").is_none(),
        "Default doesn't take max"
    );
    let older = TalkContext {
        can: TalkCan {
            model: false,
            ..TalkCan::ALL
        },
        ..full()
    };
    assert!(read_reply(raw, &older, now())["plan"]
        .get("model")
        .is_none());
}

#[test]
fn a_to_do_waits_for_a_later_day() {
    let raw = r#"{"kind": "todo", "project": "saas-app", "title": "Bump the SDK", "prompt": "bump the SDK", "day": "2026-11-30"}"#;
    let r = read_reply(raw, &full(), now());
    assert_eq!(r["plan"]["nextOn"], "2026-11-30");
    let today = raw.replace("2026-11-30", "2026-11-29");
    assert!(read_reply(&today, &full(), now())["plan"]
        .get("nextOn")
        .is_none());
}

#[test]
fn a_question_is_passed_on_to_be_answered() {
    let raw = r#"{"kind": "question", "about": "agents", "project": "saas-app", "tab": "k1"}"#;
    let r = read_reply(raw, &full(), now());
    assert_eq!(
        r["question"],
        json!({ "about": "agents", "project": "saas-app", "tab": "k1" })
    );
    let older = TalkContext {
        can: TalkCan::default(),
        ..full()
    };
    assert_eq!(read_reply(raw, &older, now())["unsupported"], true);
}

#[test]
fn the_instruction_says_what_is_on_screen_and_what_is_changed() {
    let mut c = full();
    c.focus = TalkFocus {
        project: "saas-app".into(),
        tab: "k1".into(),
    };
    c.current = Some(TalkPlan {
        project: "glimpse".into(),
        agent: "claude".into(),
        prompt: "fix it".into(),
        ..TalkPlan::default()
    });
    let text = instruction(&c, now());
    assert!(text.contains("On screen now: the project saas-app."));
    assert!(text.contains("the agent tab key \"k1\""));
    assert!(text.contains("The request changes this plan"));
    assert!(text.contains("\"prompt\":\"fix it\""));
    assert!(text.contains("Models: opus (Opus)"));
    assert!(text.contains("Effort levels: high (High), max (Max)"));
    let bare = instruction(&ctx(TalkCan::default()), now());
    assert!(!bare.contains("On screen now"));
    assert!(!bare.contains("\"parts\""));
    assert!(bare.contains("several things at once"));
}

#[test]
fn a_phone_plan_of_several_is_checked_part_by_part() {
    let c = full();
    let now_ms = ms(2026, 11, 29, 14, 5);
    let agent = json!({ "kind": "agent", "project": "glimpse", "agent": "claude", "prompt": "x", "model": "opus", "effort": "max" });
    let todo = json!({ "kind": "todo", "label": "x", "nextOn": "2026-12-01" });
    let plan = json!({ "kind": "parts", "parts": [agent, todo] });
    assert!(checked(&plan, &c, now_ms).is_ok());
    let mut bad_effort = plan.clone();
    bad_effort["parts"][0]["effort"] = json!("ultra");
    assert!(checked(&bad_effort, &c, now_ms).is_err());
    let mut bad_day = plan.clone();
    bad_day["parts"][1]["nextOn"] = json!("monday");
    assert!(checked(&bad_day, &c, now_ms).is_err());
    let alone = json!({ "kind": "parts", "parts": [plan["parts"][0].clone()] });
    assert!(checked(&alone, &c, now_ms).is_err());
    let nested = json!({ "kind": "parts", "parts": [plan.clone(), plan["parts"][1].clone()] });
    assert!(checked(&nested, &c, now_ms).is_err());
}
