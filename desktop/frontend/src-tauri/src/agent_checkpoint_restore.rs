//! Undoing an agent's turn from its checkpoints (agent_checkpoint.rs). By
//! default only what that turn changed is taken back, as a patch, so later
//! turns and other agents' edits stay. When that won't apply, every file can go
//! back to how it was before the turn instead. Either way the files are saved
//! first, so the undo itself can be undone.
use crate::agent_checkpoint::{keep, repo_of, with_worktree};
use crate::agent_checkpoint_git::{self as cgit, Repo, Snap};
use crate::agent_checkpoint_store::{self as store, Record};
use crate::rt::AppHandle;
use crate::status::{now_millis, StatusStore};
use serde::Serialize;
use std::sync::Arc;
use tauri::Manager;

const GONE: &str = "lpm no longer keeps the files from before this turn.";
const NOT_GIT: &str = "This folder isn't in a Git repository any more.";
pub(crate) const WORKING: &str = "Wait for the agent to finish.";
pub(crate) const CHANGED_SINCE: &str =
    "Files this turn changed were changed again since, so its changes can't be taken back alone.";
const LISTED: usize = 20;

/// A turn the tab's agent took, to pick one to undo.
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TurnCheckpoint {
    pub id: String,
    pub at: i64,
    /// Files it changed; absent while it runs.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub files: Option<u32>,
}

/// What undoing a turn would do, for the dialog that asks first.
#[derive(Serialize, Clone, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct UndoPlan {
    /// Files the turn changed.
    pub files: u32,
    /// Its changes can be taken back alone; otherwise only every file going
    /// back to before the turn can.
    pub applies: bool,
    /// Turns since that changed files too, in this folder.
    pub later: u32,
    /// Commits were made since: they stay on the branch.
    pub head_moved: bool,
    /// Another tab's agent has worked in this folder since, or beside it.
    pub others: bool,
    /// lpm keeps every one of the paths asked about.
    pub covered: bool,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Undone {
    /// The copy from just before, which puts the files back.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub undo: Option<String>,
}

pub(crate) fn list(app: &AppHandle, terminal: &str) -> Vec<TurnCheckpoint> {
    let status = app.state::<Arc<StatusStore>>();
    let mut turns: Vec<TurnCheckpoint> = store::read(|records| {
        records
            .iter()
            .filter(|r| r.offered() && status.current_pane(&r.pane) == terminal)
            .map(|r| TurnCheckpoint {
                id: r.id.clone(),
                at: r.at,
                files: r.files,
            })
            .collect()
    });
    turns.sort_by_key(|t| std::cmp::Reverse(t.at));
    turns.truncate(LISTED);
    turns
}

fn turn(checkpoint: &str) -> Result<(Record, Repo), String> {
    let record = store::find(checkpoint).ok_or(GONE)?;
    let repo = repo_of(&record.dir).ok_or(NOT_GIT)?;
    Ok((record, repo))
}

/// Where the turn left the files: its own end, else the start of the next
/// turn of its agent.
pub(crate) fn end_of(turn: &Record) -> Option<String> {
    if let Some(end) = &turn.end {
        return Some(end.commit.clone());
    }
    store::read(|records| {
        records
            .iter()
            .filter(|r| !r.safety && r.key == turn.key && r.top == turn.top && r.at > turn.at)
            .min_by_key(|r| r.at)
            .map(|r| r.start.commit.clone())
    })
}

pub(crate) fn plan(checkpoint: &str, paths: &[String]) -> Result<UndoPlan, String> {
    let (turn, repo) = turn(checkpoint)?;
    if turn.safety {
        return Err(GONE.into());
    }
    let dir = turn.dir.as_str();
    let since = |r: &&Record| !r.safety && r.top == turn.top && r.at > turn.at;
    let (later, others) = store::read(|records| {
        let later = records
            .iter()
            .filter(since)
            .filter(|r| !r.undone && r.files != Some(0))
            .count();
        (
            later,
            !turn.theirs.is_empty() || records.iter().filter(since).any(|r| r.pane != turn.pane),
        )
    });
    let (applies, files) = with_worktree(&repo.top, |_| -> Result<(bool, usize), String> {
        let from = match end_of(&turn) {
            Some(end) => end,
            None => cgit::working_tree(dir, &repo)?.1,
        };
        let patch = cgit::patch(dir, &from, &turn.start.commit, &turn.theirs)?;
        let mut files = cgit::changed_files(dir, &turn.start.commit, &from)?;
        files.retain(|file| !turn.theirs.contains(file));
        Ok((cgit::apply(dir, &repo, &patch, true).is_ok(), files.len()))
    })?;
    Ok(UndoPlan {
        files: u32::try_from(files).unwrap_or(u32::MAX),
        applies,
        later: u32::try_from(later).unwrap_or(u32::MAX),
        head_moved: cgit::head(dir) != turn.start.head,
        others,
        covered: paths.is_empty() || !cgit::uncovered(dir, &repo, paths),
    })
}

