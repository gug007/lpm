use super::*;
use crate::agent_conversation::Body;
use serde_json::json;

fn item(id: &str, at: Option<i64>) -> Item {
    Item {
        id: id.into(),
        at,
        body: Body::Text {
            text: id.into(),
            media: Vec::new(),
        },
    }
}

fn ids(items: &[Item]) -> Vec<&str> {
    items.iter().map(|item| item.id.as_str()).collect()
}

fn fork_of(session_id: &str) -> Option<(String, i64)> {
    FORKS
        .lock()
        .unwrap()
        .get(session_id)
        .map(|fork| (fork.from.clone(), fork.at))
}

#[test]
fn a_fork_holds_what_was_said_before_it_branched() {
    let items = [
        item("a", Some(10)),
        item("b", None),
        item("c", Some(20)),
        item("d", Some(30)),
    ];
    assert_eq!(ids(before(&items, 20)), ["a", "b", "c"]);
    assert_eq!(ids(before(&items, 5)), Vec::<&str>::new());
    assert_eq!(ids(before(&items, 99)), ["a", "b", "c", "d"]);
}

#[test]
fn a_fork_keeps_when_it_branched() {
    forked("fork-kept", "parent-kept");
    let (from, at) = fork_of("fork-kept").unwrap();
    assert_eq!(from, "parent-kept");
    forked("fork-kept", "parent-kept");
    assert_eq!(fork_of("fork-kept").unwrap().1, at);
}

#[test]
fn only_a_claude_fork_of_another_session_is_noted() {
    note_tab(&json!({ "provider": "claude", "sessionId": "fork-tab", "forkedFrom": "parent-tab" }));
    assert_eq!(fork_of("fork-tab").unwrap().0, "parent-tab");
    note_tab(&json!({ "provider": "codex", "sessionId": "fork-codex", "forkedFrom": "parent" }));
    note_tab(&json!({ "provider": "claude", "sessionId": "fork-plain" }));
    forked("fork-self", "fork-self");
    forked("fork-bad", "../parent");
    for id in ["fork-codex", "fork-plain", "fork-self", "fork-bad"] {
        assert!(fork_of(id).is_none(), "{id}");
    }
}
