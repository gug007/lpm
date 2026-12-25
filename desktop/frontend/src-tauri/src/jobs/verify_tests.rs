use super::*;
use std::time::Instant;

fn check(key: &str, cmd: &str) -> Verdict {
    let root = std::env::temp_dir().to_string_lossy().into_owned();
    run(key, &root, cmd, &[], &AgentEnv::default())
}

#[test]
fn the_checks_pass_or_fail_and_keep_what_they_said() {
    let passed = check("test-verify/pass", "echo fine");
    assert_eq!((passed.passed, passed.code), (Some(true), Some(0)));
    assert!(passed.said.unwrap().contains("fine"));
    let failed = check("test-verify/fail", "echo broken; exit 3");
    assert_eq!((failed.passed, failed.stopped), (Some(false), false));
    assert_eq!(failed.code, Some(3));
    assert!(failed.said.unwrap().contains("broken"));
}

#[test]
fn a_check_that_never_ended_by_itself_says_so_and_has_no_exit_code() {
    let root = std::env::temp_dir().to_string_lossy().into_owned();
    let slow = run_within(
        // Starting the login shell counts too, and takes seconds on a busy computer.
        Duration::from_secs(9),
        "test-verify/slow",
        &root,
        "echo halfway; sleep 30",
        &[],
        &AgentEnv::default(),
    );
    assert_eq!((slow.passed, slow.code), (Some(false), None));
    assert_eq!(
        slow.said.as_deref(),
        Some("The check was stopped after 9s, before it finished.\n\nhalfway")
    );
    let nowhere = run(
        "test-verify/nowhere",
        "/no/such/folder",
        "true",
        &[],
        &AgentEnv::default(),
    );
    assert_eq!((nowhere.passed, nowhere.code), (Some(false), None));
    assert!(nowhere
        .said
        .unwrap()
        .starts_with("The check couldn't start"));
}

#[test]
fn what_a_check_printed_loses_its_colours() {
    let said = check(
        "test-verify/colours",
        "printf '\\033[31mFAIL\\033[0m a.test\\n'; exit 1",
    )
    .said;
    assert_eq!(said.as_deref(), Some("FAIL a.test"));
}

#[test]
fn the_job_runs_until_its_checks_end_and_stop_ends_them() {
    let key = "test-verify/stop";
    active_runs().lock().unwrap().insert(key.into(), 42);
    let checks = std::thread::spawn(move || check(key, "sleep 30"));
    std::thread::sleep(Duration::from_millis(300));
    assert_eq!(running_since(key), Some(42), "the run's own start is kept");
    let asked = Instant::now();
    assert!(request_cancel(key));
    let verdict = checks.join().unwrap();
    assert!(asked.elapsed() < Duration::from_secs(5));
    assert_eq!((verdict.passed, verdict.stopped), (None, true));
    assert_eq!(running_since(key), None);
    assert!(!is_cancel_requested(key), "the next run isn't stopped too");
}

#[test]
fn only_finished_work_is_checked() {
    let key = "test-verify/none";
    assert!(wanted(key, false, COMPLETED, Some("done")));
    assert!(!wanted(key, false, ERROR, Some("done")));
    assert!(!wanted(key, true, COMPLETED, Some(NOTHING_TO_REPORT)));
}
