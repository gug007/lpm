use super::*;

fn entry(at: u64, result: &str) -> HistoryEntry {
    HistoryEntry {
        at,
        result: result.to_string(),
        ..HistoryEntry::default()
    }
}

#[test]
fn a_job_only_anchored_by_the_scheduler_never_ran() {
    let st = JobState {
        last_run_at: Some(1_000),
        since: Some(1_000),
        ..JobState::default()
    };
    assert_eq!(last_ran_at(&st), None);
    assert!(recent_runs(&st).is_empty());
}

#[test]
fn a_run_counts_from_its_start_and_skips_and_replies_dont_count() {
    let mut run = entry(1_300, COMPLETED);
    run.duration_secs = Some(100);
    run.verified = Some(false);
    let mut reply = entry(2_000, COMPLETED);
    reply.question = Some("And the ports?".into());
    let st = JobState {
        last_run_at: Some(5_000),
        history: vec![
            entry(900, NOTHING_TO_DO),
            run,
            reply,
            entry(3_000, SKIPPED_CAPACITY),
        ],
        ..JobState::default()
    };
    assert_eq!(last_ran_at(&st), Some(1_200));
    assert_eq!(
        recent_runs(&st),
        vec![
            json!({ "at": 900, "result": NOTHING_TO_DO, "unread": 0 }),
            json!({ "at": 1_200, "result": COMPLETED, "unread": 1, "verified": false }),
        ]
    );
}

#[test]
fn a_run_is_unread_for_what_it_and_its_replies_said_since_it_was_read() {
    let mut reply = entry(4_000, COMPLETED);
    reply.question = Some("And the ports?".into());
    reply.follows = Some(1_000);
    let mut st = JobState {
        history: vec![
            entry(1_000, COMPLETED),
            entry(2_000, COMPLETED),
            entry(3_000, NOTHING_TO_DO),
            reply,
        ],
        ..JobState::default()
    };
    let unread = |st: &JobState| -> Vec<u64> {
        recent_runs(st)
            .iter()
            .map(|r| r["unread"].as_u64().unwrap())
            .collect()
    };
    assert_eq!(unread(&st), vec![2, 1, 0]);
    st.seen_at = Some(1_000);
    assert_eq!(unread(&st), vec![1, 1, 0]);
    st.seen_at = Some(2_000);
    assert_eq!(unread(&st), vec![1, 0, 0]);
    st.seen_at = Some(4_000);
    assert_eq!(unread(&st), vec![0, 0, 0]);
}

#[test]
fn a_row_says_how_the_last_runs_check_went_only_when_it_had_one() {
    let mut row = json!({});
    set_last_check(&mut row, None);
    set_last_check(&mut row, Some(&entry(10, COMPLETED)));
    assert_eq!(row, json!({}));
    let mut failed = entry(10, COMPLETED);
    failed.verified = Some(false);
    set_last_check(&mut row, Some(&failed));
    assert_eq!(row, json!({ "lastVerified": false }));
    failed.verify_command = Some("npm test".into());
    set_last_check(&mut row, Some(&failed));
    assert_eq!(row["lastVerifyCommand"], json!("npm test"));
}

#[test]
fn runs_are_known_from_the_first_sighting_or_the_oldest_kept_entry() {
    let mut st = JobState {
        since: Some(500),
        history: vec![entry(600, COMPLETED)],
        ..JobState::default()
    };
    assert_eq!(runs_known_since(&st), Some(500));
    st.history = (0..HISTORY_CAP as u64)
        .map(|i| entry(1_000 + i, COMPLETED))
        .collect();
    assert_eq!(runs_known_since(&st), Some(1_000));
    st.since = None;
    st.history.truncate(3);
    assert_eq!(runs_known_since(&st), None);
}

#[test]
fn a_history_entry_says_how_its_checks_went() {
    let mut failed = entry(10, COMPLETED);
    failed.verified = Some(false);
    failed.verify_output = Some("3 tests failed".into());
    failed.verify_command = Some("npm test".into());
    failed.verify_exit_code = Some(1);
    let o = history_json(&failed, 0);
    assert_eq!(o["verified"], json!(false));
    assert_eq!(o["verifyOutput"], json!("3 tests failed"));
    assert_eq!(o["verifyCommand"], json!("npm test"));
    assert_eq!(o["verifyExitCode"], json!(1));
    let plain = history_json(&entry(10, COMPLETED), 0);
    for key in [
        "verified",
        "verifyOutput",
        "verifyCommand",
        "verifyExitCode",
    ] {
        assert!(plain.get(key).is_none(), "{key}");
    }
}

#[test]
fn a_history_entry_keeps_its_folder_to_itself_and_counts_only_repeats() {
    let mut one = entry(10, COMPLETED);
    one.ran_in = Some("other".into());
    one.count = Some(1);
    let o = history_json(&one, 0);
    assert!(o.get("ranIn").is_none() && o.get("count").is_none());
    let mut quiet = entry(10, NOTHING_TO_DO);
    quiet.count = Some(3);
    assert_eq!(history_json(&quiet, 0)["count"], json!(3));
}

#[test]
fn a_quiet_check_is_said_on_the_row_and_kept_across_a_restart() {
    let st: JobState = serde_json::from_value(json!({ "quietAt": 4_000 })).unwrap();
    assert_eq!(json!(st)["quietAt"], json!(4_000));
    let mut row = json!({});
    set_quiet(&mut row, st.quiet_at);
    assert_eq!(row, json!({ "quietAt": 4_000 }));
    let mut row = json!({});
    set_quiet(&mut row, None);
    assert_eq!(row, json!({}));
}

#[test]
fn a_shared_job_names_the_projects_with_something_new() {
    let mut row = json!({});
    set_unread_in(&mut row, vec![("web".into(), 2), ("api".into(), 0)]);
    assert_eq!(row["unreadIn"], json!([{ "project": "web", "count": 2 }]));
    set_unread_in(&mut row, vec![("web".into(), 0)]);
    assert_eq!(row["unreadIn"], json!([]));
}
