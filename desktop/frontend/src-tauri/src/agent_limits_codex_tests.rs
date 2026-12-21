use super::*;
use std::io::Write;
use std::time::UNIX_EPOCH;

#[test]
fn codex_maps_windows_by_duration_not_position() {
    // primary is the WEEKLY window (10080) with secondary null — the real
    // shape observed on disk; must still slot into `weekly`, not `five_hour`.
    let line = r#"{"type":"event_msg","payload":{"type":"token_count","rate_limits":{"primary":{"used_percent":24.0,"window_minutes":10080,"resets_at":1785088782},"secondary":null,"plan_type":"plus"}}}"#;
    let l = parse_codex_line(line, 1_000, 5).unwrap();
    assert!(l.five_hour.is_none());
    assert!(
        l.no_five_hour,
        "a weekly window alone: the plan has no 5-hour one"
    );
    let weekly = l.weekly.unwrap();
    assert_eq!(weekly.used_percent, 24.0);
    assert_eq!(weekly.resets_at, 1785088782);
    assert_eq!(l.label.as_deref(), Some("plus"));
    assert_eq!(l.updated_at, 5);
}

#[test]
fn codex_both_windows() {
    let line = r#"{"payload":{"type":"token_count","rate_limits":{"primary":{"used_percent":3.0,"window_minutes":300,"resets_at":100},"secondary":{"used_percent":2.0,"window_minutes":10080,"resets_at":200},"plan_type":"plus"}}}"#;
    let l = parse_codex_line(line, 0, 0).unwrap();
    assert!(!l.no_five_hour);
    assert_eq!(l.five_hour.unwrap().used_percent, 3.0);
    assert_eq!(l.weekly.unwrap().used_percent, 2.0);
}

#[test]
fn codex_resets_in_seconds_becomes_absolute() {
    let line = r#"{"payload":{"rate_limits":{"primary":{"used_percent":1.0,"window_minutes":300,"resets_in_seconds":60}}}}"#;
    let l = parse_codex_line(line, 1_000, 0).unwrap();
    assert_eq!(l.five_hour.unwrap().resets_at, 1_060);
}

#[test]
fn codex_null_and_absent_rate_limits_are_none() {
    assert!(parse_codex_line(r#"{"payload":{"rate_limits":null}}"#, 0, 0).is_none());
    assert!(parse_codex_line(r#"{"payload":{"type":"token_count"}}"#, 0, 0).is_none());
    assert!(parse_codex_line("not json", 0, 0).is_none());
}

#[test]
fn codex_no_known_window_is_none() {
    // A window whose duration matches neither slot yields nothing usable.
    let line = r#"{"payload":{"rate_limits":{"primary":{"used_percent":5.0,"window_minutes":42,"resets_at":1}}}}"#;
    assert!(parse_codex_line(line, 0, 0).is_none());
}

#[test]
fn codex_file_takes_last_valid_line() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("rollout-x.jsonl");
    let mut f = std::fs::File::create(&path).unwrap();
    writeln!(f, r#"{{"payload":{{"rate_limits":{{"primary":{{"used_percent":10.0,"window_minutes":300,"resets_at":1}}}}}}}}"#).unwrap();
    writeln!(f, r#"{{"payload":{{"rate_limits":null}}}}"#).unwrap();
    writeln!(f, r#"{{"payload":{{"rate_limits":{{"primary":{{"used_percent":55.0,"window_minutes":300,"resets_at":2}}}}}}}}"#).unwrap();
    writeln!(f, r#"{{"payload":{{"type":"other"}}}}"#).unwrap();
    let l = parse_codex_file(&path, 0, 0).unwrap();
    assert_eq!(l.five_hour.unwrap().used_percent, 55.0);
}

fn backdate(path: &Path, secs: i64) {
    let t = UNIX_EPOCH + Duration::from_secs(secs as u64);
    let times = std::fs::FileTimes::new().set_accessed(t).set_modified(t);
    std::fs::File::options()
        .write(true)
        .open(path)
        .unwrap()
        .set_times(times)
        .unwrap();
}

#[test]
fn newest_rollout_picks_latest_mtime() {
    let dir = tempfile::tempdir().unwrap();
    let day = dir.path().join("2026").join("07").join("20");
    std::fs::create_dir_all(&day).unwrap();
    let old = day.join("rollout-old.jsonl");
    let new = day.join("rollout-new.jsonl");
    std::fs::write(&old, "a").unwrap();
    std::fs::write(&new, "b").unwrap();
    // Deterministically make `old` older than `new`.
    backdate(&old, 1_000_000_000);
    backdate(&new, 2_000_000_000);
    // A non-rollout file is ignored even when newest.
    let notes = day.join("notes.txt");
    std::fs::write(&notes, "x").unwrap();
    backdate(&notes, 3_000_000_000);
    assert_eq!(newest_rollout(dir.path(), |_| true).unwrap(), new);
}

const RATE: &str = r#"{"payload":{"rate_limits":{"primary":{"used_percent":PCT,"window_minutes":300,"resets_at":1}}}}"#;

fn rollout(dir: &Path, name: &str, creator: Option<(&str, &str)>, pct: &str, secs: i64) -> PathBuf {
    let creator = creator
        .map(|(user, workspace)| {
            format!(r#""creator_user_id":"{user}","creator_account_id":"{workspace}","#)
        })
        .unwrap_or_default();
    let meta = format!(
        r#"{{"type":"session_meta","payload":{{"account_scoped":true,{creator}"id":"x","cwd":"/a \"creator_user_id\":\"no\""}}}}"#
    );
    let path = dir.join(format!("rollout-{name}.jsonl"));
    std::fs::write(&path, format!("{meta}\n{}\n", RATE.replace("PCT", pct))).unwrap();
    backdate(&path, secs);
    path
}

#[test]
fn a_rollout_names_the_account_that_started_it() {
    let dir = tempfile::tempdir().unwrap();
    let ours = rollout(dir.path(), "a", Some(("user-1", "ws-1")), "1.0", 1);
    assert_eq!(started_by(&ours).as_deref(), Some("user-1:ws-1"));
    let older = rollout(dir.path(), "b", None, "1.0", 1);
    assert_eq!(started_by(&older), None);
}

#[test]
fn a_conversation_of_the_login_before_is_passed_over() {
    let dir = tempfile::tempdir().unwrap();
    let used = |login: Option<&str>| {
        newest_reading(dir.path(), login).map(|l| l.five_hour.unwrap().used_percent)
    };
    rollout(dir.path(), "mine", Some(("user-1", "ws-1")), "10.0", 1_000);
    rollout(
        dir.path(),
        "theirs",
        Some(("user-2", "ws-2")),
        "90.0",
        2_000,
    );
    assert_eq!(used(Some("user-1:ws-1")), Some(10.0));
    assert_eq!(used(None), Some(90.0), "an unknown login takes the newest");
    assert_eq!(used(Some("user-3:ws-3")), None);
    rollout(dir.path(), "old-codex", None, "50.0", 3_000);
    assert_eq!(used(Some("user-1:ws-1")), Some(50.0));
}

#[test]
fn a_login_and_its_store_key_name_each_other() {
    assert_eq!(key_of("default"), "codex");
    assert_eq!(key_of("work"), "codex:work");
    assert_eq!(id_of("codex"), Some("default"));
    assert_eq!(id_of("codex:work"), Some("work"));
    assert_eq!(id_of("claude:work"), None);
    assert_eq!(id_of("codexish"), None);
}
