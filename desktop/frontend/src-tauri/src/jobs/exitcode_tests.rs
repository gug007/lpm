use super::*;

fn run(dir: &Path, name: &str, cmd: &str) -> (Option<i32>, String, Option<bool>) {
    let log = dir.join(name);
    let line = recorded_shell_line(cmd, &log);
    let status = crate::shellpath::sh_script(&line).status().unwrap();
    let said = std::fs::read_to_string(&log).unwrap_or_default();
    (status.code(), said, read(&log).map(|e| e.ok))
}

#[test]
fn a_run_leaves_the_code_its_command_ended_with() {
    let dir = tempfile::tempdir().unwrap();
    let ok = run(dir.path(), "ok it's.log", "echo done");
    assert_eq!(ok, (Some(0), "done\n".into(), Some(true)));
    let failed = run(dir.path(), "failed.log", "echo bad; exit 3");
    assert_eq!(failed, (Some(3), "bad\n".into(), Some(false)));
}

#[test]
fn a_run_that_left_no_code_says_nothing() {
    let dir = tempfile::tempdir().unwrap();
    let log = dir.path().join("run.log");
    assert!(read(&log).is_none());
    std::fs::write(exit_path(&log), "").unwrap();
    assert!(read(&log).is_none());
}

#[test]
fn a_retry_keeps_its_own_code() {
    let log = Path::new("/logs/web_nightly-1.log");
    assert_ne!(
        exit_path(log),
        exit_path(&log.with_extension("compact.log"))
    );
}
