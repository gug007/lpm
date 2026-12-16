use super::*;
use std::time::Duration;

fn sleeper() -> std::process::Child {
    let mut cmd = crate::osproc::command("sleep");
    cmd.arg("30");
    crate::osproc::detach(&mut cmd).spawn().unwrap()
}

/// What [`hold`] returns and heard when `lpm exec`, the process `peer`, says `lines`.
fn said(lines: &[String], peer: u32) -> (bool, Vec<u32>, Vec<bool>) {
    let mut lines = lines.iter().cloned().map(Ok);
    let (mut started, mut set_up) = (Vec::new(), Vec::new());
    let ended = hold(
        &mut lines,
        Some(peer),
        |pid, _| started.push(pid),
        |worked| set_up.push(worked),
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
    assert!(!ended);
    assert_eq!(started, [child.id()]);
    let since = std::time::Instant::now();
    child.wait().unwrap();
    assert!(since.elapsed() < Duration::from_secs(20));
}

#[test]
fn a_finished_command_and_one_of_somebody_elses_are_left_alone() {
    let mut child = sleeper();
    let pid = format!("pid {}", child.id());
    assert!(said(&[pid.clone(), "done".into()], std::process::id()).0);
    let (ended, started, _) = said(&[pid], std::process::id() + 1);
    assert!(!ended && started.is_empty());
    assert!(still_runs(&mut child));
    child.kill().unwrap();
    child.wait().unwrap();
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
    assert!(ended);
    assert_eq!(started, [script.id(), command.id()]);
    assert_eq!(set_up, [false, true]);
    for child in [&mut script, &mut command] {
        child.kill().unwrap();
        child.wait().unwrap();
    }
}
