use super::*;
use std::time::Duration;

fn sleeper() -> std::process::Child {
    let mut cmd = crate::osproc::command("sleep");
    cmd.arg("30");
    crate::osproc::detach(&mut cmd).spawn().unwrap()
}

/// What [`hold`] returns and heard when `lpm exec`, the process `peer`, says `lines`.
fn said(lines: &[String], peer: u32) -> (Option<i32>, Vec<u32>, Vec<bool>) {
    let mut lines = lines.iter().cloned().map(Ok);
    let (mut started, mut set_up) = (Vec::new(), Vec::new());
    let ended = hold(
        &mut lines,
        Some(peer),
        |pid, _| started.push(pid),
        |worked| set_up.push(worked),
        |_| {},
    );
    (ended, started, set_up)
}

fn still_runs(child: &mut std::process::Child) -> bool {
    std::thread::sleep(Duration::from_millis(300));
    child.try_wait().unwrap().is_none()
}

#[test]
fn a_command_whose_lpm_exec_is_gone_is_stopped() {
    let mut child = sleeper();
    let (ended, started, _) = said(&[format!("pid {}", child.id())], std::process::id());
    assert_eq!(ended, None);
    assert_eq!(started, [child.id()]);
    let since = std::time::Instant::now();
    child.wait().unwrap();
    assert!(since.elapsed() < Duration::from_secs(20));
}

#[test]
fn a_finished_command_and_one_of_somebody_elses_are_left_alone() {
    let mut child = sleeper();
    let pid = format!("pid {}", child.id());
    let ended = |lines: &[&str]| {
        let lines: Vec<String> = lines.iter().map(|line| line.to_string()).collect();
        said(&lines, std::process::id()).0
    };
    assert_eq!(ended(&[&pid, "code 3", "done"]), Some(3));
    assert_eq!(ended(&[&pid, "done"]), Some(0), "an older lpm exec");
    let (ended, started, _) = said(&[pid], std::process::id() + 1);
    assert!(ended.is_none() && started.is_empty());
    assert!(still_runs(&mut child));
    child.kill().unwrap();
    child.wait().unwrap();
}

#[test]
fn what_it_prints_is_heard_and_leaves_it_to_be_stopped() {
    let mut child = sleeper();
    let lines = [format!("pid {}", child.id()), "out 6869e29c930a".into()];
    let mut printed = Vec::new();
    let mut lines = lines.into_iter().map(Ok);
    let me = Some(std::process::id());
    let hear = |bytes: &[u8]| printed.extend_from_slice(bytes);
    assert_eq!(hold(&mut lines, me, |_, _| {}, |_| {}, hear), None);
    assert_eq!(printed, "hi✓\n".as_bytes());
    let since = std::time::Instant::now();
    child.wait().unwrap();
    assert!(since.elapsed() < Duration::from_secs(20), "stopped");
}

#[test]
fn the_setup_script_goes_first_and_says_whether_it_worked() {
    let (mut script, mut command) = (sleeper(), sleeper());
    let pid = |child: &std::process::Child| format!("pid {}", child.id());
    let word = |word: &str| word.to_string();
    let lines = [
        pid(&script),
        word("setup failed"),
        word("setup ok"),
        pid(&command),
        word("done"),
    ];
    let (ended, started, set_up) = said(&lines, std::process::id());
    assert_eq!(ended, Some(0));
    assert_eq!(started, [script.id(), command.id()]);
    assert_eq!(set_up, [false, true]);
    for child in [&mut script, &mut command] {
        child.kill().unwrap();
        child.wait().unwrap();
    }
}

#[test]
fn a_lost_computer_is_told_from_a_command_that_failed_there() {
    let lost = |why: &str, sent| {
        super::lost(&Failed {
            why: why.into(),
            sent,
        })
    };
    for why in [
        "peer disconnected",
        "peer not connected",
        "peer turned off",
        "peer removed",
    ] {
        assert_eq!(lost(why, true), Some(true), "{why}");
        assert_eq!(lost(why, false), Some(false), "{why}");
    }
    assert_eq!(lost(PEER_REQUEST_TIMED_OUT, false), Some(false));
    assert_eq!(lost(PEER_REQUEST_TIMED_OUT, true), None, "it ran for a day");
    assert_eq!(lost(CODE_GONE, true), Some(false), "it never started");
    assert_eq!(lost(&crate::agentcode::not_sent("app"), true), None);
}
