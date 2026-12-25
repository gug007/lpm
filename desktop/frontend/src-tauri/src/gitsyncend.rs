// How a first sync ends when it doesn't get through: undone, or kept and marked as
// not whole when there is something in it to keep.
use crate::gitbring::{self, Done, Source};
use crate::gitbringapply::bring_ref;
use crate::gitfirstsync::{self as firstsync, Claim};
use crate::gitfollowstore::{self as store, Follow as FollowRecord};
use crate::gitkept;
use crate::gitworkstate::{head_sha, tree_of};
use crate::peerclient::PEER_UNKNOWN;
use crate::rt::AppHandle;
use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::Emitter;

const NOT_OURS: &str = "It isn't the folder this sync made, so it was left alone.";

/// A folder that was there to undo and wasn't deleted, for the user to hear of.
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Left {
    path: String,
    /// It went to the Trash. Otherwise it is where it was, and `reason` says why.
    trashed: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    reason: Option<String>,
}

/// Say how a first sync ended, having undone one that is over: cancelled, or
/// failed the first time with nothing of the user's in it. Any other half copy
/// stays, marked as one, to be finished once what stopped it is out of the way.
pub(crate) fn report(
    app: &AppHandle,
    claim: Claim,
    project: &str,
    root: Option<&Path>,
    source: Source,
    resumed: bool,
    outcome: Result<Done, String>,
) {
    let mut done = match outcome {
        Ok(done) => done,
        Err(error) => {
            let cancelled = gitbring::was_cancelled(&error);
            let slug = claim.slug();
            let kept = !cancelled && (resumed || is_worth_keeping(&error, root, slug));
            let folder = if kept {
                keep_unfinished(project, &error);
                None
            } else {
                discard_partial(project, root, slug)
            };
            Done {
                id: claim.id.clone(),
                project: Some(project.to_string()),
                // A transfer the user stopped is not a failure to report back.
                error: (!cancelled).then_some(error),
                kept,
                folder,
                ..Default::default()
            }
        }
    };
    done.source = Some(source);
    // Before the event, so that starting again on it is a run of its own.
    drop(claim);
    let _ = app.emit("sync-done", done);
    let _ = app.emit("projects-changed", ());
}

/// Whether a copy whose first run failed stays to be finished.
pub(crate) fn is_worth_keeping(error: &str, root: Option<&Path>, slug: &str) -> bool {
    error == PEER_UNKNOWN || root.is_some_and(|root| !holds_only_ours(root, slug))
}

/// A machine that isn't paired now can be again, and the scheduler goes on by
/// itself then. Anything else has had its retries, so it waits for the user.
fn keep_unfinished(project: &str, error: &str) {
    let reason = crate::gitfollow::availability_note(error);
    let _ = store::update(project, |f| {
        if error == PEER_UNKNOWN {
            f.last_error = Some(reason);
        } else {
            f.pause(reason);
            f.last_error = None;
        }
    });
}

/// Undo a first sync that isn't running, and that nobody means to finish.
pub(crate) fn discard_unfinished(app: &AppHandle, follow: &FollowRecord) {
    let Ok(claim) = firstsync::claim(&follow.slug, &follow.source_root) else {
        firstsync::cancel_for(&follow.project);
        return;
    };
    let root = gitbring::local_root(&follow.project).map(PathBuf::from);
    let folder = discard_partial(&follow.project, root.ok().as_deref(), &follow.slug);
    if folder.is_some() {
        let done = Done {
            id: claim.id.clone(),
            project: Some(follow.project.clone()),
            folder,
            ..Default::default()
        };
        let _ = app.emit("sync-done", done);
    }
    let _ = app.emit("projects-changed", ());
}

/// The last part of a path on another machine, which may not be of this one's kind.
pub(crate) fn folder_name(path: &str) -> &str {
    let parts = path.trim_end_matches(['/', '\\']);
    match crate::mediapeer::is_windows_host_path(path) {
        true => parts.rsplit(['/', '\\']).next().unwrap_or(parts),
        false => parts.rsplit('/').next().unwrap_or(parts),
    }
}

/// Undo a first sync that didn't get through.
fn discard_partial(project: &str, root: Option<&Path>, slug: &str) -> Option<Left> {
    // A run that found the name taken meanwhile has no project here to take back.
    if root.is_some_and(|root| is_at(crate::config::project_root(project), root)) {
        let _ = crate::projects_crud::forget_project_config(project);
    }
    let _ = store::remove(project);
    let_go(root?, slug, crate::trash::move_to_trash)
}

/// Whether a project's folder, as the config has it, is `root` on this machine.
pub(crate) fn is_at(registered: Result<(String, bool), String>, root: &Path) -> bool {
    registered.is_ok_and(|(folder, is_remote)| {
        !is_remote && crate::adopt::same_folder(Path::new(&folder), root)
    })
}