/// Whether lpm can put back every file of `paths` (or, with none named, any
/// file) as it was when turn `checkpoint` started: a rewind leaves the files to
/// the agent's own checkpoints otherwise.
pub(crate) fn covers(checkpoint: &str, paths: &[String]) -> bool {
    let Ok((turn, repo)) = turn(checkpoint) else {
        return false;
    };
    !turn.safety && (paths.is_empty() || !cgit::uncovered(&turn.dir, &repo, paths))
}

fn working(app: &AppHandle, terminal: &str) -> bool {
    let status = app.state::<Arc<StatusStore>>();
    status
        .live_agent_entries()
        .iter()
        .any(|(_, e)| status.current_pane(&e.pane_id) == terminal)
}

/// Takes the turn back (`whole`: every file back to before it), or with a
/// safety copy's id, puts the files back as they were before that undo.
pub(crate) fn restore(
    app: &AppHandle,
    terminal: &str,
    checkpoint: &str,
    whole: bool,
) -> Result<Undone, String> {
    if working(app, terminal) {
        return Err(WORKING.into());
    }
    undo(terminal, checkpoint, whole)
}

pub(crate) fn undo(terminal: &str, checkpoint: &str, whole: bool) -> Result<Undone, String> {
    let (target, repo) = turn(checkpoint)?;
    let saved = put_back(&target, &repo, whole)?;
    if target.safety {
        store::change(|records| {
            for r in records.iter_mut().filter(|r| target.undid.contains(&r.id)) {
                r.undone = false;
            }
        });
        return Ok(Undone { undo: None });
    }
    let undid: Vec<String> = store::read(|records| {
        records
            .iter()
            .filter(|r| !r.safety && !r.undone && r.top == target.top)
            .filter(|r| r.id == target.id || (whole && r.at > target.at))
            .map(|r| r.id.clone())
            .collect()
    });
    store::change(|records| {
        for r in records.iter_mut().filter(|r| undid.contains(&r.id)) {
            r.undone = true;
        }
    });
    let now = now_millis();
    let id = store::next_id(now);
    keep(Record {
        id: id.clone(),
        session: target.session.clone(),
        key: target.key.clone(),
        pane: terminal.to_string(),
        project: target.project.clone(),
        dir: target.dir.clone(),
        top: target.top.clone(),
        at: now,
        taken: now,
        start: saved,
        end: None,
        ended: None,
        files: None,
        theirs: Vec::new(),
        stopped: false,
        queued: false,
        undone: false,
        safety: true,
        undid,
    });
    Ok(Undone { undo: Some(id) })
}

/// Saves the files, then puts them back; the save, for an Undo.
fn put_back(target: &Record, repo: &Repo, whole: bool) -> Result<Snap, String> {
    let dir = target.dir.as_str();
    with_worktree(&repo.top, |last| {
        let (scratch, now) = cgit::working_tree(dir, repo)?;
        let saved = cgit::save(dir, now.clone(), last.as_ref())?;
        *last = Some(saved.clone());
        if target.safety || whole {
            cgit::rewind(&scratch, &now, &target.start.tree)?;
        } else {
            let from = end_of(target).unwrap_or_else(|| now.clone());
            let patch = cgit::patch(dir, &from, &target.start.commit, &target.theirs)?;
            cgit::apply(dir, repo, &patch, false).map_err(|_| CHANGED_SINCE.to_string())?;
        }
        Ok(saved)
    })
}

/// The tab's recent turns that lpm can undo, newest first.
#[tauri::command(async)]
pub fn agent_checkpoints(
    app: AppHandle,
    project_name: String,
    terminal_id: String,
) -> Vec<TurnCheckpoint> {
    let _ = project_name;
    list(&app, &terminal_id)
}

/// What undoing turn `checkpoint` would do. `paths` are files the agent says
/// it changed, asked about so a rewind knows whether lpm holds them all.
#[tauri::command(async)]
pub fn agent_checkpoint_plan(
    project_name: String,
    terminal_id: String,
    checkpoint: String,
    paths: Option<Vec<String>>,
) -> Result<UndoPlan, String> {
    let _ = (project_name, terminal_id);
    plan(&checkpoint, &paths.unwrap_or_default())
}

#[tauri::command(async)]
pub fn agent_checkpoint_restore(
    app: AppHandle,
    project_name: String,
    terminal_id: String,
    checkpoint: String,
    whole: bool,
) -> Result<Undone, String> {
    let _ = project_name;
    restore(&app, &terminal_id, &checkpoint, whole)
}

#[cfg(test)]
#[path = "agent_checkpoint_restore_tests.rs"]
mod tests;
