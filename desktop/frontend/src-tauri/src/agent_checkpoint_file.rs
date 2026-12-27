//! Undoing what a turn did to one of its files, from the turn's checkpoints
//! (agent_checkpoint_restore.rs): only that file changes, and only the lines the
//! turn changed. The turn keeps offering its other files to undo.
use crate::agent_checkpoint::with_worktree;
use crate::agent_checkpoint_changed::changed;
use crate::agent_checkpoint_git::{self as cgit, Repo, Snap};
use crate::agent_checkpoint_restore::{
    end_of, keep_copy, turn, working, UndoPlan, Undone, GONE, WORKING,
};
use crate::agent_checkpoint_store::{self as store, Record, TakenBack};
use crate::agent_checkpoint_whose::inside;
use crate::rt::AppHandle;

pub(crate) const CHANGED_SINCE: &str =
    "This file was changed again since, so this turn's changes to it can't be taken back alone.";
const NOT_HELD: &str =
    "lpm has no copy of this file from before this turn. It saves only files Git doesn't ignore.";
const ALREADY: &str = "This file is already back to how it was before this turn.";

struct Target {
    turn: Record,
    repo: Repo,
    /// From the worktree's top.
    file: String,
}

fn target(checkpoint: &str, path: &str) -> Result<Target, String> {
    let (turn, repo) = turn(checkpoint)?;
    if turn.safety {
        return Err(GONE.into());
    }
    let file = inside(&turn.top, &turn.dir, path).ok_or(NOT_HELD)?;
    if turn.undone || turn.taken_back.iter().any(|taken| taken.file == file) {
        return Err(ALREADY.into());
    }
    Ok(Target { turn, repo, file })
}

/// What undoing the turn's changes to `path` would do, or why it can't be done.
pub(crate) fn plan(checkpoint: &str, path: &str) -> Result<UndoPlan, String> {
    let Target { turn, repo, file } = target(checkpoint, path)?;
    let dir = turn.dir.as_str();
    with_worktree(&repo.top, |_| {
        let from = match end_of(&turn) {
            Some(end) => end,
            None => cgit::working_tree(dir, &repo)?.1,
        };
        let mut list = changed(dir, &turn.start.commit, &from)?;
        list.retain(|changed| changed.path == file);
        if list.is_empty() {
            return Err(NOT_HELD.into());
        }
        let patch = cgit::file_patch(dir, &from, &turn.start.commit, &file)?;
        cgit::apply(dir, &repo, &patch, true).map_err(|_| CHANGED_SINCE.to_string())?;
        Ok(UndoPlan {
            files: 1,
            list,
            applies: true,
            covered: true,
            ..UndoPlan::default()
        })
    })
}

pub(crate) fn restore(
    app: &AppHandle,
    terminal: &str,
    checkpoint: &str,
    path: &str,
) -> Result<Undone, String> {
    if working(app, terminal) {
        return Err(WORKING.into());
    }
    undo(terminal, checkpoint, path)
}

pub(crate) fn undo(terminal: &str, checkpoint: &str, path: &str) -> Result<Undone, String> {
    let target = target(checkpoint, path)?;
    let (saved, last) = put_back(&target)?;
    let Target { turn, file, .. } = target;
    store::change(|records| {
        if let Some(r) = records.iter_mut().find(|r| r.id == turn.id) {
            r.taken_back.push(TakenBack {
                file: file.clone(),
                path: path.to_string(),
            });
            r.undone = last;
        }
    });
    let undid_file = Some((turn.id.clone(), file));
    Ok(Undone {
        undo: Some(keep_copy(&turn, terminal, saved, Vec::new(), undid_file)),
    })
}

/// Saves the files, then puts the one back; the save, and whether that was the
/// last of the turn's changes.
fn put_back(target: &Target) -> Result<(Snap, bool), String> {
    let Target { turn, repo, file } = target;
    let dir = turn.dir.as_str();
    with_worktree(&repo.top, |kept| {
        let (_scratch, now) = cgit::working_tree(dir, repo)?;
        let saved = cgit::save(dir, now.clone(), kept.as_ref())?;
        *kept = Some(saved.clone());
        let from = end_of(turn).unwrap_or(now);
        let start = turn.start.commit.as_str();
        let mut others = cgit::changed_files(dir, start, &from)?;
        if !others.contains(file) {
            return Err(NOT_HELD.into());
        }
        let patch = cgit::file_patch(dir, &from, start, file)?;
        cgit::apply(dir, repo, &patch, false).map_err(|_| CHANGED_SINCE.to_string())?;
        let left = turn.left();
        others.retain(|other| other != file && !left.contains(other));
        Ok((saved, others.is_empty()))
    })
}

/// What undoing turn `checkpoint`'s changes to `path` alone would do.
#[tauri::command(async)]
pub fn agent_checkpoint_file_plan(
    project_name: String,
    terminal_id: String,
    checkpoint: String,
    path: String,
) -> Result<UndoPlan, String> {
    let _ = (project_name, terminal_id);
    plan(&checkpoint, &path)
}

/// Takes the turn's changes to `path` back; its Undo is
/// `agent_checkpoint_restore` with the copy this answers.
#[tauri::command(async)]
pub fn agent_checkpoint_file_restore(
    app: AppHandle,
    project_name: String,
    terminal_id: String,
    checkpoint: String,
    path: String,
) -> Result<Undone, String> {
    let _ = project_name;
    restore(&app, &terminal_id, &checkpoint, &path)
}

#[cfg(test)]
#[path = "agent_checkpoint_file_tests.rs"]
mod tests;
