use super::super::dedup_status_pushes;
use super::*;
use crate::status::{Asker, StatusStore, STATUS_WAITING};
use serde_json::json;

const SIZE: (u16, u16) = (80, 24);

/// `hub` shows Claude Code 2.1.358 asking to run `command`; returns its id.
fn asks(hub: &RemoteHub, terminal: &str, command: &str) -> String {
    let solid = "─".repeat(80);
    let dashed = "╌".repeat(80);
    let rows = [
        solid.as_str(),
        " Bash command",
        " Clean the build output",
        dashed.as_str(),
        command,
        dashed.as_str(),
        " Do you want to proceed?",
        " ❯ 1. Yes",
        "   2. No",
        " esc to cancel · tab to amend",
    ];
    hub.ring_push(
        terminal,
        &format!("\x1b[2J\x1b[H{}", rows.join("\r\n")),
        SIZE,
    );
    let dialog = dialog::on_screen(hub, terminal).expect("a command to approve");
    agent_dialog::fingerprint(&dialog)
}

// Deny on an alert about a command that was answered at the Mac meanwhile turned
// down whatever the agent asked next.
#[test]
fn deny_goes_only_to_the_question_it_names() {
    let hub = RemoteHub::default();
    let first = asks(&hub, "term-1", " npm run clean");
    assert_eq!(may_deny(&hub, "term-1", &first, 100), Ok(()));

    let second = asks(&hub, "term-1", " npm run deploy");
    assert_ne!(first, second);
    assert_eq!(may_deny(&hub, "term-1", &first, 100), Err(CHANGED.into()));

    hub.ring_push("term-1", "\x1b[2J\x1b[H> ", SIZE);
    let gone = may_deny(&hub, "term-1", &second, 100).unwrap_err();
    assert!(gone.contains("isn't on the screen any more"), "{gone}");
}

#[test]
fn an_older_phones_deny_is_refused_once_another_question_is_up() {
    let hub = RemoteHub::default();
    let first = asks(&hub, "older", " npm run clean");
    assert_eq!(
        may_deny(&hub, "older", "", 100),
        Ok(()),
        "no alert is known"
    );
    note("older", 100, &json!({ "id": first }));
    assert_eq!(may_deny(&hub, "older", "", 100), Ok(()));

    asks(&hub, "older", " npm run deploy");
    assert_eq!(may_deny(&hub, "older", "", 100), Err(CHANGED.into()));
    assert_eq!(may_deny(&hub, "older", "", 200), Ok(()), "of another wait");
    hub.ring_push("older", "\x1b[2J\x1b[H> ", SIZE);
    assert_eq!(
        may_deny(&hub, "older", "", 100),
        Ok(()),
        "nothing to tell by"
    );
}

/// The alerts phones get for what `store` says now.
fn alerts(
    pushed: &mut HashMap<(String, String), (String, i64)>,
    store: &StatusStore,
) -> Vec<(String, String, i64)> {
    let entries = store.list("storefront");
    let plain: Vec<_> = entries
        .iter()
        .map(|e| (e.key.clone(), e.value.clone(), e.timestamp))
        .collect();
    forget_answered(pushed, "storefront", &entries);
    dedup_status_pushes(pushed, "storefront", &plain).0
}

// Two questions waited one behind the other: the phone's alert went on showing
// the first after it was answered, and nothing told of the second.
#[test]
fn the_second_of_two_waiting_questions_alerts_once() {
    let store = StatusStore::new();
    let color = Asker {
        form: true,
        ..Asker::from("main")
    };
    store.set(
        "storefront",
        StatusEntry {
            key: "claude_code_s1".into(),
            value: STATUS_WAITING.into(),
            timestamp: 100,
            pane_id: "term-1".into(),
            askers: vec!["a7".into(), color],
            ..Default::default()
        },
    );
    let mut pushed = HashMap::new();
    assert_eq!(alerts(&mut pushed, &store).len(), 1);
    assert!(alerts(&mut pushed, &store).is_empty());

    let first = store.get("storefront", "claude_code_s1").unwrap();
    let next = store.next_in_line("storefront", &first, false).unwrap();
    assert!(alerts(&mut pushed, &store).is_empty(), "not seen yet");
    let told = store.ask_anew("storefront", &next).unwrap();
    let second = alerts(&mut pushed, &store);
    assert_eq!(second.len(), 1);
    assert_eq!(second[0].2, told.timestamp);
    assert!(alerts(&mut pushed, &store).is_empty());
}
