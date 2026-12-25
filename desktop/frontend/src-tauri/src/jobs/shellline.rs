// The shell line that wraps a run's command so that its output and exit code are
// kept. The break before the group closes keeps a command that ends in a comment
// from taking the closing with it. fish has neither `( )` nor `$?`.
use super::*;

fn is_fish(shell: &str) -> bool {
    Path::new(shell).file_name().is_some_and(|n| n == "fish")
}

/// `cmdline` for the login shell, with everything it prints in `log_path`.
pub(super) fn captured(cmdline: &str, log_path: &Path) -> String {
    captured_for(&crate::sys::login_shell(), cmdline, log_path)
}

/// `captured` that also writes the exit code to `exit_path`, still ending with it.
pub(super) fn recorded(cmdline: &str, log_path: &Path, exit_path: &Path) -> String {
    recorded_for(&crate::sys::login_shell(), cmdline, log_path, exit_path)
}

fn quoted(path: &Path) -> String {
    config::shell_quote(&crate::shellpath::shell_path(path))
}

/// A subshell, not a brace group: a command that exits by itself would otherwise
/// end the login shell while the redirect is still in force, and bash greets that
/// with `logout` — captured as if the command had said it.
fn captured_for(shell: &str, cmdline: &str, log_path: &Path) -> String {
    let (open, close) = if is_fish(shell) {
        ("begin", "end")
    } else {
        ("(", ")")
    };
    format!("{open} {cmdline}\n{close} > {} 2>&1", quoted(log_path))
}

/// The second subshell keeps a login shell from exiting by itself.
fn recorded_for(shell: &str, cmdline: &str, log_path: &Path, exit_path: &Path) -> String {
    let run = captured_for(shell, cmdline, log_path);
    let exit = quoted(exit_path);
    if is_fish(shell) {
        format!("{run}; set -l code $status; echo $code > {exit}; exit $code")
    } else {
        format!("{run}; (code=$?; echo $code > {exit}; exit $code)")
    }
}

#[cfg(test)]
#[path = "shellline_tests.rs"]
mod tests;
