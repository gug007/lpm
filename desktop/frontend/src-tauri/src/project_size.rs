// How much disk a project's folder takes, and how much of that comes back by
// itself, for the Archive page. The walk never follows a symlink.
use crate::rt::AppHandle;
use crate::{config, copy_space, deletable, disk};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::ffi::OsStr;
use std::fs::{DirEntry, Metadata};
use std::path::{Path, PathBuf};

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

/// The paths among `dirs` that Git tracks something inside, or that hold a file it
/// would offer to add: someone may have put it there. A repository says nothing about
/// one nested in it, so each folder is asked of its own. One that can't answer counts
/// as knowing them all.
pub(crate) fn known_to_git(root: &Path, dirs: &[PathBuf]) -> Vec<PathBuf> {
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
        args.extend(["--cached", "--others", "--exclude-standard", "--"]);
        args.extend(inside_args.iter().map(|d| &**d));
        match crate::git::git_out(&at.to_string_lossy(), &args) {
            Ok(listed) => out.extend(
                dirs.iter()
                    .zip(&inside)
                    .filter(|(_, d)| listed.split('\0').any(|f| Path::new(f).starts_with(d)))
                    .map(|(dir, _)| (*dir).clone()),
            ),
            Err(_) if !in_git(&at) => {}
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

/// The project's folder on this machine; none for an SSH project or a folder
/// that's gone.
pub(crate) fn local_root(name: &str) -> Result<Option<PathBuf>, String> {
    let (root, is_remote) = config::project_root(name)?;
    let root = PathBuf::from(root.trim());
    Ok((!is_remote && !root.as_os_str().is_empty() && root.is_dir()).then_some(root))
}

/// The size of the project's folder on this machine.
#[tauri::command(async)]
pub fn project_disk_size(name: String) -> Result<Option<u64>, String> {
    Ok(local_root(&name)?.map(|root| copy_space::measured(&root).bytes))
}

/// The folder's size with what comes back by itself, by the rules of the Disk space
/// page: `{ bytes, rebuildable: [{ path, bytes }] }`, biggest first. Nothing does in a
/// project that is never to be cleaned.
#[tauri::command(async)]
pub fn project_size_breakdown(name: String) -> Result<Option<Value>, String> {
    Ok(local_root(&name)?.map(|root| {
        let used = copy_space::measured(&root);
        let place = format!("project/{name}");
        let kept = disk::keep::is_kept(&place, Some(&deletable::real(&root)));
        let folders = used.freeable.iter().filter(|_| !kept);
        json!({
            "bytes": used.bytes,
            "rebuildable": folders.map(|(path, bytes)| json!({
                "path": path.to_string_lossy(),
                "bytes": bytes,
            })).collect::<Vec<_>>(),
        })
    }))
}

/// Delete what comes back by itself in an archived project, as the Disk space page
/// does, and answer with the bytes freed. The folders are found again here, never
/// taken from the caller.
#[tauri::command(async)]
pub fn free_project_space(app: AppHandle, name: String) -> Result<u64, String> {
    if !crate::project_archive::hidden_names().contains(&name) {
        return Err(format!("{name:?} isn't archived"));
    }
    disk::clean_project(&app, &name)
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

/// Remove each of `folders` while nothing uses the project, stopping at the first sign
/// of use: the bytes that freed, and why some of them are still there.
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
