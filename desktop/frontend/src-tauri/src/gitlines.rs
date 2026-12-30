//! How many lines a project's uncommitted changes add and remove, for the phone's
//! terminal header and the desktop's Commit button and dialog. Counted the way
//! the desktop's Review diffs each file: a tracked file against HEAD, a rename
//! against its old path, an untracked file as wholly added, a binary file as
//! nothing.
use crate::git::ChangedFile;
use crate::gitpaths::Place;
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::io::Read;
use std::path::Path;

/// How much of an untracked file is read to count its lines, so a huge log left
/// in the tree can't stall the snapshot.
const UNTRACKED_READ_CAP: u64 = 4 * 1024 * 1024;

/// Git's own test for binary content: a NUL byte near the start.
const BINARY_SNIFF: usize = 8000;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiffStat {
    pub files: usize,
    pub lines_added: u64,
    pub lines_removed: u64,
}

#[tauri::command(async)]
pub fn git_diff_stat(cwd: String) -> DiffStat {
    let files = crate::git::git_changed_files(cwd.clone());
    let (lines_added, lines_removed) = line_totals(&cwd, &files);
    DiffStat {
        files: files.len(),
        lines_added,
        lines_removed,
    }
}

#[derive(Debug, Serialize)]
pub struct FileLines {
    pub path: String,
    pub added: u64,
    pub removed: u64,
}

#[tauri::command(async)]
pub fn git_file_line_counts(cwd: String) -> Vec<FileLines> {
    let files = crate::git::git_changed_files(cwd.clone());
    file_lines(&cwd, &files)
}

pub fn line_totals(cwd: &str, files: &[ChangedFile]) -> (u64, u64) {
    file_lines(cwd, files)
        .iter()
        .fold((0, 0), |(a, r), f| (a + f.added, r + f.removed))
}

fn file_lines(cwd: &str, files: &[ChangedFile]) -> Vec<FileLines> {
    let tracked: HashSet<&str> = files
        .iter()
        .filter(|f| f.status != "untracked")
        .map(|f| f.path.as_str())
        .collect();
    let mut counts = tracked_counts(cwd, &tracked);
    files
        .iter()
        .map(|f| {
            let (added, removed) = if f.status == "untracked" {
                (untracked_lines(&Path::new(cwd).join(&f.path)), 0)
            } else {
                counts.remove(f.path.as_str()).unwrap_or((0, 0))
            };
            FileLines {
                path: f.path.clone(),
                added,
                removed,
            }
        })
        .collect()
}

fn tracked_counts(cwd: &str, tracked: &HashSet<&str>) -> HashMap<String, (u64, u64)> {
    if tracked.is_empty() {
        return HashMap::new();
    }
    crate::githeaddiff::diff_head(cwd, &["--numstat", "-M", "-z"], &[])
        .map(|out| parse_numstat(&out, &Place::of(cwd), tracked))
        .unwrap_or_default()
}

/// Each listed path's `git diff --numstat -z` counts; a binary file's are nothing.
fn parse_numstat(
    raw: &str,
    place: &Place,
    tracked: &HashSet<&str>,
) -> HashMap<String, (u64, u64)> {
    numstat_entries_z(raw)
        .into_iter()
        .map(|(added, removed, path)| {
            let count = (added.unwrap_or(0), removed.unwrap_or(0));
            (place.from_top(path), count)
        })
        .filter(|(path, _)| tracked.contains(path.as_str()))
        .collect()
}

/// Walk `--numstat -z` output as (added, removed, path): `added\tremoved\tpath\0`,
/// or for a rename `added\tremoved\t\0old\0new\0`, listed under its new path.
/// Binary files count `-`.
pub(crate) fn numstat_entries_z(raw: &str) -> Vec<(Option<u64>, Option<u64>, &str)> {
    let mut fields = raw.split('\0');
    let mut entries = Vec::new();
    while let Some(row) = fields.next() {
        let mut cols = row.splitn(3, '\t');
        let (Some(added), Some(removed), Some(path)) = (cols.next(), cols.next(), cols.next())
        else {
            continue;
        };
        let path = if path.is_empty() {
            fields.nth(1).unwrap_or_default()
        } else {
            path
        };
        entries.push((added.parse().ok(), removed.parse().ok(), path));
    }
    entries
}

fn untracked_lines(path: &Path) -> u64 {
    // Git keeps a link as one line, the path it points to.
    if path.symlink_metadata().is_ok_and(|m| m.is_symlink()) {
        return 1;
    }
    let Ok(file) = std::fs::File::open(path) else {
        return 0;
    };
    let mut bytes = Vec::new();
    if file
        .take(UNTRACKED_READ_CAP)
        .read_to_end(&mut bytes)
        .is_err()
    {
        return 0;
    }
    count_lines(&bytes)
}

fn count_lines(bytes: &[u8]) -> u64 {
    if bytes.iter().take(BINARY_SNIFF).any(|&b| b == 0) {
        return 0;
    }
    let newlines = bytes.iter().filter(|&&b| b == b'\n').count() as u64;
    newlines + u64::from(bytes.last().is_some_and(|&b| b != b'\n'))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn numstat_counts_listed_paths_only() {
        let raw = "3\t1\tsrc/a.rs\0-\t-\tlogo.png\010\t0\tnew name.txt\00\t7\told.txt\0";
        let tracked: HashSet<&str> = ["src/a.rs", "logo.png", "new name.txt"].into();
        let counts = parse_numstat(raw, &Place::of(""), &tracked);
        assert_eq!(counts.len(), 3);
        assert_eq!(counts["src/a.rs"], (3, 1));
        assert_eq!(counts["logo.png"], (0, 0));
        assert_eq!(counts["new name.txt"], (10, 0));
    }

    #[test]
    fn a_rename_counts_its_own_changes_under_its_new_path() {
        let raw = "1\t0\t\0test.sh\0tools/run tests.sh\02\t2\tsrc/a.rs\0";
        let tracked: HashSet<&str> = ["tools/run tests.sh", "src/a.rs"].into();
        let counts = parse_numstat(raw, &Place::of(""), &tracked);
        assert_eq!(counts["tools/run tests.sh"], (1, 0));
        assert_eq!(counts["src/a.rs"], (2, 2));
        assert!(!counts.contains_key("test.sh"));
    }

    #[test]
    fn numstat_of_nothing_is_empty() {
        assert!(parse_numstat("", &Place::of(""), &["a"].into()).is_empty());
    }

    #[test]
    fn counts_lines_with_or_without_a_final_newline() {
        assert_eq!(count_lines(b""), 0);
        assert_eq!(count_lines(b"one\ntwo\n"), 2);
        assert_eq!(count_lines(b"one\ntwo"), 2);
    }

    #[cfg(unix)]
    #[test]
    fn a_link_counts_as_one_line_wherever_it_points() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("notes.md"), "one\ntwo\nthree\n").unwrap();
        assert_eq!(untracked_lines(&dir.path().join("notes.md")), 3);
        for (link, target) in [("link", "notes.md"), ("dangling", "gone.md")] {
            let link = dir.path().join(link);
            std::os::unix::fs::symlink(target, &link).unwrap();
            assert_eq!(untracked_lines(&link), 1, "{target}");
        }
    }

    #[test]
    fn binary_files_count_nothing() {
        assert_eq!(count_lines(b"PNG\0\x01\x02\n\n"), 0);
    }
}
