use super::*;
use crate::status::{MAIN_ASKER, STATUS_RUNNING};

const P: &str = "storefront";
const KEY: &str = "claude_code_s1";

fn form(id: &str) -> Asker {
    Asker {
        form: true,
        ..id.into()
    }
}

fn asked(askers: Vec<Asker>) -> (StatusStore, StatusEntry) {
    let store = StatusStore::new();
    let mut entry = StatusEntry {
        key: KEY.into(),
        value: STATUS_WAITING.into(),
        timestamp: 1_000,
        pane_id: "term-1".into(),
        ..Default::default()
    };
    entry.wait_for(askers);
    entry.untold = false;
    store.set(P, entry);
    let seen = store.get(P, KEY).unwrap();
    (store, seen)
}

// A sub-agent asks to run a command, the main thread asks which color. While the
// command was on screen the wait counted as the color's form too, so its answer
// was taken for one step of that form and the wait never moved on.
#[test]
fn the_question_on_screen_says_what_kind_the_wait_is() {
    let (store, seen) = asked(vec!["a7".into(), form(MAIN_ASKER)]);
    assert!(!seen.form, "the command is no form");
    let next = store.next_in_line(P, &seen, false).unwrap();
    assert!(next.form, "the color is");
    assert_eq!(next.askers, [form(MAIN_ASKER)]);
}

#[test]
fn the_second_question_is_a_wait_of_its_own_told_once() {
    let (store, seen) = asked(vec!["a7".into(), form(MAIN_ASKER)]);
    let next = store.next_in_line(P, &seen, false).unwrap();
    assert!(next.untold);
    assert_eq!(next.timestamp, seen.timestamp, "not told until it is seen");
    assert!(!next.same_question(&seen));

    let told = store.ask_anew(P, &next).unwrap();
    assert!(told.timestamp > seen.timestamp);
    assert!(told.follows && !told.untold);
    assert!(store.ask_anew(P, &next).is_none(), "told already");
    assert!(store.next_in_line(P, &seen, false).is_none());
}

#[test]
fn nothing_is_next_behind_the_last_question() {
    let (store, seen) = asked(vec![MAIN_ASKER.into()]);
    assert!(store.next_in_line(P, &seen, false).is_none());
    assert_eq!(store.get(P, KEY).unwrap().askers, seen.askers);
}

#[test]
fn a_question_that_joins_the_line_is_no_news() {
    let (_, mut seen) = asked(vec!["a7".into()]);
    assert!(!seen.wait_for(vec!["a7".into(), form(MAIN_ASKER)]));
    assert!(!seen.untold && !seen.form);
    assert!(seen.wait_for(vec![form(MAIN_ASKER)]));
    assert!(seen.untold && seen.form);
}

#[test]
fn a_wait_nobody_claimed_is_not_taken_over_by_who_did() {
    let (_, mut seen) = asked(Vec::new());
    assert!(!seen.wait_for(vec![MAIN_ASKER.into()]));
    assert!(!seen.untold);
}

#[test]
fn an_asker_that_was_stopped_asks_nothing_else() {
    let (store, seen) = asked(vec![MAIN_ASKER.into(), form(MAIN_ASKER), "a7".into()]);
    let next = store.next_in_line(P, &seen, true).unwrap();
    assert_eq!(next.askers, [Asker::from("a7")]);

    let (store, seen) = asked(vec![MAIN_ASKER.into(), form(MAIN_ASKER)]);
    assert!(store.next_in_line(P, &seen, true).is_none());
}

#[test]
fn an_agent_back_at_work_waits_for_nothing() {
    let (store, seen) = asked(vec!["a7".into(), MAIN_ASKER.into()]);
    let working = StatusEntry {
        value: STATUS_RUNNING.into(),
        timestamp: 2_000,
        askers: Vec::new(),
        ..seen.clone()
    };
    store.set(P, working);
    assert!(store.next_in_line(P, &seen, false).is_none());
    assert!(store.ask_anew(P, &seen).is_none());
}
