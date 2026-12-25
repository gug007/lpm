use super::*;

fn entry(at: u64, result: &str, copy: Option<&str>) -> HistoryEntry {
    HistoryEntry {
        at,
        result: result.into(),
        copy: copy.map(Into::into),
        ..HistoryEntry::default()
    }
}

fn reply(at: u64, follows: u64, copy: &str) -> HistoryEntry {
    HistoryEntry {
        question: Some("And the docs?".into()),
        follows: Some(follows),
        ..entry(at, COMPLETED, Some(copy))
    }
}

fn state(history: Vec<HistoryEntry>) -> JobState {
    JobState {
        history,
        ..JobState::default()
    }
}

#[test]
fn it_holds_since_the_run_that_made_the_copy_ended() {
    let st = state(vec![
        entry(10, COMPLETED, Some("shop-2")),
        entry(20, COMPLETED, Some("shop-2")),
        reply(30, 20, "shop-2"),
        entry(40, SKIPPED_PENDING_COPY, None),
    ]);
    assert_eq!(last_copy(&st), Some("shop-2"));
    assert_eq!(
        since(&st, "shop-2"),
        Some(20),
        "a name used again starts over, and a reply isn't the run"
    );
}

#[test]
fn a_run_off_the_end_of_the_history_leaves_the_oldest_reply() {
    let st = state(vec![reply(30, 20, "shop-2"), reply(50, 30, "shop-2")]);
    assert_eq!(since(&st, "shop-2"), Some(30));
}

#[test]
fn a_held_job_is_put_on_record_once() {
    let mut st = state(vec![entry(10, COMPLETED, Some("shop-2"))]);
    assert!(!on_record(&st));
    push_history(&mut st, 20, SKIPPED_PENDING_COPY, None);
    assert!(on_record(&st));
}

#[test]
fn a_row_says_so_when_nothing_is_held() {
    let mut row = json!({ "id": "bump" });
    set(&mut row, Vec::new());
    assert_eq!(row["holds"], json!([]));
}

#[test]
fn removing_a_copy_tells_the_jobs_it_held() {
    let jobs = BTreeMap::from([
        (
            "shop/bump".to_string(),
            state(vec![entry(10, COMPLETED, Some("shop-2"))]),
        ),
        (
            "shop/triage".to_string(),
            state(vec![
                entry(10, COMPLETED, Some("shop-2")),
                entry(20, COMPLETED, Some("shop-3")),
            ]),
        ),
        ("shop/quiet".to_string(), JobState::default()),
    ]);
    assert_eq!(held_by(&jobs, "shop-2"), ["shop/bump"]);
}

#[test]
fn an_issues_work_waits_for_no_other_issues_copy() {
    let on = |yaml: &str| resolve_schedule(&serde_norway::from_str(yaml).unwrap()).unwrap();
    assert!(!waits_for_copies(&on(
        "{ on: issueLabeled, labels: [agent] }"
    )));
    assert!(waits_for_copies(&on("{ on: ciFailed }")));
    assert!(waits_for_copies(&Schedule::Manual));
}
