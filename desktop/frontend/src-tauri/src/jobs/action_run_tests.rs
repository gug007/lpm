use super::*;

#[test]
fn an_action_is_recorded_the_way_it_ended() {
    assert_eq!(
        how_it_went(Ok(()), false, "built\n"),
        (COMPLETED, Some("built".into()))
    );
    assert_eq!(how_it_went(Ok(()), false, " \n"), (COMPLETED, None));
    assert_eq!(
        how_it_went(Err("exit status 3: broken".into()), false, "broken\n"),
        (ERROR, Some("broken".into()))
    );
}

#[test]
fn a_failure_that_printed_nothing_says_why() {
    assert_eq!(
        how_it_went(Err("exit status 3".into()), false, ""),
        (ERROR, Some("exit status 3".into()))
    );
}

#[test]
fn a_stopped_action_is_no_failure() {
    let stopped = (CANCELED, Some("half".to_string()));
    assert_eq!(
        how_it_went(Err(actions::CANCELLED_ERR.into()), false, "half\n"),
        stopped
    );
    assert_eq!(
        how_it_went(Err("signal: killed".into()), true, "half\n"),
        stopped
    );
}

#[test]
fn an_action_keeps_its_job_running_but_takes_no_seat() {
    let key = "action-run-test/job";
    active_runs().lock().unwrap().insert(key.into(), 42);
    assert!(is_under_way(key));
    assert!(!follows(key));
    followed()
        .lock()
        .unwrap()
        .insert(key.into(), new_run_id(42));
    assert!(follows(key));
    assert_eq!(running_since(key), Some(42));
    assert!(!seated(key));
    followed().lock().unwrap().remove(key);
    assert!(seated(key));
    active_runs().lock().unwrap().remove(key);
}

#[test]
fn two_actions_of_one_second_get_their_own_ids() {
    assert_ne!(new_run_id(42), new_run_id(42));
}

#[test]
fn a_run_lpm_quit_on_is_not_taken_for_a_live_one() {
    let left = under_way_entry(42, Some("shop-copy".into()), None);
    assert!(!orphan_alive(&left));
    let entry = orphan_entry(&left, "", false, false, None, 50, None);
    assert_eq!(entry.result, ERROR);
    assert_eq!(entry.copy.as_deref(), Some("shop-copy"));
    assert_eq!(
        entry.output.as_deref(),
        Some("The app closed before this run finished.")
    );
}
