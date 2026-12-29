//! Why `lpm remove` won't delete a copy yet: work that would go with it, counted as
//! the delete dialog counts it (src/copyCheck.ts). The dialog can leave the choice
//! to whoever reads it; a command deletes at once, so it needs `--force`.
use crate::config;
use crate::copy_only_here::{self, OnlyHere};
use crate::git::{git_status_and_files, ChangedFile};
use std::collections::HashSet;

/// `None` when nothing is lost with the project `name`: every change is somewhere
/// else too, its folder has no repository to tell by, or it's no copy on this
/// computer, whose folder stays. `keeps_branch` leaves a worktree's branch and the
/// commits on it.
pub(crate) fn refusal(name: &str, keeps_branch: bool) -> Option<String> {
    let (root, lost) = look(name, keeps_branch)?;
    said(&config::project_display_name(name), &root, lost)
}

/// `web-a1 has 1 untracked file`, for a removal that takes several copies at once.
/// `None` as for [`refusal`].
pub(crate) fn holds(name: &str) -> Option<String> {
    let (root, lost) = look(name, false)?;
    held(&config::project_display_name(name), &root, lost)
}

fn held(label: &str, root: &str, lost: Option<Vec<String>>) -> Option<String> {
    let Some(lost) = lost else {
        return Some(format!(
            "Git couldn't read {root}, so lpm can't tell whether {label} holds unsaved work"
        ));
    };
    Some(format!("{label} has {}", in_words(&lost)?))
}

/// The copy's folder and what would be lost with it.
fn look(name: &str, keeps_branch: bool) -> Option<(String, Option<Vec<String>>)> {
    config::peek_parent(name)?;
    let root = crate::gitbring::local_root(name).ok()?;
    let lost = lost_with(
        &root,
        || {
            copy_only_here::with_ignored(name, None).map(|only| match keeps_branch {
                true => only.without_branch(),
                false => only,
            })
        },
        || crate::pull_request::branch_pull_request(root.clone()).is_some_and(|pr| pr.head_merged),
    );
    Some((root, lost))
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
    let paths = |untracked: bool| {
        let of_kind = files
            .iter()
            .filter(|f| (f.status == "untracked") == untracked);
        let paths: HashSet<&str> = of_kind.map(|f| f.path.as_str()).collect();
        paths.len() as u64
    };
    [
        (paths(false), "uncommitted file", "uncommitted files"),
        (paths(true), "untracked file", "untracked files"),
        (only.stashes, "stash", "stashes"),
        (
            only.commits,
            "commit found nowhere else",
            "commits found nowhere else",
        ),
        (
            only.ignored.as_ref().map_or(0, Vec::len) as u64,
            "ignored file that differs from the original's",
            "ignored files that differ from the original's",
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
    let list = in_words(&lost)?;
    Some(format!(
        "{label} wasn't removed: it has {list}. Save that work first, or use --force to delete it for good."
    ))
}

fn in_words(lost: &[String]) -> Option<String> {
    match lost {
        [] => None,
        [one] => Some(one.clone()),
        [most @ .., last] => Some(format!("{} and {last}", most.join(", "))),
    }
}

#[cfg(test)]
#[path = "copy_unsaved_tests.rs"]
mod tests;
