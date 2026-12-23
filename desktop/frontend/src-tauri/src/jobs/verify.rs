// The command that checks a run's work once it ends. The checks are part of the
// run: until they finish the job counts as running, so nothing starts beside
// it and Stop reaches them.
use super::*;

#[derive(Default, Debug, PartialEq)]
pub(super) struct Verdict {
    pub(super) passed: Option<bool>,
    pub(super) said: Option<String>,
    /// How the command exited; none when it never exited by itself.
    pub(super) code: Option<i32>,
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
    accounts: &AgentEnv,
) -> Verdict {
    run_within(VERIFY_TIMEOUT, key, root, cmd, env, accounts)
}

fn run_within(
    timeout: Duration,
    key: &str,
    root: &str,
    cmd: &str,
    env: &[(String, String)],
    accounts: &AgentEnv,
) -> Verdict {
    let checked = watch_check(root, cmd, timeout, Some(key), env, accounts);
    if take_canceled(key) {
        return Verdict {
            stopped: true,
            ..Verdict::default()
        };
    }
    let failed = |why: String, printed: Option<String>| Verdict {
        passed: Some(false),
        said: Some(match printed {
            Some(printed) => format!("{why}\n\n{printed}"),
            None => why,
        }),
        ..Verdict::default()
    };
    let (ended, said) = match checked {
        Ok((ended, said)) => (ended, said.map(|s| plain(&s))),
        Err(e) => return failed(format!("The check couldn't start: {e}."), None),
    };
    match ended {
        WaitVerdict::Exited(status) => match status.code() {
            Some(code) => Verdict {
                passed: Some(status.success()),
                said,
                code: Some(code),
                stopped: false,
            },
            None => failed("Something ended the check before it finished.".into(), said),
        },
        WaitVerdict::TimedOut => failed(
            format!(
                "The check was stopped after {}, before it finished.",
                minutes(timeout)
            ),
            said,
        ),
        WaitVerdict::Canceled => Verdict {
            stopped: true,
            ..Verdict::default()
        },
    }
}

/// What a check printed as it reads in a page, without its colours.
fn plain(said: &str) -> String {
    crate::action_exec::strip_ansi_keeping(said, |c| !c.is_control() || matches!(c, '\n' | '\t'))
}

fn minutes(time: Duration) -> String {
    match time.as_secs() / 60 {
        0 => format!("{}s", time.as_secs()),
        1 => "1 minute".into(),
        n => format!("{n} minutes"),
    }
}

#[cfg(test)]
#[path = "verify_tests.rs"]
mod tests;
