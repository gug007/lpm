// How a run's command ended, kept beside its log. The watcher that reaps a run
// goes with the app, so a run that outlives it leaves this for the next launch.
use super::*;

/// What a run left behind when its command ended.
pub(super) struct Ended {
    pub(super) ok: bool,
    pub(super) at: u64,
}

fn exit_path(log_path: &Path) -> PathBuf {
    log_path.with_extension("exit")
}

/// `captured_shell_line` that also writes down the exit code, still ending with
/// it. The second subshell keeps the login shell from exiting by itself.
pub(super) fn recorded_shell_line(cmdline: &str, log_path: &Path) -> String {
    format!(
        "{}; (code=$?; echo $code > {}; exit $code)",
        captured_shell_line(cmdline, log_path),
        config::shell_quote(&crate::shellpath::shell_path(&exit_path(log_path)))
    )
}

/// None while the command is going, when it was killed, and for a run started
/// by a build that didn't write its code down.
pub(super) fn read(log_path: &Path) -> Option<Ended> {
    let path = exit_path(log_path);
    let code: i32 = std::fs::read_to_string(&path).ok()?.trim().parse().ok()?;
    let at = std::fs::metadata(&path)
        .and_then(|m| m.modified())
        .ok()?
        .duration_since(SystemTime::UNIX_EPOCH)
        .ok()?
        .as_secs();
    Some(Ended { ok: code == 0, at })
}

#[cfg(test)]
#[path = "exitcode_tests.rs"]
mod tests;
