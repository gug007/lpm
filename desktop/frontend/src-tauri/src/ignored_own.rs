//! The files Git ignores in a copy, such as a `.env`, that its original doesn't have
//! the same. No Git command warns about them, and they go with the folder. What
//! tools write by themselves and ignored folders don't count.
use crate::git::git_out;
use std::path::Path;

/// Files Git ignores that tools write by themselves, by name and by ending.
const WRITTEN: &[&str] = &[".DS_Store", ".eslintcache", "next-env.d.ts"];
const WRITTEN_ENDINGS: &[&str] = &[".log", ".pyc", ".tsbuildinfo"];

/// Where a pattern ignores the files of a build one by one there can be thousands.
const MOST: usize = 500;

/// What Git says about the files in a folder.
#[derive(Debug, Default, PartialEq)]
pub(crate) struct Status {
    pub not_committed: usize,
    /// The files it ignores, but no folders.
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
                if !ignored.ends_with('/') {
                    status.ignored.push(ignored.into());
                }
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

/// Those of the `ignored` files of `folder` that `original` doesn't have the same.
pub(crate) fn own<'a>(
    ignored: &'a [String],
    folder: &'a Path,
    original: &'a Path,
) -> impl Iterator<Item = &'a String> {
    let is_own = |file: &&String| {
        !is_written(file) && is_file_unlike(&folder.join(file), &original.join(file))
    };
    ignored.iter().filter(is_own)
}

/// `ignored` when they've been listed already. `None` when Git can't tell.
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
    Some(own(&ignored, root, original).take(MOST).cloned().collect())
}

fn is_written(file: &str) -> bool {
    let name = file.rsplit('/').next().unwrap_or(file);
    WRITTEN.contains(&name) || WRITTEN_ENDINGS.iter().any(|end| name.ends_with(end))
}

/// Whether `own` is a file with something else in it than `other`. A link to a folder,
/// such as a shared `node_modules`, or to nothing holds no work.
fn is_file_unlike(own: &Path, other: &Path) -> bool {
    own.is_file() && !crate::peercopy::same_contents(own, other)
}

#[cfg(test)]
#[path = "ignored_own_tests.rs"]
mod tests;
