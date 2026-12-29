//! The files Git ignores in a copy, such as a `.env`, that its original doesn't have
//! the same. No Git command warns about them, and they go with the folder. What
//! tools write by themselves doesn't count.
use crate::config::{DUPLICATE_SKIP_DIRS, IGNORED_WATCH_DIRS};
use crate::git::git_out;
use std::path::Path;

/// Files Git ignores that tools write by themselves, by name and by ending.
const WRITTEN: &[&str] = &[".DS_Store", ".eslintcache", "next-env.d.ts"];
const WRITTEN_ENDINGS: &[&str] = &[".log", ".pyc", ".tsbuildinfo"];

/// Folders tools fill by themselves, beside the ones config.rs knows.
const WRITTEN_FOLDERS: &[&str] = &[
    ".git",
    ".build",
    ".bundle",
    ".expo",
    ".kotlin",
    ".playwright-cli",
    ".playwright-mcp",
    ".ruff_cache",
    ".terraform",
    ".tox",
    ".wrangler",
    "DerivedData",
    "Pods",
    "coverage",
    "playwright-report",
    "test-results",
    "tmp",
    "xcuserdata",
];
/// Those of them whose name is an everyday word. In a folder that isn't written by a
/// tool they can be anyone's, such as `data/out`.
const EVERYDAY: &[&str] = &[
    "build", "coverage", "dist", "out", "target", "tmp", "vendor",
];

/// Where a pattern ignores the files of a build one by one there can be thousands.
const MOST: usize = 500;
/// What one look goes through at most. Past that nobody can say that nothing is lost.
const MOST_ENTRIES: usize = 10_000;
const MOST_READ: u64 = 256 << 20;

/// What Git says about the files in a folder.
#[derive(Debug, Default, PartialEq)]
pub(crate) struct Status {
    pub not_committed: usize,
    /// What it ignores. A folder ignored as a whole ends in a slash.
    pub ignored: Vec<String>,
}

impl Status {
    /// Of the repository around `folder`. Doesn't go through the folders Git ignores.
    pub(crate) fn read(folder: &Path) -> Result<Self, String> {
        let args = [
            "--no-optional-locks",
            "status",
            "--porcelain",
            "-z",
            "--ignored=matching",
            "--untracked-files=normal",
            "--ignore-submodules=none",
        ];
        git_out(&folder.to_string_lossy(), &args).map(|said| Self::of(&said))
    }

    /// From `status --porcelain -z`.
    pub(crate) fn of(said: &str) -> Self {
        let mut status = Status::default();
        let mut lines = said.split_terminator('\0');
        while let Some(line) = lines.next() {
            if let Some(ignored) = line.strip_prefix("!! ") {
                status.ignored.push(ignored.into());
                continue;
            }
            status.not_committed += 1;
            // Followed by what the file was called before.
            if line.chars().take(2).any(|how| matches!(how, 'R' | 'C')) {
                lines.next();
            }
        }
        status
    }
}

/// The files among the `ignored` of `folder`, and in the folders among them, that
/// `original` doesn't have the same. `None` when there was too much to go through and
/// none was found.
pub(crate) fn own(ignored: &[String], folder: &Path, original: &Path) -> Option<Vec<String>> {
    let mut look = Look {
        folder,
        original,
        found: Vec::new(),
        entries: MOST_ENTRIES,
        read: MOST_READ,
        is_cut: false,
    };
    for one in ignored {
        match one.strip_suffix('/') {
            Some(dir) if is_written_folder(dir) => {}
            Some(dir) => look.through(dir),
            None => look.at(one),
        }
    }
    (!look.is_cut || !look.found.is_empty()).then_some(look.found)
}

/// `ignored` when they've been listed already. `None` when Git can't tell, or `own`.
pub(crate) fn of_copy(
    root: &str,
    original: &str,
    ignored: Option<Vec<String>>,
) -> Option<Vec<String>> {
    let (root, original) = (Path::new(root), Path::new(original));
    let ignored = match ignored {
        Some(ignored) => ignored,
        None => Status::read(root).ok()?.ignored,
    };
    own(&ignored, root, original)
}

struct Look<'a> {
    folder: &'a Path,
    original: &'a Path,
    found: Vec<String>,
    /// How many more entries of folders, and bytes of files, it may go through.
    entries: usize,
    read: u64,
    is_cut: bool,
}

impl Look<'_> {
    /// A link holds no work of its own, so none is followed.
    fn through(&mut self, dir: &str) {
        let mut waiting = vec![dir.to_string()];
        while let Some(dir) = waiting.pop() {
            if self.found.len() >= MOST {
                return;
            }
            let Ok(read) = std::fs::read_dir(self.folder.join(&dir)) else {
                self.is_cut = true;
                return;
            };
            let mut inside: Vec<_> = read.flatten().take(self.entries + 1).collect();
            let Some(left) = self.entries.checked_sub(inside.len()) else {
                (self.entries, self.is_cut) = (0, true);
                return;
            };
            self.entries = left;
            // Two looks at the same files are compared, so they go in one order.
            inside.sort_by_key(|entry| entry.file_name());
            for entry in inside {
                let name = entry.file_name();
                let name = name.to_string_lossy();
                let path = format!("{dir}/{name}");
                match entry.file_type() {
                    Ok(kind) if kind.is_file() => self.at(&path),
                    Ok(kind) if kind.is_dir() => {
                        if EVERYDAY.contains(&&*name) || !is_written_folder(&name) {
                            waiting.push(path);
                        }
                    }
                    _ => {}
                }
            }
        }
    }

    fn at(&mut self, file: &str) {
        if self.found.len() >= MOST || is_written(file) {
            return;
        }
        match self.is_unlike(&self.folder.join(file), &self.original.join(file)) {
            Some(true) => self.found.push(file.into()),
            Some(false) => {}
            None => self.is_cut = true,
        }
    }

    /// Whether `own` is a file with something else in it than `other`. A link to a
    /// folder, such as a shared `node_modules`, or to nothing holds no work. `None`
    /// when telling takes reading too much.
    fn is_unlike(&mut self, own: &Path, other: &Path) -> Option<bool> {
        let Some(mine) = own.metadata().ok().filter(|meta| meta.is_file()) else {
            return Some(false);
        };
        let Ok(theirs) = other.metadata() else {
            return Some(true);
        };
        if !theirs.is_file() || mine.len() != theirs.len() {
            return Some(true);
        }
        // Cloning a file keeps its date, so one nobody wrote in isn't read.
        if matches!((mine.modified(), theirs.modified()), (Ok(a), Ok(b)) if a == b) {
            return Some(false);
        }
        self.read = self.read.checked_sub(mine.len())?;
        Some(!crate::peercopy::same_contents(own, other))
    }
}

fn is_written(file: &str) -> bool {
    let name = file.rsplit('/').next().unwrap_or(file);
    WRITTEN.contains(&name) || WRITTEN_ENDINGS.iter().any(|end| name.ends_with(end))
}

/// Whether `dir` is such a folder, or is in one: `tmp/cache`.
fn is_written_folder(dir: &str) -> bool {
    let known = [WRITTEN_FOLDERS, IGNORED_WATCH_DIRS, DUPLICATE_SKIP_DIRS];
    dir.split('/')
        .any(|name| known.iter().any(|names| names.contains(&name)))
}

#[cfg(test)]
#[path = "ignored_own_tests.rs"]
mod tests;
