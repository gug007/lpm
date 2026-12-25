//! Ending a run its person canceled.

use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, OnceLock};

/// The runs a result card shows, by run id, so the card can stop one: a dev
/// server started this way would otherwise run on with nothing showing it.
fn running() -> MutexGuard<'static, HashMap<String, i32>> {
    static RUNS: OnceLock<Mutex<HashMap<String, i32>>> = OnceLock::new();
    RUNS.get_or_init(Default::default)
        .lock()
        .unwrap_or_else(|e| e.into_inner())
}

/// Remember a run while it goes. One with no id has no card to stop it from.
pub(crate) fn track(run_id: &str, pid: i32) {
    if !run_id.is_empty() {
        running().insert(run_id.to_string(), pid);
    }
}

/// End the run with everything it started; nothing when it's over already.
pub(crate) fn stop(run_id: &str) {
    let pid = running().remove(run_id);
    if let Some(pid) = pid.filter(|&pid| pid > 0) {
        end(pid);
    }
}

/// The run is over: whether `stop` is what ended it.
pub(crate) fn was_stopped(run_id: &str) -> bool {
    !run_id.is_empty() && running().remove(run_id).is_none()
}

/// A run's line goes through an interactive shell, which ignores SIGTERM:
/// with only the command under it ended, the shell carries on with the rest of
/// its line until it is killed seconds later. A hangup ends the shell first.
pub(crate) fn end(pid: i32) {
    crate::proctree::hang_up_tree_async(pid);
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader};
    use std::process::Stdio;

    #[test]
    fn only_a_stopped_run_counts_as_stopped() {
        track("ended", 0);
        assert!(!was_stopped("ended"));
        track("stopped", 0);
        stop("stopped");
        assert!(was_stopped("stopped"));
        track("", 0);
        assert!(!was_stopped(""), "a run with no id can't be stopped");
        stop("missing");
    }

    #[test]
    fn a_canceled_line_does_not_go_on_to_its_next_command() {
        let mut cmd =
            crate::shellpath::login_line(&std::env::temp_dir(), "echo first; sleep 30; echo after");
        cmd.stdin(Stdio::null());
        crate::osproc::detach(&mut cmd);
        let (mut child, out) = crate::actions::spawn_merged(cmd).unwrap();
        let mut lines = BufReader::new(out).lines();
        let mut seen = Vec::new();
        for line in lines.by_ref() {
            let line = line.unwrap_or_default();
            // A shell integration in the rc writes its escapes before the first line.
            let started = line.ends_with("first");
            seen.push(line);
            if started {
                break;
            }
        }
        end(child.id() as i32);
        seen.extend(lines.map(Result::unwrap_or_default));
        child.wait().unwrap();
        assert!(seen.iter().any(|l| l.ends_with("first")), "{seen:?}");
        assert!(!seen.iter().any(|l| l.ends_with("after")), "{seen:?}");
    }
}
