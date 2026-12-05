use super::*;
use crate::agent_conversation::What;
use serde_json::json;

const FILE: &str = "/home/me/.claude/plans/a-plan.md";

fn plan_call() -> ToolCall {
    ToolCall::new(What::Other, "Proposing a plan", "")
}

fn named() -> PlanFile {
    let mut plan = PlanFile::default();
    plan.named(&json!({"type": "plan_mode", "planFilePath": FILE}));
    plan
}

fn write(plan: &mut PlanFile, name: &str, input: Value) {
    let mut call = ToolCall::new(What::Edit, "Writing", "");
    plan.started(name, "w", &input, &mut call);
}

fn put_up(plan: &mut PlanFile) -> ToolCall {
    let mut call = plan_call();
    plan.started("ExitPlanMode", "x", &json!({}), &mut call);
    call
}

#[test]
fn the_plan_put_up_is_what_the_turn_wrote_to_the_plan_file() {
    let mut plan = named();
    write(
        &mut plan,
        "Write",
        json!({"file_path": FILE, "content": "# Plan\n\n- [ ] one\n"}),
    );
    write(
        &mut plan,
        "Write",
        json!({"file_path": "/repo/src/x.js", "content": "not the plan"}),
    );
    assert_eq!(put_up(&mut plan).plan, "# Plan\n\n- [ ] one");
}

#[test]
fn edits_to_the_plan_file_are_followed() {
    let mut plan = named();
    write(
        &mut plan,
        "Write",
        json!({"file_path": FILE, "content": "- [ ] one\n- [ ] two\n"}),
    );
    write(
        &mut plan,
        "Edit",
        json!({"file_path": FILE, "old_string": "two", "new_string": "three"}),
    );
    write(
        &mut plan,
        "MultiEdit",
        json!({"file_path": FILE, "edits": [{"old_string": "one", "new_string": "first"}]}),
    );
    assert_eq!(put_up(&mut plan).plan, "- [ ] first\n- [ ] three");
}

#[test]
fn a_plan_written_before_what_was_read_is_read_from_its_file() {
    let dir = tempfile::TempDir::new().unwrap();
    let file = dir.path().join("p.md");
    std::fs::write(&file, "# Kept plan\n").unwrap();
    let mut plan = PlanFile::default();
    plan.named(&json!({"planFilePath": file.to_str().unwrap()}));
    write(
        &mut plan,
        "Edit",
        json!({"file_path": file.to_str().unwrap(), "old_string": "missing", "new_string": "x"}),
    );
    assert_eq!(put_up(&mut plan).plan, "# Kept plan");
}

#[test]
fn a_plan_in_the_call_stands_when_the_turn_wrote_none() {
    let mut plan = named();
    let mut call = plan_call();
    call.plan = "from the call".into();
    plan.started(
        "ExitPlanMode",
        "x",
        &json!({"plan": "from the call"}),
        &mut call,
    );
    assert_eq!(call.plan, "from the call");
}

#[test]
fn the_plan_written_alongside_the_call_wins_over_the_older_one_it_was_saved_with() {
    let mut plan = named();
    write(
        &mut plan,
        "Write",
        json!({"file_path": FILE, "content": "# Old plan"}),
    );
    put_up(&mut plan);
    write(
        &mut plan,
        "Write",
        json!({"file_path": FILE, "content": "# New plan"}),
    );
    let mut call = plan_call();
    call.plan = "# Old plan".into();
    plan.started(
        "ExitPlanMode",
        "y",
        &json!({"plan": "# Old plan"}),
        &mut call,
    );
    assert_eq!(call.plan, "# New plan");
}

#[test]
fn the_result_carries_the_plan_as_approved() {
    let mut plan = named();
    let mut call = put_up(&mut plan);
    assert_eq!(call.plan, "");
    plan.settled("other", Some(&json!({"plan": "not this one"})), &mut call);
    assert_eq!(call.plan, "");
    plan.settled(
        "x",
        Some(&json!({"plan": "# Approved\n", "filePath": FILE})),
        &mut call,
    );
    assert_eq!(call.plan, "# Approved");
}
