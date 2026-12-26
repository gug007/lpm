// How much disk a project's folder takes, and how much of that a reinstall or a
// build would recreate, for the Archive page. The walk never follows a symlink,
// and an answer is kept for a few minutes so reopening the page doesn't walk
// node_modules again.
use crate::config;
use crate::rt::AppHandle;
use crate::ttl_cache::TtlCache;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::ffi::OsStr;
use std::fs::{DirEntry, Metadata};
use std::path::{Path, PathBuf};
use std::time::Duration;

static SIZES: TtlCache<PathBuf, Sized> = TtlCache::new(Duration::from_secs(300));

/// Folders an install recreates, whatever the project.
const ALWAYS: &[&str] = &[
    "node_modules",
    ".venv",
    "__pycache__",
    ".next",
    ".nuxt",
    ".turbo",
    ".svelte-kit",
    ".parcel-cache",
];
/// Build output by convention only: counted when git tracks nothing inside.
const IF_UNTRACKED: &[&str] = &["target", "dist", "build", "venv"];

#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Sized {
    pub bytes: u64,
    /// Rebuildable folders, as paths relative to the root, with their sizes.
    pub rebuildable: Vec<(PathBuf, u64)>,
}

fn file_len(_: &Path, meta: &Metadata) -> u64 {
    meta.len()
}

/// Whether these are the entries of a folder Git keeps its data in: a `.git`, a
/// bare repository or a submodule's. A branch called `build/ci` is a folder
/// named `build` in there.
fn is_git_data(dir: &Path, entries: &[DirEntry]) -> bool {
    let has = |name: &str| entries.iter().any(|e| e.file_name() == OsStr::new(name));
    dir.file_name() == Some(OsStr::new(".git")) || (has("HEAD") && has("objects") && has("refs"))
}

/// What [`search`] does with a folder it comes to.
pub(crate) enum Step<K> {
    Enter,
    /// Hand it over whole, unless it's a checkout of its own, as a `dist` that
    /// publishes a branch can be. That one is entered.
    Take(K),
    Skip,
}

/// What [`search`] comes across.
pub(crate) enum Found<'a, K> {
    File {
        path: &'a Path,
        meta: &'a Metadata,
        /// One of Git's own files.
        git: bool,
    },
    /// A folder that was taken, relative to the root.
    Folder(PathBuf, K),
}

