use super::*;

fn state(history: Value) -> JobState {
    serde_json::from_value(json!({ "history": history })).unwrap()
}

#[test]
fn a_leftover_copy_skips_the_run_and_leaves_it_due() {
    let st = state(json!([{ "at": 1, "result": FOUND_WORK, "copy": "web-copy" }]));
    let held = outcome(&st, Some("web-copy".into())).unwrap();
    assert_eq!((held.result, held.advance), (SKIPPED_PENDING_COPY, false));
    assert!(held.note.unwrap().contains("web-copy"));
}

#[test]
fn a_copy_that_is_gone_holds_nothing_up() {
    let st = state(json!([{ "at": 1, "result": FOUND_WORK, "copy": "no-such-copy-7f3a" }]));
    assert_eq!(leftover_copy(&st), None);
    assert!(outcome(&st, None).is_none());
}

#[test]
fn an_open_question_comes_before_the_copy_and_uses_the_turn_up() {
    let request = json!({ "questions": [{ "type": "confirm", "text": "Deploy?" }] });
    let ask = askform::Ask::new(1, askform::parse_request(&request).unwrap(), false);
    let mut st = state(json!([{ "at": 1, "result": FOUND_WORK, "copy": "web-copy" }]));
    st.history[0].asks.push(ask);
    let held = outcome(&st, Some("web-copy".into())).unwrap();
    assert_eq!((held.result, held.advance), (SKIPPED_OVERLAP, true));
}
