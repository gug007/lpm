use super::*;
use serde_json::json;

fn wait(project: &str, action: &str, target: &str) -> Wait {
    Wait {
        project: project.into(),
        action: action.into(),
        action_label: "🚀 Release".into(),
        on: "ciPassed".into(),
        target: target.into(),
        label: format!("CI passes on {target}"),
        chip: "after CI".into(),
        now: String::new(),
        input_values: HashMap::from([("bump".to_string(), "patch".to_string())]),
        armed_at: 0,
        state: Value::Null,
    }
}

#[test]
fn a_new_wait_for_the_same_action_takes_the_old_ones_place() {
    let mut list = Vec::new();
    put(&mut list, wait("lpm", "release", "main"), 10).unwrap();
    put(&mut list, wait("lpm", "deploy", "main"), 11).unwrap();
    put(&mut list, wait("lpm", "release", "next"), 12).unwrap();
    assert_eq!(list.len(), 2);
    assert_eq!(list[0].target, "next");
    assert_eq!(list[0].armed_at, 12);
}

#[test]
fn an_armed_time_given_is_kept() {
    let mut list = Vec::new();
    let mut w = wait("lpm", "release", "main");
    w.armed_at = 5;
    put(&mut list, w, 99).unwrap();
    assert_eq!(list[0].armed_at, 5);
}

#[test]
fn a_wait_needs_a_target_and_a_known_event() {
    let mut list = Vec::new();
    assert!(put(&mut list, wait("lpm", "release", ""), 1).is_err());
    let mut w = wait("lpm", "release", "main");
    w.on = "tagPushed".into();
    assert!(put(&mut list, w, 1).is_err());
    assert!(list.is_empty());
}

#[test]
fn a_reading_changes_only_the_wait_it_names_and_says_whether_it_did() {
    let mut list = vec![
        wait("lpm", "release", "main"),
        wait("web", "release", "main"),
    ];
    assert!(note(
        &mut list,
        "lpm",
        "release",
        "2 of 6 checks done".into(),
        json!({ "seenPending": true })
    ));
    assert!(!note(
        &mut list,
        "lpm",
        "release",
        "2 of 6 checks done".into(),
        json!({ "seenPending": true })
    ));
    assert!(!note(&mut list, "lpm", "gone", "x".into(), Value::Null));
    assert_eq!(list[0].now, "2 of 6 checks done");
    assert_eq!(list[1].now, "");
}

#[test]
fn taking_a_wait_ends_it_once() {
    let mut list = vec![wait("lpm", "release", "main")];
    assert_eq!(
        remove(&mut list, "lpm", "release").map(|w| w.target),
        Some("main".into())
    );
    assert!(remove(&mut list, "lpm", "release").is_none());
}

#[test]
fn reads_the_frontends_camel_case_shape() {
    let w: Wait = serde_json::from_value(json!({
        "project": "lpm", "action": "release", "on": "agentFinished", "target": "pty-3",
        "label": "Claude Code finishes in Fix tests", "chip": "after Claude",
        "inputValues": { "bump": "minor" }
    }))
    .unwrap();
    assert_eq!(
        w.input_values.get("bump").map(String::as_str),
        Some("minor")
    );
    assert_eq!(w.armed_at, 0);
    let back = serde_json::to_value(&w).unwrap();
    assert_eq!(back["inputValues"]["bump"], "minor");
    assert_eq!(back["actionLabel"], "");
}
