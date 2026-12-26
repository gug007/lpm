//! The last check before a copy's folder is deleted. The folder comes from the
//! copy's config, which anyone can edit, so a wrong `root` must never reach the
//! home folder, lpm's own data or another project.
use crate::config;
use std::path::{Path, PathBuf};

/// Refuses to delete `root` for the copy `name` unless the folder holds nothing
/// but that copy. One that's already gone passes.
pub(crate) fn ensure_only_copy(name: &str, root: &str) -> Result<(), String> {
    let label = config::project_display_name(name);
    let Some(folder) = resolve(root).map_err(|why| format!("Couldn't delete {label}: {why}"))?
    else {
        return Ok(());
    };
    ensure_not_vital(&folder, &label)?;
    let other = projects_in(&folder)
        .map_err(|e| format!("Couldn't delete {label}: lpm couldn't read your projects: {e}"))?
        .into_iter()
        .find(|(other, _)| other != name);
    match other {
        Some((other, _)) => Err(format!(
            "{label} can't be deleted: its folder {} also holds {}. Check the copy's root in its config.",
            folder.display(),
            config::project_display_name(&other)
        )),
        None => Ok(()),
    }
}

/// The projects on this computer in `folder` or inside it, each with its place
/// there. `folder` is already resolved.
pub(crate) fn projects_in(folder: &Path) -> Result<Vec<(String, PathBuf)>, String> {
    let placed = |name: String| {
        let (root, is_remote) = config::project_root(&name).ok()?;
        let root = Path::new(root.trim());
        let rel = within(folder, root).filter(|_| !is_remote && !root.as_os_str().is_empty())?;
        Some((name, folder.join(rel)))
    };
    Ok(config::try_project_names()?
        .into_iter()
        .filter_map(placed)
        .collect())
}

/// The folders of the projects inside the one in `root`, which is resolved.
pub(crate) fn folders_inside(root: &Path) -> Result<Vec<PathBuf>, String> {
    let all = projects_in(root)?.into_iter().map(|(_, at)| at);
    Ok(all.filter(|at| at != root).collect())
}

/// Refuses to move `root` away when it's the home folder, holds it, or holds
/// lpm's own data.
pub(crate) fn ensure_movable(name: &str, root: &str) -> Result<(), String> {
    let label = config::project_display_name(name);
    match resolve(root).map_err(|why| format!("Couldn't remove {label}: {why}"))? {
        Some(folder) => ensure_not_vital(&folder, &label),
        None => Ok(()),
    }
}

/// The real folder behind `root`; None when nothing is there.
fn resolve(root: &str) -> Result<Option<PathBuf>, String> {
    let path = Path::new(root.trim());
    if path.as_os_str().is_empty() {
        return Ok(None);
    }
    if !path.is_absolute() {
        return Err(format!("its folder {root:?} isn't a full path"));
    }
    match std::fs::symlink_metadata(path) {
        Ok(_) => {}
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(format!("{}: {e}", path.display())),
    }
    dunce::canonicalize(path)
        .map(Some)
        .map_err(|e| format!("{}: {e}", path.display()))
}

fn ensure_not_vital(folder: &Path, label: &str) -> Result<(), String> {
    vital(folder, dirs::home_dir(), &config::lpm_dir()).map_or(Ok(()), |what| {
        Err(format!(
            "{label} can't be deleted: its folder {} {what}. Check its root in its config.",
            folder.display()
        ))
    })
}

fn vital(folder: &Path, home: Option<PathBuf>, lpm: &Path) -> Option<&'static str> {
    if folder.parent().is_none() {
        return Some("is the whole disk");
    }
    let Some(home) = home else {
        return Some("can't be told from your home folder");
    };
    if holds(folder, &home) {
        return Some("is or holds your home folder");
    }
    holds(folder, lpm).then_some("holds lpm's own data")
}

/// Whether `place` is `folder` or lies inside it. `folder` is already resolved.
pub(crate) fn holds(folder: &Path, place: &Path) -> bool {
    within(folder, place).is_some()
}

/// `path` with its links followed, or as it is when nothing is there.
pub(crate) fn real(path: &Path) -> PathBuf {
    dunce::canonicalize(path).unwrap_or_else(|_| path.to_path_buf())
}

/// The way from `folder` down to `place`, when that's where it is.
pub(crate) fn within(folder: &Path, place: &Path) -> Option<PathBuf> {
    let real = real(place);
    let up = real
        .ancestors()
        .find(|up| *up == folder || same_folder(up, folder))?;
    real.strip_prefix(up).ok().map(Path::to_path_buf)
}

/// The same folder under two names, as `/System/Volumes/Data/Users` and `/Users`.
#[cfg(unix)]
fn same_folder(a: &Path, b: &Path) -> bool {
    use std::os::unix::fs::MetadataExt;
    match (std::fs::metadata(a), std::fs::metadata(b)) {
        (Ok(a), Ok(b)) => a.dev() == b.dev() && a.ino() == b.ino(),
        _ => false,
    }
}

#[cfg(not(unix))]
fn same_folder(_: &Path, _: &Path) -> bool {
    false
}

#[cfg(test)]
#[path = "deletable_tests.rs"]
mod tests;
