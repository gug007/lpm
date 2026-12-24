//! The newest lines a command Claude Code is running has printed. Claude doesn't
//! show them on its screen, only how many there are: it writes them to a file in
//! /tmp/claude-<uid>/<project>/<session>/tasks/ while the command runs, and
//! takes the file away once it's over.
use std::fs::{self, File};
use std::io::{BufRead, BufReader, Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const LINES: usize = 3;
const READ: u64 = 8 << 10;
const LINE_CHARS: usize = 240;
/// A file begun this long before the call was written down is still its own.
const EARLY: Duration = Duration::from_secs(5);
/// How much of a transcript's start says where it came from.
const HEAD: u64 = 16 << 10;
const MAX_CLEARS: usize = 16;

/// The last lines of the command `transcript`'s session started at `at`
/// (milliseconds), while Claude writes them down.
pub(crate) fn tail(transcript: &Path, at: Option<i64>) -> Option<Vec<String>> {
    let file = output(&claude_tmp()?, transcript, at)?;
    Some(last_lines(&read_end(&file)?))
}

#[cfg(unix)]
fn claude_tmp() -> Option<PathBuf> {
    let uid = unsafe { libc::getuid() };
    Some(PathBuf::from(format!("/tmp/claude-{uid}")))
}

#[cfg(not(unix))]
fn claude_tmp() -> Option<PathBuf> {
    None
}

/// The session's folder there is named as its transcript's folder is. After
/// /clear, Claude goes on writing to the folder of the session it cleared.
fn output(tmp: &Path, transcript: &Path, at: Option<i64>) -> Option<PathBuf> {
    let folder = transcript.parent()?;
    let project = tmp.join(folder.file_name()?);
    let mut session = transcript.file_stem()?.to_str()?.to_string();
    for _ in 0..MAX_CLEARS {
        if let Some(file) = newest(&project.join(&session).join("tasks"), at) {
            return Some(file);
        }
        at?;
        session = cleared(&folder.join(format!("{session}.jsonl")))?;
    }
    None
}

/// The session `transcript`'s took the place of with /clear.
fn cleared(transcript: &Path) -> Option<String> {
    let head = BufReader::new(File::open(transcript).ok()?.take(HEAD));
    let from = head
        .lines()
        .map_while(Result::ok)
        .filter(|line| line.contains("\"derived-from\""))
        .filter_map(|line| serde_json::from_str::<serde_json::Value>(&line).ok())
        .find(|entry| entry["type"] == "derived-from")?;
    let session = from["sessions"]
        .as_array()?
        .iter()
        .find(|session| session["via"] == "clear")?["id"]
        .as_str()?;
    let named = session
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-');
    named.then(|| session.to_string())
}

/// The output begun last, and not before the call: a background command's stays
/// there after it's over.
fn newest(dir: &Path, at: Option<i64>) -> Option<PathBuf> {
    let since = at
        .and_then(|ms| u64::try_from(ms).ok())
        .map(|ms| UNIX_EPOCH + Duration::from_millis(ms))
        .map_or(UNIX_EPOCH, |at| at.checked_sub(EARLY).unwrap_or(UNIX_EPOCH));
    fs::read_dir(dir)
        .ok()?
        .flatten()
        .filter(|entry| entry.path().extension().is_some_and(|ext| ext == "output"))
        .filter_map(|entry| {
            let meta = entry.metadata().ok()?;
            let begun: SystemTime = meta.created().or_else(|_| meta.modified()).ok()?;
            (begun >= since).then(|| (begun, entry.path()))
        })
        .max_by_key(|(begun, _)| *begun)
        .map(|(_, path)| path)
}

fn read_end(path: &Path) -> Option<String> {
    let mut file = File::open(path).ok()?;
    let len = file.metadata().ok()?.len();
    let from = len.saturating_sub(READ);
    file.seek(SeekFrom::Start(from)).ok()?;
    let mut bytes = Vec::new();
    file.read_to_end(&mut bytes).ok()?;
    let text = String::from_utf8_lossy(&bytes).into_owned();
    // A read from partway in starts partway through a line.
    Some(match (from > 0, text.split_once('\n')) {
        (true, Some((_, rest))) => rest.to_string(),
        _ => text,
    })
}

/// A printed line as a terminal would leave it: without the escapes that color
/// it, and one a progress bar redraws as what it was redrawn to.
pub(crate) fn as_shown(line: &str) -> String {
    let line = line.trim_end_matches('\r');
    let drawn = line.rsplit('\r').next().unwrap_or_default();
    crate::action_exec::strip_ansi_keeping(drawn, |c| c == '\t' || !c.is_control())
}

/// The last lines with something on them, as a terminal would leave them.
fn last_lines(text: &str) -> Vec<String> {
    let lines: Vec<String> = text
        .lines()
        .map(|line| as_shown(line).replace('\t', "  ").trim_end().to_string())
        .filter(|line| !line.trim().is_empty())
        .collect();
    lines[lines.len().saturating_sub(LINES)..]
        .iter()
        .map(|line| line.chars().take(LINE_CHARS).collect())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_command_shows_its_last_lines_as_a_terminal_leaves_them() {
        let text = "one\n\x1b[32m✓\x1b[0m two\n\nthree\r\n10%\r50%\r100%\nfour\t!\n\n";
        assert_eq!(last_lines(text), ["three", "100%", "four  !"]);
        assert!(last_lines("").is_empty());
    }

    #[test]
    fn the_output_is_the_one_begun_with_the_call() {
        let dir = tempfile::tempdir().unwrap();
        let tasks = dir.path().join("tasks");
        fs::create_dir(&tasks).unwrap();
        assert!(newest(&tasks, None).is_none());
        fs::write(tasks.join("a.output"), "x").unwrap();
        fs::write(tasks.join("notes.txt"), "x").unwrap();
        assert_eq!(newest(&tasks, None), Some(tasks.join("a.output")));
        let later = SystemTime::now() + Duration::from_secs(60);
        let ms = later.duration_since(UNIX_EPOCH).unwrap().as_millis() as i64;
        assert!(newest(&tasks, Some(ms)).is_none());
    }

    #[test]
    fn a_session_begun_with_clear_writes_where_the_one_before_did() {
        let dir = tempfile::tempdir().unwrap();
        let (projects, tmp) = (dir.path().join("projects/-shop"), dir.path().join("tmp"));
        fs::create_dir_all(&projects).unwrap();
        let derived = |from: &str, via: &str| {
            format!(
                "{{\"type\":\"mode\"}}\n{}\n",
                serde_json::json!({ "type": "derived-from", "sessions": [{ "id": from, "via": via }] })
            )
        };
        fs::write(projects.join("a1.jsonl"), "{}\n").unwrap();
        fs::write(projects.join("b2.jsonl"), derived("a1", "clear")).unwrap();
        fs::write(projects.join("c3.jsonl"), derived("b2", "clear")).unwrap();
        fs::write(projects.join("d4.jsonl"), derived("a1", "fork")).unwrap();
        fs::write(projects.join("e5.jsonl"), derived("../a1", "clear")).unwrap();
        let tasks = tmp.join("-shop/a1/tasks");
        fs::create_dir_all(&tasks).unwrap();
        fs::write(tasks.join("x.output"), "x").unwrap();
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_millis() as i64;
        let of = |session: &str, at| output(&tmp, &projects.join(format!("{session}.jsonl")), at);
        assert_eq!(of("a1", None), Some(tasks.join("x.output")));
        assert_eq!(of("b2", Some(now)), Some(tasks.join("x.output")));
        assert_eq!(of("c3", Some(now)), Some(tasks.join("x.output")));
        assert_eq!(of("c3", Some(now + 60_000)), None);
        assert_eq!(of("c3", None), None);
        assert_eq!(of("d4", Some(now)), None);
        assert_eq!(of("e5", Some(now)), None);
    }

    #[test]
    fn a_long_output_is_read_from_its_end() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.output");
        let long = format!("{}\nlast line\n", "x".repeat(READ as usize * 2));
        fs::write(&path, long).unwrap();
        assert_eq!(last_lines(&read_end(&path).unwrap()), ["last line"]);
    }
}
