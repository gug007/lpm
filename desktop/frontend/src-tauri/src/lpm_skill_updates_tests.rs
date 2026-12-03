use super::*;

#[test]
fn a_pull_that_would_lose_changes_says_so_plainly() {
    let stopped = "error: Your local changes to the following files would be overwritten by merge:";
    assert_eq!(pull_problem(stopped), CLONE_HAS_CHANGES);
    assert_eq!(
        pull_problem("fatal: Not possible to fast-forward, aborting."),
        CLONE_HAS_CHANGES
    );
    assert_eq!(
        pull_problem("There is no tracking information for the current branch."),
        "The clone's branch has no upstream to pull from."
    );
    assert_eq!(
        pull_problem("fatal: unable to access"),
        "git pull stopped: fatal: unable to access"
    );
}

#[test]
fn a_name_can_never_pass_for_an_option() {
    assert!(is_plain_name("grilling"));
    assert!(is_plain_name("use_spark.v2"));
    assert!(!is_plain_name("--all"));
    assert!(!is_plain_name("a b"));
    assert!(!is_plain_name(""));
}

#[cfg(unix)]
#[test]
fn a_failed_command_says_the_last_thing_it_printed() {
    let mut cmd = crate::osproc::command("sh");
    cmd.args(["-c", "echo working; echo 'it broke' >&2; exit 3"]);
    assert_eq!(
        run_within(cmd, Duration::from_secs(10)),
        Err("it broke".to_string())
    );
}

#[cfg(unix)]
#[test]
fn a_command_that_runs_too_long_is_stopped() {
    let mut cmd = crate::osproc::command("sh");
    cmd.args(["-c", "sleep 5"]);
    let started = Instant::now();
    assert!(run_within(cmd, Duration::from_millis(300)).is_err());
    assert!(started.elapsed() < Duration::from_secs(3));
}
