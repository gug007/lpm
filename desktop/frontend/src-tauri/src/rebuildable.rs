//! The folders of a project that come back by themselves once they are gone: what
//! a build makes (made.rs), and what the next Start installs. Only a folder that
//! nothing else explains is taken: `target` beside a Cargo.toml, `build` beside a
//! Gradle file, or one that a tool left its mark in, whatever it's called. One
//! that Git tracks something in, or would offer to add a file from, stays, and so
//! do the finished releases in one (releases.rs).
use crate::claude_dirs::modified;
use crate::copy_prune::copied_whole;
use crate::copy_space::{freeable_dir, DEPENDENCIES};
use crate::foldersize::{self, Measured};
use crate::packages_back::{self, PODS, VENV};
use crate::project_size::{self, Found, Step};
use crate::releases;
pub(crate) use made::{holds_file, made_by, MARKS};
use std::cell::Cell;
use std::ffi::OsStr;
use std::fs::Metadata;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

mod made;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Kind {
    Build,
    Packages,
}

fn kind(dir: &Path, name: &str) -> Option<Kind> {
    match name {
        DEPENDENCIES => freeable_dir(dir, name).then_some(Kind::Packages),
        PODS | VENV => packages_back::is_restorable(dir).then_some(Kind::Packages),
        _ => made::is_build(dir, name).then_some(Kind::Build),
    }
}

#[derive(Debug, PartialEq)]
pub(crate) struct Folder {
    /// Relative to the project's root.
    pub path: PathBuf,
    pub kind: Kind,
    /// What deleting it frees.
    pub bytes: u64,
    /// When something in it last changed, or it was put here.
    pub used_at: Option<SystemTime>,
}

#[derive(Debug, Default)]
pub(crate) struct Search {
    pub folders: Vec<Folder>,
    /// When a file of the project last changed, or a build last wrote one.
    pub used_at: Option<SystemTime>,
}

/// The folders in `root` that come back, and when it was last used as far as its
/// own files tell. `others` are the folders of the projects in it, left out.
/// Measuring what's in them is what takes long (see [`find`]).
pub(crate) fn locate(
    root: &Path,
    others: &[PathBuf],
) -> (Vec<(PathBuf, Kind)>, Option<SystemTime>) {
    let newest = Cell::new(None::<SystemTime>);
    let note = |at: Option<SystemTime>| newest.set(newest.get().max(at));
    note(modified(&root.join(".git/logs/HEAD")));

    let mut found: Vec<(PathBuf, Kind)> = Vec::new();
    let pick = |dir: &Path, name: &str| {
        if others.iter().any(|other| other == dir) {
            return Step::Skip;
        }
        match kind(dir, name).filter(|_| !others.iter().any(|other| other.starts_with(dir))) {
            Some(kind) => Step::Take(kind),
            // Git's data, and installed packages, which may need what came with
            // them as it is.
            None if copied_whole(OsStr::new(name)) => Step::Skip,
            None => Step::Enter,
        }
    };
    project_size::search(root, pick, |seen| match seen {
        Found::File { path, meta, git } => {
            if !git && path.file_name().is_some_and(|n| n != ".DS_Store") {
                note(touched(meta));
            }
        }
        Found::Folder(rel, kind) => found.push((rel, kind)),
    });

    let dirs: Vec<PathBuf> = found.iter().map(|(path, _)| path.clone()).collect();
    let kept = project_size::known_to_git(root, &dirs);
    found.retain(|(path, _)| !kept.contains(path));
    (found, newest.get())
}

/// [`locate`], with what each folder takes and the last build counted as use.
pub(crate) fn find(root: &Path, others: &[PathBuf]) -> Search {
    let (found, used_at) = locate(root, others);
    let mut newest = used_at;
    let mut folders: Vec<Folder> = found
        .into_iter()
        .map(|(path, kind)| {
            let dir = root.join(&path);
            let inside = foldersize::measure(&dir, &kept(&dir, kind));
            newest = newest.max(inside.newest);
            Folder {
                path,
                kind,
                bytes: inside.bytes,
                used_at: inside.newest.max(put_here(&dir)),
            }
        })
        .filter(|folder| folder.bytes > 0)
        .collect();
    folders.sort_by_key(|folder| std::cmp::Reverse(folder.bytes));
    Search {
        folders,
        used_at: newest,
    }
}

/// What deleting the build folder `dir` frees, and [`last_change`].
pub(crate) fn measured(dir: &Path) -> Measured {
    let inside = foldersize::measure(dir, &kept(dir, Kind::Build));
    Measured {
        newest: inside.newest.max(put_here(dir)),
        ..inside
    }
}

/// When something in the build folder `dir` last changed, or it was put here.
pub(crate) fn last_change(dir: &Path) -> Option<SystemTime> {
    measured(dir).newest
}

/// A copy's builds keep the times of the ones they were copied from: the folder
/// itself says when they came.
pub(crate) fn put_here(dir: &Path) -> Option<SystemTime> {
    placed(&std::fs::symlink_metadata(dir).ok()?)
}

/// What stays when the folder `dir` goes.
pub(crate) fn kept(dir: &Path, kind: Kind) -> Vec<PathBuf> {
    match kind {
        Kind::Build => releases::kept_in(dir),
        Kind::Packages => Vec::new(),
    }
}

/// When the file changed, or was put here: a copy keeps the times of the files
/// it was made from.
fn touched(meta: &Metadata) -> Option<SystemTime> {
    meta.modified().ok().max(placed(meta))
}

#[cfg(unix)]
fn placed(meta: &Metadata) -> Option<SystemTime> {
    use std::os::unix::fs::MetadataExt;
    let secs = u64::try_from(meta.ctime()).ok()?;
    SystemTime::UNIX_EPOCH.checked_add(std::time::Duration::from_secs(secs))
}

#[cfg(not(unix))]
fn placed(meta: &Metadata) -> Option<SystemTime> {
    meta.created().ok()
}

#[cfg(test)]
#[path = "rebuildable_tests.rs"]
pub(crate) mod tests;
