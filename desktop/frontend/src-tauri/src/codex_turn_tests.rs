use super::*;

fn window(kinds: &[&str]) -> String {
    let record = |payload: &str| {
        format!(r#"{{"timestamp":"2026-11-23T10:00:00Z","payload":{payload}}}"#) + "\n"
    };
    kinds.iter().map(|payload| record(payload)).collect()
}

const STARTED: &str = r#"{"type":"task_started","turn_id":"t"}"#;
const ENDED: &str = r#"{"type":"task_complete","turn_id":"t"}"#;
const FAILED: &str =
    r#"{"type":"task_complete","turn_id":"t","error":{"message":"You've hit your usage limit."}}"#;
const COUNTED: &str = r#"{"type":"token_count"}"#;

#[test]
fn a_turn_that_ended_on_an_error_has_failed() {
    let at = failed_at(&window(&[STARTED, FAILED, COUNTED]));
    assert!(matches!(at, Some(Some(_))));
}

#[test]
fn a_turn_that_ended_well_or_goes_on_has_not() {
    assert_eq!(failed_at(&window(&[STARTED, ENDED])), Some(None));
    assert_eq!(failed_at(&window(&[FAILED, STARTED, COUNTED])), Some(None));
}

#[test]
fn a_window_without_the_turn_s_start_or_end_says_nothing() {
    assert_eq!(failed_at(&window(&[COUNTED])), None);
}
