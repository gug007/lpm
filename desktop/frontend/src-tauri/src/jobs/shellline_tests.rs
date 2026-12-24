use super::*;

fn run(shell: &str, cmd: &str) -> (Option<i32>, String, String) {
    let dir = tempfile::tempdir().unwrap();
    let (log, exit) = (dir.path().join("it's.log"), dir.path().join("it's.exit"));
    let line = recorded_for(shell, cmd, &log, &exit);
    let status = crate::osproc::command(shell)
        .args(["-c", &line])
        .status()
        .unwrap();
    let read = |path| std::fs::read_to_string(path).unwrap_or_default();
    (status.code(), read(&log), read(&exit))
}

/// Every shell here a login shell can be; fish runs where it is installed.
fn shells() -> Vec<String> {
    let mut shells: Vec<String> = ["/bin/bash", "/bin/zsh", "/bin/dash", "/bin/sh"]
        .into_iter()
        .filter(|shell| Path::new(shell).exists())
        .map(str::to_string)
        .collect();
    shells.extend(crate::sys::find_on_path("fish").map(|p| p.to_string_lossy().into_owned()));
    shells
}

#[cfg(unix)]
#[test]
fn a_command_may_end_in_a_comment() {
    for shell in shells() {
        assert_eq!(
            run(&shell, "echo it ran # every night"),
            (Some(0), "it ran\n".into(), "0\n".into()),
            "{shell}"
        );
        assert_eq!(
            run(&shell, "echo one\nfalse # the last line").0,
            Some(1),
            "{shell}"
        );
    }
}

#[test]
fn fish_groups_a_command_its_own_way() {
    let (log, exit) = (Path::new("/l/run.log"), Path::new("/l/run.exit"));
    assert_eq!(
        recorded_for("/opt/homebrew/bin/fish", "npm test", log, exit),
        "begin npm test\nend > '/l/run.log' 2>&1; \
         set -l code $status; echo $code > '/l/run.exit'; exit $code"
    );
    assert_eq!(
        captured_for("/bin/zsh", "npm test", log),
        "( npm test\n) > '/l/run.log' 2>&1"
    );
}
