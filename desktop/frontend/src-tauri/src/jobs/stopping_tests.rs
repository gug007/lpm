use super::*;

fn start_run(key: &str) {
    active_runs().lock().unwrap().insert(key.into(), 42);
}

#[test]
fn a_run_shows_as_stopping_from_the_stop_until_it_is_gone() {
    let key = "test-stopping/shown";
    assert!(mark_inflight(key));
    assert!(!is_stopping(key));
    assert!(request_cancel(key));
    assert!(is_stopping(key));
    assert!(take_canceled(key), "the pipeline acts on it once");
    assert!(is_stopping(key), "and is still ending");
    clear_inflight(key);
    assert!(!is_stopping(key));
}

#[test]
fn a_stop_pressed_as_the_run_ends_doesnt_stop_the_next_one() {
    let key = "test-stopping/late";
    start_run(key);
    assert!(!take_canceled(key), "the run ended by itself");
    assert!(request_cancel(key), "Stop lands before it's off the list");
    clear_active(key);
    assert!(!is_cancel_requested(key));
    assert!(!is_stopping(key));
    assert!(!request_cancel(key), "nothing left to stop");

    assert!(mark_inflight(key));
    assert!(!is_cancel_requested(key), "the next run goes ahead");
    clear_inflight(key);
}

#[test]
fn a_stop_reaches_the_agent_a_pipeline_just_started() {
    let key = "test-stopping/handed-off";
    assert!(mark_inflight(key));
    assert!(request_cancel(key));
    start_run(key);
    clear_inflight(key);
    assert!(
        is_cancel_requested(key),
        "its watcher still has to act on it"
    );
    assert!(is_stopping(key));
    assert!(take_canceled(key));
    clear_active(key);
    assert!(!is_stopping(key));
}

#[test]
fn an_agent_gone_before_its_pipeline_leaves_the_stop_to_it() {
    let key = "test-stopping/quick";
    assert!(mark_inflight(key));
    start_run(key);
    clear_active(key);
    assert!(request_cancel(key));
    assert!(is_stopping(key));
    clear_inflight(key);
    assert!(!is_cancel_requested(key));
}

#[test]
fn stops_and_endings_at_once_never_leave_a_stop_behind() {
    let key = "test-stopping/race";
    for _ in 0..300 {
        start_run(key);
        let presser = std::thread::spawn(move || request_cancel(key));
        clear_active(key);
        presser.join().unwrap();
        assert!(!is_cancel_requested(key));
        assert!(!is_stopping(key));
    }
}

#[test]
fn stopping_one_project_leaves_the_others_going() {
    let (web, docs) = (
        state_key("test-web", "bump"),
        state_key("test-docs", "bump"),
    );
    start_run(&web);
    start_run(&docs);
    assert!(request_cancel(&web));
    assert!(is_stopping(&web) && !is_stopping(&docs));
    assert!(!is_cancel_requested(&docs));
    clear_active(&web);
    clear_active(&docs);
}
