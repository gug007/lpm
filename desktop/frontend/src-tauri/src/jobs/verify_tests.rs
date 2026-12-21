use super::*;
use std::time::Instant;

fn check(key: &str, cmd: &str) -> Verdict {
    let root = std::env::temp_dir().to_string_lossy().into_owned();
    run(key, &root, cmd, &[], &config::ClaudeEnv::Inherit)
}

#[test]
fn the_checks_pass_or_fail_and_keep_what_they_said() {
    let passed = check("test-verify/pass", "echo fine");
    assert_eq!(passed.passed, Some(true));
    assert!(passed.said.unwrap().contains("fine"));
    let failed = check("test-verify/fail", "echo broken; exit 1");
    assert_eq!((failed.passed, failed.stopped), (Some(false), false));
    assert!(failed.said.unwrap().contains("broken"));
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
