//! The newest lines a command Claude Code is running has printed. Claude doesn't
//! show them on its screen, only how many there are: it writes them to a file in
//! /tmp/claude-<uid>/<project>/<session>/tasks/ while the command runs, and
//! takes the file away once it's over.
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const LINES: usize = 3;
const READ: u64 = 8 << 10;
const LINE_CHARS: usize = 240;
/// A file begun this long before the call was written down is still its own.
const EARLY: Duration = Duration::from_secs(5);

/// The last lines of the command `transcript`'s session started at `at`
/// (milliseconds), while Claude writes them down.
pub(crate) fn tail(transcript: &Path, at: Option<i64>) -> Option<Vec<String>> {
    let file = newest(&tasks(transcript)?, at)?;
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

/// The session's folder there is named as its transcript's folder is.
fn tasks(transcript: &Path) -> Option<PathBuf> {
    let session = transcript.file_stem()?;
    let project = transcript.parent()?.file_name()?;
    Some(claude_tmp()?.join(project).join(session).join("tasks"))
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

/// The last lines with something on them, as a terminal would leave them: a
/// line a progress bar redraws keeps what it was redrawn to.
fn last_lines(text: &str) -> Vec<String> {
    let lines: Vec<String> = text
        .lines()
        .map(|line| line.trim_end_matches('\r'))
        .map(|line| {
            line.rsplit('\r')
                .next()
                .unwrap_or_default()
                .replace('\t', "  ")
        })
        .map(|line| crate::action_exec::strip_ansi_keeping(&line, |c| !c.is_control()))
        .map(|line| line.trim_end().to_string())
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
    fn a_long_output_is_read_from_its_end() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.output");
        let long = format!("{}\nlast line\n", "x".repeat(READ as usize * 2));
        fs::write(&path, long).unwrap();
        assert_eq!(last_lines(&read_end(&path).unwrap()), ["last line"]);
    }
}
