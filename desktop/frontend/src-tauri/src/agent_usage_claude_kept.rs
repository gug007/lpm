// Today's Claude transcripts, kept parsed between refreshes of the token count:
// each refresh reads only the lines a transcript gained since the last one,
// where it used to parse the whole day again.
use crate::agent_usage::{parse_files_parallel, ProjectMatcher};
use crate::agent_usage_claude::{parse_claude_lines, written_at, Candidate};
use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::io::{BufReader, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

/// Only a scan of about a day is kept. Longer ones are rare (the Usage window,
/// the weekly recap) and would hold far more.
const KEEP_WITHIN_MS: i64 = 25 * 60 * 60 * 1000;

pub(crate) struct Parsed {
    cutoff: Option<i64>,
    projects: u64,
    written: i64,
    read: u64,
    messages: HashMap<String, Candidate>,
}

pub(crate) type Kept = Mutex<HashMap<PathBuf, Parsed>>;

fn kept() -> &'static Kept {
    static KEPT: OnceLock<Kept> = OnceLock::new();
    KEPT.get_or_init(Default::default)
}

pub(crate) fn keeps(cutoff: Option<i64>) -> bool {
    cutoff.is_some_and(|cutoff| crate::status::now_millis() - cutoff <= KEEP_WITHIN_MS)
}

pub(crate) fn parse_files(
    files: Vec<PathBuf>,
    matcher: &ProjectMatcher,
    cutoff: Option<i64>,
) -> Vec<Candidate> {
    parse_files_in(kept(), files, matcher, cutoff)
}

pub(crate) fn parse_files_in(
    kept: &Kept,
    files: Vec<PathBuf>,
    matcher: &ProjectMatcher,
    cutoff: Option<i64>,
) -> Vec<Candidate> {
    let projects = matcher.fingerprint();
    let wanted: HashSet<&PathBuf> = files.iter().collect();
    let prior = {
        let mut kept = kept.lock().unwrap();
        kept.retain(|path, parsed| {
            parsed.cutoff == cutoff && parsed.projects == projects && wanted.contains(path)
        });
        let prior: HashMap<PathBuf, Parsed> = std::mem::take(&mut *kept);
        Mutex::new(prior)
    };
    let parsed = parse_files_parallel(files, |path| {
        let before = prior.lock().unwrap().remove(path);
        parse_from(path, before, matcher, cutoff, projects)
            .map(|parsed| (path.to_path_buf(), parsed))
            .into_iter()
            .collect()
    });
    let mut kept = kept.lock().unwrap();
    let mut candidates = Vec::new();
    for (path, parsed) in parsed {
        candidates.extend(parsed.messages.values().cloned());
        kept.insert(path, parsed);
    }
    candidates
}

fn parse_from(
    path: &Path,
    before: Option<Parsed>,
    matcher: &ProjectMatcher,
    cutoff: Option<i64>,
    projects: u64,
) -> Option<Parsed> {
    let mut file = File::open(path).ok()?;
    let written = written_at(&file);
    let len = file.metadata().ok()?.len();
    let mut parsed = match before {
        Some(before) if before.written == written && before.read <= len => before,
        _ => Parsed {
            cutoff,
            projects,
            written,
            read: 0,
            messages: HashMap::new(),
        },
    };
    if parsed.read < len {
        file.seek(SeekFrom::Start(parsed.read)).ok()?;
        parsed.read += parse_claude_lines(
            path,
            written,
            BufReader::new(file),
            matcher,
            cutoff,
            &mut parsed.messages,
        );
    }
    Some(parsed)
}

#[cfg(test)]
#[path = "agent_usage_claude_kept_tests.rs"]
mod tests;