/// Delete the folder outright only when nothing in it can be anyone's work. Anything
/// else goes to the Trash, and stays where there is none.
pub(crate) fn let_go(
    root: &Path,
    slug: &str,
    trash: impl FnOnce(&Path) -> Result<(), String>,
) -> Option<Left> {
    if !root.exists() {
        return None;
    }
    let left = |trashed, reason| {
        Some(Left {
            path: crate::config::collapse_home(&root.to_string_lossy()),
            trashed,
            reason,
        })
    };
    if holds_only_ours(root, slug) {
        return match std::fs::remove_dir_all(root) {
            Ok(()) => None,
            Err(e) => left(false, Some(format!("It couldn't be deleted: {e}"))),
        };
    }
    if is_another_folder(root, slug) {
        return left(false, Some(NOT_OURS.into()));
    }
    match trash(root) {
        Ok(()) => left(true, None),
        Err(e) => left(false, Some(e)),
    }
}

/// Plainly not the folder a first sync made, but one put in its place since: with
/// files and no repository, or with commits and no sign of a sync.
fn is_another_folder(root: &Path, slug: &str) -> bool {
    if !root.join(".git").exists() {
        return !is_empty(root);
    }
    let root = root.to_string_lossy();
    let args = ["for-each-ref", "--count=1", &bring_ref(slug)];
    head_sha(&root).is_ok() && crate::git::git_out(&root, &args).is_ok_and(|refs| refs.is_empty())
}

fn is_empty(root: &Path) -> bool {
    std::fs::read_dir(root).is_ok_and(|mut entries| entries.next().is_none())
}

/// Nothing in the folder can be anyone's work: it is empty, or there is exactly what
/// the sync put there and no more. Not being able to tell is a no.
pub(crate) fn holds_only_ours(root: &Path, slug: &str) -> bool {
    is_empty(root) || is_as_landed(root, slug).unwrap_or(false)
}

fn is_as_landed(folder: &Path, slug: &str) -> Result<bool, String> {
    let git_dir = folder.join(".git");
    // A linked worktree elsewhere would lose the repository it works in.
    if !git_dir.is_dir() || git_dir.join("worktrees").exists() {
        return Ok(false);
    }
    let root = folder.to_string_lossy();
    let landed = bring_ref(slug);
    let arrived = tree_of(&root, &landed).ok();
    // Commits on any branch, stashed, set aside by a sync, or since undone.
    let mut args = vec![
        "rev-list",
        "--objects",
        "--max-count=1",
        "--all",
        "--reflog",
    ];
    if arrived.is_some() {
        args.extend(["--not", &landed]);
    }
    if !crate::git::git_out(&root, &args)?.is_empty() {
        return Ok(false);
    }
    match (head_sha(&root), arrived) {
        (Err(_), _) => Ok(is_bare_of_files(folder)?
            && gitkept::listed(&root, &["ls-files", "-z", "--cached"])?.is_empty()),
        (Ok(head), Some(tree)) => {
            let now = gitkept::state(&root)?;
            Ok(gitkept::landed_commits(&root, slug).contains(&head)
                && now.staged == Some(tree_of(&root, &head)?)
                && now.tree == tree
                && has_just_the_files_of(folder, &tree)?)
        }
        (Ok(_), None) => Ok(false),
    }
}

fn is_bare_of_files(folder: &Path) -> Result<bool, String> {
    for entry in std::fs::read_dir(folder).map_err(|e| e.to_string())? {
        if entry.map_err(|e| e.to_string())?.file_name() != ".git" {
            return Ok(false);
        }
    }
    Ok(true)
}

/// Git calls a folder unchanged with ignored files in it, and with edits that a
/// filter of its own drops, like the ones that strip a notebook's output.
fn has_just_the_files_of(folder: &Path, tree: &str) -> Result<bool, String> {
    let root = folder.to_string_lossy();
    let landed = gitkept::hashes_in(&root, tree)?;
    let others = gitkept::listed(&root, &["ls-files", "-z", "--others"])?;
    if others.iter().any(|path| !landed.contains_key(path)) {
        return Ok(false);
    }
    let (mut paths, mut hashes) = (Vec::new(), Vec::new());
    for (path, hash) in &landed {
        let on_disk = folder.join(path);
        let kind = std::fs::symlink_metadata(&on_disk).map_err(|e| e.to_string())?;
        if kind.is_file() {
            paths.push(path.as_str());
            hashes.push(hash.as_str());
        } else if kind.is_dir() && !is_empty(&on_disk) {
            // A submodule's folder, which Git doesn't look into.
            return Ok(false);
        }
    }
    Ok(gitkept::raw_hashes(&root, &paths, false)? == hashes)
}
