use super::*;
use crate::status::MAIN_ASKER;

fn asked(question: &str) -> Asked {
    let rows = [question, " ❯ 1. Yes", "   2. No"];
    Asked::of(&crate::agent_dialog::parse(&rows, 60).expect("a question"))
}

fn waiting(value: &str, askers: Vec<Asker>, untold: bool) -> StatusEntry {
    StatusEntry {
        key: "claude_code_s1".into(),
        value: value.into(),
        askers,
        untold,
        ..Default::default()
    }
}

#[test]
fn the_screen_says_what_became_of_a_question() {
    let build = asked("Do you want to build?");
    let deploy = asked("Do you want to deploy?");
    assert_eq!(went(true, Some(&build), Some(&deploy)), Went::Next);
    assert_eq!(went(true, Some(&build), Some(&build)), Went::Nowhere);
    assert_eq!(went(true, None, Some(&build)), Went::Nowhere);
    assert_eq!(went(true, Some(&build), None), Went::Gone);
    assert_eq!(went(false, None, None), Went::Unseen);
}

#[test]
fn claudes_reminder_tells_of_a_question_nobody_was_told_of() {
    let reminder = waiting(STATUS_WAITING, Vec::new(), false);
    let color = vec![Asker::from(MAIN_ASKER)];
    let untold = waiting(STATUS_WAITING, color.clone(), true);
    assert!(reminds(&untold, &reminder));
    assert!(!reminds(
        &waiting(STATUS_WAITING, color.clone(), false),
        &reminder
    ));
    assert!(!reminds(&untold, &waiting(STATUS_WAITING, color, false)));
    assert!(!reminds(
        &untold,
        &waiting(STATUS_RUNNING, Vec::new(), false)
    ));
}

// Two helpers both asked to run `git status`: the second one's question read as the
// first still drawn, and nobody was told of it.
#[test]
fn the_same_question_from_another_asker_is_told_once_the_first_had_time_to_go() {
    let status = asked("Run git status?");
    assert!(!status.another(&status), "the screen can't tell them apart");
    assert!(
        !is_up(false, false, || true),
        "it can be the first, still drawn"
    );
    assert!(is_up(false, true, || true));
    assert!(!is_up(false, true, || false), "nothing is asked");
    assert!(is_up(true, false, || unreachable!()));
}
