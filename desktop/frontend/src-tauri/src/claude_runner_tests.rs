use super::*;
use serde_json::json;
use std::path::PathBuf;

fn sleeper() -> std::process::Child {
    #[cfg(unix)]
    return osproc::command("sleep").arg("30").spawn().unwrap();
    #[cfg(windows)]
    return osproc::command("ping")
        .args(["-n", "30", "127.0.0.1"])
        .spawn()
        .unwrap();
}

fn end(mut child: std::process::Child) -> u32 {
    child.kill().unwrap();
    child.wait().unwrap();
    child.id()
}

fn dead() -> u32 {
    end(sleeper())
}

fn ago(minutes: u64) -> SystemTime {
    SystemTime::now() - Duration::from_secs(60 * minutes)
}

fn runs(config: &Path, pid: u32, session: &str, started: SystemTime) -> PathBuf {
    let folder = config.join("sessions");
    fs::create_dir_all(&folder).unwrap();
    let at = started.duration_since(UNIX_EPOCH).unwrap().as_millis() as u64;
    let file = folder.join(format!("{pid}.json"));
    let says = json!({"pid": pid, "sessionId": session, "startedAt": at, "status": "idle"});
    fs::write(&file, says.to_string()).unwrap();
    file
}

fn transcript(config: &Path) -> PathBuf {
    config.join("projects").join("-shop").join("s1.jsonl")
}

fn left(config: &Path, wrote: SystemTime) -> bool {
    Runner::default().left(&transcript(config), Some(wrote))
}

#[test]
fn an_agent_is_left_behind_once_its_claude_is_gone() {
    let config = tempfile::tempdir().unwrap();
    assert!(!left(config.path(), ago(1)));
    runs(config.path(), dead(), "s1", ago(5));
    assert!(left(config.path(), ago(1)));
}

#[test]
fn an_agent_of_a_claude_that_runs_is_not() {
    let config = tempfile::tempdir().unwrap();
    runs(config.path(), dead(), "s1", ago(9));
    runs(config.path(), std::process::id(), "s1", ago(5));
    assert!(!left(config.path(), ago(1)));
}

#[test]
fn an_agent_from_before_the_session_was_taken_up_again_is() {
    let config = tempfile::tempdir().unwrap();
    runs(config.path(), std::process::id(), "s1", ago(1));
    assert!(left(config.path(), ago(5)));
}

#[test]
fn another_sessions_claude_says_nothing() {
    let config = tempfile::tempdir().unwrap();
    runs(config.path(), dead(), "s2", ago(5));
    assert!(!left(config.path(), ago(1)));
}

#[test]
fn a_claude_that_took_its_file_away_as_it_exited_is_gone_too() {
    let config = tempfile::tempdir().unwrap();
    let child = sleeper();
    let file = runs(config.path(), child.id(), "s1", ago(5));
    let mut runner = Runner::default();
    assert!(!runner.left(&transcript(config.path()), Some(ago(1))));
    end(child);
    fs::remove_file(file).unwrap();
    runner.looked = None;
    assert!(runner.left(&transcript(config.path()), Some(ago(1))));
}
