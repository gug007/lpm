//! A worktree keeps its branch and commits in the folder of the project it was
//! made from. That can be a copy, though the config names only the original.

use crate::config;
use std::path::{Path, PathBuf};

/// Where Git keeps a worktree's data. `None` when `root` is no worktree.
fn git_dir(root: &Path) -> Option<PathBuf> {
    let link = std::fs::read_to_string(root.join(".git")).ok()?;
    Some(root.join(link.trim().strip_prefix("gitdir:")?.trim()))
}

/// The Git folder of the repository a worktree was made from.
pub(crate) fn repository(root: &Path) -> Option<PathBuf> {
    let dir = git_dir(root)?;
    let common = std::fs::read_to_string(dir.join("commondir")).ok()?;
    dunce::canonicalize(dir.join(common.trim())).ok()
}

/// A worktree whose repository was deleted or moved away. Git can't remove it.
pub(crate) fn is_orphan(root: &Path) -> bool {
    git_dir(root).is_some_and(|dir| !dir.exists())
}

fn is_kept_in(folder: &Path, repository: &Path) -> bool {
    dunce::canonicalize(folder).is_ok_and(|folder| repository.starts_with(folder))
}

fn keeps_git_in(folder: &Path, worktree: &Path) -> bool {
    repository(worktree).is_some_and(|repository| is_kept_in(folder, &repository))
}

/// The worktrees that keep their branch and commits in this project's folder.
pub(crate) fn made_from(name: &str) -> Vec<String> {
    let folder_of = |name: &str| config::project_root(name).ok().map(|(root, _)| root);
    let Some(folder) = folder_of(name) else {
        return Vec::new();
    };
    config::duplicates_of(&config::original_of(name))
        .unwrap_or_default()
        .into_iter()
        .filter(|copy| copy != name && config::peek_worktree(copy))
        .filter(|copy| {
            folder_of(copy).is_some_and(|root| keeps_git_in(Path::new(&folder), Path::new(&root)))
        })
        .collect()
}

/// The other copy a worktree in `root` was made from, which keeps its branch.
/// `None` when that is the original.
pub(crate) fn keeper(name: &str, root: &str) -> Option<String> {
    let original = config::peek_parent(name)?;
    let repository = repository(Path::new(root))?;
    let folder_of = |name: &str| config::project_root(name).ok().map(|(root, _)| root);
    // Most often it's the original's own, and no other project has to be read.
    let own = folder_of(&original).and_then(|folder| dunce::canonicalize(folder).ok());
    if own.as_deref() == repository.parent() {
        return None;
    }
    config::duplicates_of(&original)
        .ok()?
        .into_iter()
        .filter(|copy| copy != name && !config::peek_worktree(copy))
        .find(|copy| {
            folder_of(copy).is_some_and(|folder| is_kept_in(Path::new(&folder), &repository))
        })
}

/// Refuses to delete a copy while worktrees made from it would lose their Git.
pub(crate) fn ensure_none_made_from(name: &str) -> Result<(), String> {
    let labels: Vec<String> = made_from(name)
        .iter()
        .map(|worktree| config::project_display_name(worktree))
        .collect();
    match refusal(&labels) {
        Some(why) => Err(why),
        None => Ok(()),
    }
}

fn refusal(worktrees: &[String]) -> Option<String> {
    let names = worktrees.join(", ");
    match worktrees.len() {
        0 => None,
        1 => Some(format!(
            "{names} is a worktree made from this copy, and its branch and commits are kept in this copy's folder. Delete that worktree first."
        )),
        _ => Some(format!(
            "{names} are worktrees made from this copy, and their branches and commits are kept in this copy's folder. Delete those worktrees first."
        )),
    }
}

/// The order to delete several projects in: a worktree goes before the copy it
/// was made from.
pub(crate) fn worktrees_first(mut names: Vec<String>) -> Vec<String> {
    names.sort_by_key(|name| !config::peek_worktree(name));
    names
}

#[cfg(test)]
#[path = "copy_worktrees_tests.rs"]
mod tests;
