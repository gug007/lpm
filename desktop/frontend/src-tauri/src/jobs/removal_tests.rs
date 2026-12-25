use super::*;

fn running() -> JobState {
    JobState {
        running: Some(RunningLock { started_at: 1_000 }),
        ..JobState::default()
    }
}

fn state(rows: Vec<(&str, JobState)>) -> BTreeMap<String, JobState> {
    rows.into_iter()
        .map(|(k, st)| (k.to_string(), st))
        .collect()
}

#[test]
fn copies_stay_while_the_jobs_own_run_is_going() {
    let jobs = state(vec![
        ("shop/sync", running()),
        ("shop/idle", JobState::default()),
    ]);
    assert_eq!(
        one_free(&jobs, "shop/sync").unwrap_err(),
        "This job is running — wait for it to finish."
    );
    assert!(one_free(&jobs, "shop/idle").is_ok());
    assert!(one_free(&jobs, "shop/never-ran").is_ok());
}

#[test]
fn a_shared_job_is_busy_while_it_runs_in_any_project() {
    let jobs = state(vec![
        ("api/sync", JobState::default()),
        ("shop/sync", running()),
        ("shop/other", running()),
    ]);
    assert_eq!(
        shared_free(&jobs, "sync", |_| false).unwrap_err(),
        "This job is running in shop — wait for it to finish."
    );
    assert!(
        shared_free(&jobs, "sync", |place| place == "shop").is_ok(),
        "shop's own job by that id isn't the one being removed"
    );
    assert!(shared_free(&jobs, "gone", |_| false).is_ok());
}

#[test]
fn removing_a_job_stops_its_run_and_nothing_else() {
    let key = "test-removal/going";
    assert!(mark_inflight(key));
    assert!(end_run(key));
    assert!(is_cancel_requested(key));
    assert!(take_canceled(key));
    clear_inflight(key);

    assert!(!end_run(key));
    assert!(
        !is_cancel_requested(key),
        "an idle job's next run isn't stopped"
    );
}
