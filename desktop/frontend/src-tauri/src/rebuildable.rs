//! The folders of a project that come back by themselves once they are gone: what
//! a build makes, and what the next Start installs. Only a folder that nothing
//! else explains is taken: `target` beside a Cargo.toml, `build` beside a Gradle
//! file, or one that Cargo or Xcode left its mark in, whatever it's called. One
//! that Git tracks something in, or would offer to add a file from, stays, and so
//! do the finished releases in one (releases.rs).
use crate::claude_dirs::modified;
use crate::copy_prune::copied_whole;
use crate::copy_space::{freeable_dir, DEPENDENCIES};
use crate::project_size::{self, Found, Step};
use crate::{foldersize, releases};
use std::cell::Cell;
use std::ffi::OsStr;
use std::fs::Metadata;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Kind {
    Build,
    Packages,
}

fn kind(dir: &Path, name: &str) -> Option<Kind> {
    let beside = |files: &[&str]| {
        dir.parent()
            .is_some_and(|p| files.iter().any(|f| p.join(f).is_file()))
    };
    let gradle = || {
        beside(&[
            "build.gradle",
            "build.gradle.kts",
            "settings.gradle",
            "settings.gradle.kts",
        ])
    };
    let made = match name {
        DEPENDENCIES => return freeable_dir(dir, name).then_some(Kind::Packages),
        "build" | ".gradle" => gradle(),
        ".build" => beside(&["Package.swift"]),
        "DerivedData" => releases::looks_like_xcode(dir),
        _ => freeable_dir(dir, name) || made_by(dir).is_some(),
    };
    made.then_some(Kind::Build)
}

/// The tool that says it builds in `dir`: agents often give that folder a name of
/// their own. None for one with a finished app in it, which stays as it is.
pub(crate) fn made_by(dir: &Path) -> Option<&'static str> {
    let cargo = || dir.join(".rustc_info.json").is_file() && dir.join("CACHEDIR.TAG").is_file();
    let xcode = || releases::looks_like_xcode(dir) && dir.join("Build").is_dir();
    let tool = match () {
        _ if cargo() => "Cargo",
        _ if xcode() => "Xcode",
        _ => return None,
    };
    releases::kept_in(dir).is_empty().then_some(tool)
}

#[derive(Debug, PartialEq)]
pub(crate) struct Folder {
    /// Relative to the project's root.
    pub path: PathBuf,
    pub kind: Kind,
    /// What deleting it frees.
    pub bytes: u64,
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