/// Go through `root` once, handing `each` its files and the folders `pick`
/// takes. It isn't asked where Git keeps its data. Folders that can't be read
/// count as empty.
pub(crate) fn search<K>(
    root: &Path,
    pick: impl Fn(&Path, &str) -> Step<K>,
    mut each: impl FnMut(Found<'_, K>),
) {
    let mut stack = vec![(root.to_path_buf(), false)];
    while let Some((dir, in_git)) = stack.pop() {
        let Ok(entries) = std::fs::read_dir(&dir) else {
            continue;
        };
        let entries: Vec<DirEntry> = entries.flatten().collect();
        let git = in_git || (dir != root && is_git_data(&dir, &entries));
        for entry in entries {
            // DirEntry::metadata doesn't follow symlinks, so a link to a folder
            // outside the project (or back up into it) is never walked.
            let Ok(meta) = entry.metadata() else { continue };
            let path = entry.path();
            if meta.is_file() {
                let (path, meta) = (&path, &meta);
                each(Found::File { path, meta, git });
                continue;
            }
            if !meta.is_dir() {
                continue;
            }
            let step = match entry.file_name().to_str() {
                Some(name) if !git => pick(&path, name),
                _ => Step::Enter,
            };
            match step {
                Step::Skip => {}
                Step::Take(kind) if !path.join(".git").exists() => {
                    let rel = path.strip_prefix(root).unwrap_or(&path);
                    each(Found::Folder(rel.to_path_buf(), kind));
                }
                _ => stack.push((path, git)),
            }
        }
    }
}

/// The bytes of every file in `dir`, each by `size_of`.
pub(crate) fn sum(dir: &Path, size_of: impl Fn(&Path, &Metadata) -> u64) -> u64 {
    let mut total = 0;
    let enter = |_: &Path, _: &str| Step::<()>::Enter;
    search(dir, enter, |found| {
        if let Found::File { path, meta, .. } = found {
            total += size_of(path, meta);
        }
    });
    total
}

/// What the finished releases in the build folder `dir` take, which stay there.
fn releases(dir: &Path) -> u64 {
    let size = |kept: &PathBuf| match std::fs::symlink_metadata(kept) {
        Ok(meta) if meta.is_file() => file_len(kept, &meta),
        _ => sum(kept, file_len),
    };
    crate::releases::kept_in(dir).iter().map(size).sum()
}

/// The bytes of `root`'s files, each by `size_of`, and every folder `pick` takes
/// with its own bytes, included in the total. See [`search`].
pub(crate) fn walk(
    root: &Path,
    pick: impl Fn(&Path, &str) -> bool,
    size_of: impl Fn(&Path, &Metadata) -> u64,
) -> (u64, Vec<(PathBuf, u64)>) {
    let mut total = 0u64;
    let mut picked: Vec<(PathBuf, u64)> = Vec::new();
    let step = |dir: &Path, name: &str| match pick(dir, name) {
        true => Step::Take(()),
        false => Step::Enter,
    };
    search(root, step, |found| match found {
        Found::File { path, meta, .. } => total += size_of(path, meta),
        Found::Folder(rel, ()) => {
            let bytes = sum(&root.join(&rel), &size_of);
            total += bytes;
            picked.push((rel, bytes));
        }
    });
    (total, picked)
}

fn candidate(name: &str) -> bool {
    ALWAYS.contains(&name) || IF_UNTRACKED.contains(&name)
}

/// What a folder outside every git repository counts as.
#[derive(Clone, Copy, PartialEq)]
enum NoGit {
    Tracked,
    Untracked,
}

/// The paths among `dirs` that git tracks something inside. A repository says
/// nothing about one nested in it, so each folder is asked of its own. A
/// repository that can't answer counts as tracking them all.
fn tracked(root: &Path, dirs: &[PathBuf], no_git: NoGit) -> Vec<PathBuf> {
    listed(root, dirs, no_git, &[])
}

/// [`tracked`], and the ones holding a file Git would offer to add: someone may
/// have put it there.
pub(crate) fn known_to_git(root: &Path, dirs: &[PathBuf]) -> Vec<PathBuf> {
    let new_files = ["--cached", "--others", "--exclude-standard"];
    listed(root, dirs, NoGit::Untracked, &new_files)
}

fn listed(root: &Path, dirs: &[PathBuf], no_git: NoGit, which: &[&str]) -> Vec<PathBuf> {
    let mut by_repo: BTreeMap<PathBuf, Vec<&PathBuf>> = BTreeMap::new();
    for dir in dirs {
        by_repo
            .entry(repository_of(root, dir))
            .or_default()
            .push(dir);
    }
    let mut out = Vec::new();
    for (repo, dirs) in by_repo {
        let at = root.join(&repo);
        let inside: Vec<&Path> = dirs
            .iter()
            .map(|d| d.strip_prefix(&repo).unwrap_or(d))
            .collect();
        let inside_args: Vec<_> = inside.iter().map(|d| d.to_string_lossy()).collect();
        let mut args = vec!["--literal-pathspecs", "ls-files", "-z"];
        args.extend(which);
        args.push("--");
        args.extend(inside_args.iter().map(|d| &**d));
        match crate::git::git_out(&at.to_string_lossy(), &args) {
            Ok(listed) => out.extend(
                dirs.iter()
                    .zip(&inside)
                    .filter(|(_, d)| listed.split('\0').any(|f| Path::new(f).starts_with(d)))
                    .map(|(dir, _)| (*dir).clone()),
            ),
            Err(_) if no_git == NoGit::Untracked && !in_git(&at) => {}
            Err(_) => out.extend(dirs.into_iter().cloned()),
        }
    }
    out
}

/// The repository `dir` is in, relative to `root`: the nearest folder above it
/// with a `.git`, or `root` itself.
fn repository_of(root: &Path, dir: &Path) -> PathBuf {
    dir.ancestors()
        .skip(1)
        .find(|up| root.join(up).join(".git").exists())
        .unwrap_or(Path::new(""))
        .to_path_buf()
}

fn in_git(dir: &Path) -> bool {
    dir.ancestors().any(|up| up.join(".git").exists())
}

/// Walk `root` once: its size, and each rebuildable folder with its own.
/// A rebuildable folder is never searched for more of them.
pub(crate) fn measure(root: &Path) -> Sized {
    let (total, found) = walk(root, |_, name| candidate(name), file_len);
    let conditional: Vec<PathBuf> = found
        .iter()
        .map(|(p, _)| p)
        .filter(|p| {
            p.file_name()
                .and_then(|n| n.to_str())
                .is_some_and(|n| IF_UNTRACKED.contains(&n))
        })
        .cloned()
        .collect();
    let kept = tracked(root, &conditional, NoGit::Tracked);
    let mut rebuildable: Vec<(PathBuf, u64)> = found
        .into_iter()
        .filter(|(rel, _)| !kept.contains(rel))
        .map(|(rel, bytes)| {
            let stays = releases(&root.join(&rel));
            (rel, bytes.saturating_sub(stays))
        })
        .filter(|(_, bytes)| *bytes > 0)
        .collect();
    rebuildable.sort_by(|a, b| b.1.cmp(&a.1));
    Sized {
        bytes: total,
        rebuildable,
    }
}

/// The project's folder on this machine; none for an SSH project or a folder
/// that's gone.
pub(crate) fn local_root(name: &str) -> Result<Option<PathBuf>, String> {
    let (root, is_remote) = config::project_root(name)?;
    let root = PathBuf::from(root.trim());
    Ok((!is_remote && !root.as_os_str().is_empty() && root.is_dir()).then_some(root))
}

/// Measure `root` afresh next time, after something under it was freed.
pub(crate) fn forget(root: &Path) {
    SIZES.forget(&root.to_path_buf());
}

fn measured(root: &Path) -> Sized {
    SIZES.get_or(root.to_path_buf(), || measure(root))
}

/// The size of the project's folder on this machine.
#[tauri::command(async)]
pub fn project_disk_size(name: String) -> Result<Option<u64>, String> {
    Ok(local_root(&name)?.map(|root| measured(&root).bytes))
}

/// The folder's size with what a reinstall or build would recreate:
/// `{ bytes, rebuildable: [{ path, bytes }] }`, biggest first.
#[tauri::command(async)]
pub fn project_size_breakdown(name: String) -> Result<Option<Value>, String> {
    Ok(local_root(&name)?.map(|root| {
        let sized = measured(&root);
        json!({
            "bytes": sized.bytes,
            "rebuildable": sized.rebuildable.iter().map(|(path, bytes)| json!({
                "path": path.to_string_lossy(),
                "bytes": bytes,
            })).collect::<Vec<_>>(),
        })
    }))
}

/// Move an archived project's rebuildable folders to the Trash and answer with
/// the bytes freed. The folders are found again here, never taken from the
/// caller, and only an archived project nothing is using qualifies.
#[tauri::command(async)]
pub fn free_project_space(app: AppHandle, name: String) -> Result<u64, String> {
    if !crate::project_archive::hidden_names().contains(&name) {
        return Err(format!("{name:?} isn't archived"));
    }
    let Some(root) = local_root(&name)? else {
        return Ok(0);
    };
    let found = measure(&root).rebuildable;
    let done = crate::inuse::while_idle(&app, &name, &root, |still_idle| {
        free_each(found, still_idle, |rel| {
            let dir = root.join(rel);
            let trash = |path: &Path| {
                crate::trash::move_to_trash(path).map_err(|e| format!("{}: {e}", rel.display()))
            };
            crate::releases::remove_around(&dir, &crate::releases::kept_in(&dir), &trash)
        })
    });
    crate::copy_space::forget(&root);
    done
}

/// Remove each of `folders` while nothing uses the project, answering with the
/// bytes freed. It stops at the first sign of use. An error says when some of
/// them went all the same.
fn free_each(
    folders: Vec<(PathBuf, u64)>,
    still_idle: &dyn Fn() -> Result<(), String>,
    remove: impl Fn(&Path) -> Result<(), String>,
) -> Result<u64, String> {
    let (freed, problem) = remove_each(folders, still_idle, remove);
    outcome(freed, problem)
}

pub(crate) fn outcome(freed: u64, problem: Option<String>) -> Result<u64, String> {
    match problem {
        Some(why) if freed > 0 => Err(format!(
            "{}. Some of its space was freed.",
            why.trim_end_matches('.')
        )),
        Some(why) => Err(why),
        None => Ok(freed),
    }
}

/// The bytes [`free_each`] freed, and why some of `folders` are still there.
pub(crate) fn remove_each(
    folders: Vec<(PathBuf, u64)>,
    still_idle: &dyn Fn() -> Result<(), String>,
    remove: impl Fn(&Path) -> Result<(), String>,
) -> (u64, Option<String>) {
    let mut freed = 0u64;
    let mut failed: Option<String> = None;
    for (rel, bytes) in folders {
        if let Err(why) = still_idle() {
            return (freed, Some(why));
        }
        match remove(&rel) {
            Ok(()) => freed += bytes,
            Err(e) => failed = Some(e),
        }
    }
    (freed, failed)
}

#[cfg(test)]
#[path = "project_size_tests.rs"]
mod tests;
