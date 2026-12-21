// The command that checks a run's work once it ends. The checks are part of the
// run: until they finish the job counts as running, so nothing starts beside
// it and Stop reaches them.
use super::*;

#[derive(Default, Debug, PartialEq)]
pub(super) struct Verdict {
    pub(super) passed: Option<bool>,
    pub(super) said: Option<String>,
    /// Stopped by the user before they finished.
    pub(super) stopped: bool,
}

/// Whether a run that just ended has work to check. One waiting to be resumed
/// with an answer hasn't finished it, and a quiet one that found nothing did
/// none.
pub(super) fn wanted(key: &str, quiet: bool, result: &str, output: Option<&str>) -> bool {
    let asks = live_asks(key);
    let nothing = found_nothing(quiet, result, output) && asks.is_empty();
    result == COMPLETED && !nothing && !ask::resumes(&asks)
}

pub(super) fn run(
    key: &str,
    root: &str,
    cmd: &str,
    env: &[(String, String)],
    claude: &config::ClaudeEnv,
) -> Verdict {
    let checked = run_check(root, cmd, VERIFY_TIMEOUT, Some(key), env, claude);
    if take_canceled(key) {
        return Verdict {
            stopped: true,
            ..Verdict::default()
        };
    }
    match checked {
        Ok(v) => Verdict {
            passed: Some(v.work),
            said: v.output,
            stopped: false,
        },
        Err(e) => Verdict {
            passed: Some(false),
            said: Some(format!("The check after the run couldn't finish: {e}.")),
            stopped: false,
        },
    }
}

#[cfg(test)]
#[path = "verify_tests.rs"]
mod tests;
