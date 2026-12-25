//! Ending a run its person canceled.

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
            // A shell integration prints its marks in front of it.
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
