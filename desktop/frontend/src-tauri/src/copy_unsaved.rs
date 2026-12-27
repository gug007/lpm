//! Why `lpm remove` won't delete a copy yet: work that would go with it, counted as
//! the delete dialog counts it (src/copyCheck.ts). The dialog can leave the choice
//! to whoever reads it; a command deletes at once, so it needs `--force`.
use crate::config;
use crate::copy_only_here::{self, OnlyHere};
use crate::git::{git_status_and_files, ChangedFile};
use std::collections::HashSet;

/// `None` when nothing is lost with the project `name`: every change is somewhere
/// else too, its folder has no repository to tell by, or it's no copy on this
/// computer, whose folder stays.
pub(crate) fn refusal(name: &str) -> Option<String> {
    config::peek_parent(name)?;
    let (root, is_remote) = config::project_root(name).ok()?;
    if is_remote || root.trim().is_empty() {
        return None;
    }
    let lost = lost_with(
        &root,
        || copy_only_here::of_project(name),
        || {
            crate::pull_request::branch_pull_request(root.clone())
                .is_some_and(|pr| pr.state == "MERGED" && pr.head_merged)
        },
    );
    said(&config::project_display_name(name), &root, lost)
}

/// What only the folder at `root` has. `None` when Git can't tell. `merged` is asked
/// only when a commit checked out there would be lost: a squash leaves it on no
/// branch, though its pull request has it.
fn lost_with(
    root: &str,
    only_here: impl FnOnce() -> Option<OnlyHere>,
    merged: impl FnOnce() -> bool,
) -> Option<Vec<String>> {
    let (status, files) = git_status_and_files(root);
    if status.unreadable {
        return None;
    }
    if !status.is_git_repo {
        return Some(Vec::new());
    }
    let mut only = only_here()?;
    if only.commits > only.off_head && merged() {
        only.commits = only.off_head;
    }
    Some(listed(&files, &only))
}

fn listed(files: &[ChangedFile], only: &OnlyHere) -> Vec<String> {
    let (untracked, changed): (Vec<_>, Vec<_>) =
        files.iter().partition(|f| f.status == "untracked");
    let paths = |files: Vec<&ChangedFile>| {
        let paths: HashSet<&str> = files.iter().map(|f| f.path.as_str()).collect();
        paths.len() as u64
    };
    [
        (paths(changed), "uncommitted file", "uncommitted files"),
        (paths(untracked), "untracked file", "untracked files"),
        (only.stashes, "stash", "stashes"),
        (
            only.commits,
            "commit found nowhere else",
            "commits found nowhere else",
        ),
    ]
    .into_iter()
    .filter(|(n, ..)| *n > 0)
    .map(|(n, one, many)| format!("{n} {}", if n == 1 { one } else { many }))
    .collect()
}

/// On one line, as every reply on the socket is.
fn said(label: &str, root: &str, lost: Option<Vec<String>>) -> Option<String> {
    let Some(lost) = lost else {
        return Some(format!(
            "{label} wasn't removed: Git couldn't read {root}, so lpm can't tell whether it holds unsaved work. Look in that folder first, or use --force to delete it anyway."
        ));
    };
    let list = match lost.as_slice() {
        [] => return None,
        [one] => one.clone(),
        [most @ .., last] => format!("{} and {last}", most.join(", ")),
    };
    Some(format!(
        "{label} wasn't removed: it has {list}. Save that work first, or use --force to delete it for good."
    ))
}

#[cfg(test)]
#[path = "copy_unsaved_tests.rs"]
mod tests;
