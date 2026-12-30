use super::*;
use crate::agent_usage::{test_matcher, ProjectRoot, UsageEvent};
use crate::agent_usage_claude::parse_claude_file;
use std::io::Write;

fn record(dir: &Path, id: &str, output: u64) -> String {
    serde_json::json!({
        "timestamp": "2026-07-15T10:00:00Z",
        "cwd": dir,
        "sessionId": "session",
        "message": { "id": id, "model": "claude-test", "usage": {
            "input_tokens": 2, "output_tokens": output
        } }
    })
    .to_string()
}

fn append(path: &Path, text: &str) {
    let mut file = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)
        .unwrap();
    file.write_all(text.as_bytes()).unwrap();
}

fn totals(candidates: Vec<Candidate>) -> Vec<(String, u64)> {
    let mut seen: Vec<(String, u64)> = candidates
        .into_iter()
        .map(|c| {
            let UsageEvent { session_id, tokens, .. } = c.event;
            (session_id, tokens.output_tokens)
        })
        .collect();
    seen.sort();
    seen
}

fn read_of(kept: &Kept, path: &Path) -> u64 {
    kept.lock().unwrap().get(path).map_or(0, |parsed| parsed.read)
}

#[test]
fn a_refresh_reads_only_what_the_transcript_gained() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("session.jsonl");
    let matcher = test_matcher(dir.path());
    let kept = Kept::default();
    append(&path, &format!("{}\n", record(dir.path(), "a", 5)));
    let first = parse_files_in(&kept, vec![path.clone()], &matcher, None);
    assert_eq!(totals(first), vec![("session".into(), 5)]);
    let read = read_of(&kept, &path);
    assert_eq!(read, std::fs::metadata(&path).unwrap().len());

    append(&path, &format!("{}\n{}\n", record(dir.path(), "a", 9), record(dir.path(), "b", 3)));
    let second = parse_files_in(&kept, vec![path.clone()], &matcher, None);
    assert_eq!(totals(second), totals(parse_claude_file(&path, &matcher, None)));
    assert_eq!(read_of(&kept, &path), std::fs::metadata(&path).unwrap().len());
}

#[test]
fn a_line_still_being_written_counts_once_it_ends() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("session.jsonl");
    let matcher = test_matcher(dir.path());
    let kept = Kept::default();
    let line = record(dir.path(), "a", 7);
    let (head, tail) = line.split_at(line.len() / 2);
    append(&path, &format!("{}\n{head}", record(dir.path(), "z", 1)));
    assert_eq!(totals(parse_files_in(&kept, vec![path.clone()], &matcher, None)).len(), 1);
    append(&path, &format!("{tail}\n"));
    let after = parse_files_in(&kept, vec![path.clone()], &matcher, None);
    assert_eq!(totals(after), totals(parse_claude_file(&path, &matcher, None)));
    assert_eq!(totals(parse_claude_file(&path, &matcher, None)).len(), 2);
}

#[test]
fn a_file_that_shrank_is_read_again_from_the_start() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("session.jsonl");
    let matcher = test_matcher(dir.path());
    let kept = Kept::default();
    append(
        &path,
        &format!("{}\n{}\n", record(dir.path(), "a", 5), record(dir.path(), "b", 6)),
    );
    parse_files_in(&kept, vec![path.clone()], &matcher, None);
    std::fs::write(&path, format!("{}\n", record(dir.path(), "c", 2))).unwrap();
    let after = parse_files_in(&kept, vec![path.clone()], &matcher, None);
    assert_eq!(totals(after), vec![("session".into(), 2)]);
}

#[test]
fn new_projects_or_a_new_day_parse_again() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("session.jsonl");
    let kept = Kept::default();
    append(&path, &format!("{}\n", record(dir.path(), "a", 5)));
    let nobody = ProjectMatcher::default();
    assert!(parse_files_in(&kept, vec![path.clone()], &nobody, None).is_empty());
    let matcher = test_matcher(dir.path());
    assert_eq!(parse_files_in(&kept, vec![path.clone()], &matcher, None).len(), 1);
    let tomorrow = Some(i64::MAX);
    assert!(parse_files_in(&kept, vec![path.clone()], &matcher, tomorrow).is_empty());
}

#[test]
fn transcripts_no_longer_scanned_are_let_go() {
    let dir = tempfile::tempdir().unwrap();
    let (one, two) = (dir.path().join("one.jsonl"), dir.path().join("two.jsonl"));
    let matcher = test_matcher(dir.path());
    let kept = Kept::default();
    append(&one, &format!("{}\n", record(dir.path(), "a", 5)));
    append(&two, &format!("{}\n", record(dir.path(), "b", 5)));
    parse_files_in(&kept, vec![one.clone(), two.clone()], &matcher, None);
    parse_files_in(&kept, vec![two.clone()], &matcher, None);
    let kept = kept.lock().unwrap();
    assert!(kept.contains_key(&two));
    assert!(!kept.contains_key(&one));
}

#[test]
fn only_a_days_scan_is_kept() {
    let now = crate::status::now_millis();
    assert!(keeps(Some(now - 3 * 60 * 60 * 1000)));
    assert!(!keeps(Some(now - 7 * 24 * 60 * 60 * 1000)));
    assert!(!keeps(None));
}

#[test]
fn a_project_moving_changes_the_fingerprint() {
    let a = ProjectMatcher {
        roots: vec![ProjectRoot {
            name: "lpm".into(),
            root: "/a".into(),
            ..Default::default()
        }],
        ..Default::default()
    };
    let b = ProjectMatcher {
        roots: vec![ProjectRoot {
            name: "lpm".into(),
            root: "/b".into(),
            ..Default::default()
        }],
        ..Default::default()
    };
    assert_ne!(a.fingerprint(), b.fingerprint());
    assert_eq!(a.fingerprint(), a.fingerprint());
}
