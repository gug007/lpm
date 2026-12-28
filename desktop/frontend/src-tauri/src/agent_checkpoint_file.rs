//! Undoing what a turn did to one of its files, from the turn's checkpoints
//! (agent_checkpoint_restore.rs): only that file changes, and only the lines the
//! turn changed. One the turn renamed gets its old name back. The turn keeps
//! offering its other files to undo.
use crate::agent_checkpoint::with_worktree;
use crate::agent_checkpoint_back::{without, Stretch};
use crate::agent_checkpoint_changed::{changed, renamed, Changed};
use crate::agent_checkpoint_git::{self as cgit, Repo};
use crate::agent_checkpoint_held::with_held;
use crate::agent_checkpoint_restore::{turn, working, UndoPlan, Undone, GONE, WORKING};
use crate::agent_checkpoint_store::{self as store, Record, TakenBack};
use crate::agent_checkpoint_undo::{keep_copy, swap, Undid};
use crate::agent_checkpoint_whose::among;
use crate::rt::AppHandle;

pub(crate) const CHANGED_SINCE: &str =
    "This file was changed again since, so this turn's changes to it can't be taken back alone.";
const NOT_HELD: &str =
    "lpm has no copy of this file from before this turn. It saves only files Git doesn't ignore.";
const ALREADY: &str = "This file is already back to how it was before this turn.";

struct Target {
    turn: Record,
    repo: Repo,
}

fn target(checkpoint: &str, path: &str) -> Result<Target, String> {
    let (turn, repo) = turn(checkpoint)?;
    if turn.safety {
        return Err(GONE.into());
    }
    let taken = |file: &str| turn.taken_back.iter().any(|taken| taken.file == file);
    if turn.undone || among(&turn.top, &turn.dir, path, taken).is_some() {
        return Err(ALREADY.into());
    }
    Ok(Target { turn, repo })
}

/// The file `path` names, going back.
struct Back {
    now: String,
    after: String,
    /// The file from the worktree's top and, for a renamed one, its other name.
    files: Vec<String>,
    /// The name the turn gave it, and the one it had before.
    renamed: Option<(String, String)>,
    /// It is the last of the turn's changes.
    last: bool,
}

fn back(target: &Target, path: &str) -> Result<Back, String> {
    let Target { turn, repo } = target;
    let dir = turn.dir.as_str();
    let (scratch, now) = cgit::working_tree(dir, repo)?;
    let turns = Stretch::of(turn, &now)?;
    let now = with_held(&scratch, repo, now, &turns.files)?;
    let own = |file: &str| turns.files.iter().any(|own| own == file);
    let file = among(&turn.top, dir, path, own).ok_or(NOT_HELD)?;
    let renamed = renamed(dir, &turns.start, &turns.end, &file)?
        .filter(|(old, _)| own(old))
        .map(|(old, new)| (new, old));
    let mut files = vec![file];
    if let Some((new, old)) = &renamed {
        files = vec![new.clone(), old.clone()];
    }
    let last = turns.files.iter().all(|own| files.contains(own));
    let one = [Stretch {
        files: files.clone(),
        ..turns
    }];
    let after = without(dir, repo, &scratch, &one)?.ok_or(CHANGED_SINCE)?;
    if after == now {
        return Err(ALREADY.into());
    }
    Ok(Back {
        now,
        after,
        files,
        renamed,
        last,
    })
}

/// What undoing the turn's changes to `path` would do, or why it can't be done.
pub(crate) fn plan(checkpoint: &str, path: &str) -> Result<UndoPlan, String> {
    let target = target(checkpoint, path)?;
    with_worktree(&target.repo.top, |_| {
        let back = back(&target, path)?;
        let mut list = changed(&target.turn.dir, &back.after, &back.now)?;
        if let Some((new, old)) = back.renamed {
            list = vec![Changed {
                added: list.iter().map(|file| file.added).sum(),
                removed: list.iter().map(|file| file.removed).sum(),
                path: new,
                from: Some(old),
                ..Changed::default()
            }];
        }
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
    let Target { turn, repo } = &target;
    let (before, after, back) = with_worktree(&repo.top, |last| -> Result<_, String> {
        let mut back = back(&target, path)?;
        let (now, after) = (
            std::mem::take(&mut back.now),
            std::mem::take(&mut back.after),
        );
        let (before, after) = swap(&turn.dir, repo, last, now, after)?;
        Ok((before, after, back))
    })?;
    store::change(|records| {
        if let Some(r) = records.iter_mut().find(|r| r.id == turn.id) {
            let mut named = Some(path.to_string());
            r.taken_back.extend(back.files.iter().map(|file| TakenBack {
                file: file.clone(),
                path: named.take().unwrap_or_default(),
            }));
            r.undone = back.last;
        }
    });
    let undid = Undid {
        turns: if back.last {
            vec![turn.id.clone()]
        } else {
            Vec::new()
        },
        files: back
            .files
            .into_iter()
            .map(|file| (turn.id.clone(), file))
            .collect(),
    };
    let copy = keep_copy(turn, terminal, before, after, undid);
    Ok(Undone { undo: Some(copy) })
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
