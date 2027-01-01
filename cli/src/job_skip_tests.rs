use super::*;

#[test]
fn skipping_says_which_run_and_how_to_take_it_back() {
    assert_eq!(
        note("bump", "in web", Some(7_200), 0),
        "automation bump in web skips its next run, due in 2h; `lpm automations unskip bump` puts it back"
    );
    assert!(note("bump", "in web", Some(5), 5).contains("next run, due now;"));
}

#[test]
fn the_list_names_the_run_left_out_while_its_ahead() {
    let next = |job: Value| next_cell(&job, "in 1d".into(), 100);
    assert_eq!(next(json!({})), "in 1d");
    assert_eq!(next(json!({ "skips": 100 + 7_200 })), "in 1d, skips in 2h");
    assert_eq!(next(json!({ "skips": 50 })), "in 1d");
}
