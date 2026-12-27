//! Undoing an agent's turn from its checkpoints (agent_checkpoint.rs). By
//! default only what that turn changed is taken back, as a patch, so later
//! turns and other agents' edits stay. When that won't apply, every file can go
//! back to how it was before the turn instead. Either way the files are saved
//! first, so the undo itself can be undone.
use crate::agent_checkpoint::{keep, repo_of, with_worktree};
use crate::agent_checkpoint_changed::{changed, Changed};
use crate::agent_checkpoint_git::{self as cgit, Repo, Snap};
use crate::agent_checkpoint_store::{self as store, Record};
use crate::rt::AppHandle;
use crate::status::{now_millis, StatusStore};
use serde::Serialize;
use std::sync::Arc;
use tauri::Manager;

pub(crate) const GONE: &str = "lpm no longer keeps the files from before this turn.";
const NOT_GIT: &str = "This folder isn't in a Git repository any more.";
pub(crate) const WORKING: &str = "Wait for the agent to finish.";
pub(crate) const CHANGED_SINCE: &str =
    "Files this turn changed were changed again since, so its changes can't be taken back alone.";
const LISTED: usize = 20;
/// Files the dialog names; it counts the rest.
const NAMED: usize = 6;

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
    /// Files it changes.
    pub files: u32,
    /// The first of them.
    pub list: Vec<Changed>,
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
                files: r.files.map(|n| n.saturating_sub(r.taken_back.len() as u32)),
            })
            .collect()
    });
    turns.sort_by_key(|t| std::cmp::Reverse(t.at));
    turns.truncate(LISTED);
    turns
}

pub(crate) fn turn(checkpoint: &str) -> Result<(Record, Repo), String> {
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
    let left = turn.left();
    let (applies, mut list) = with_worktree(&repo.top, |_| -> Result<_, String> {
        let from = match end_of(&turn) {
            Some(end) => end,
            None => cgit::working_tree(dir, &repo)?.1,
        };
        let start = turn.start.commit.as_str();
        let patch = cgit::patch(dir, &from, start, &left)?;
        if cgit::apply(dir, &repo, &patch, true).is_ok() {
            let mut files = changed(dir, start, &from)?;
            files.retain(|file| !left.contains(&file.path));
            return Ok((true, files));
        }
        let now = cgit::working_tree(dir, &repo)?.1;
        Ok((false, changed(dir, start, &now)?))
    })?;
    let files = u32::try_from(list.len()).unwrap_or(u32::MAX);
    list.truncate(NAMED);
    Ok(UndoPlan {
        files,
        list,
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

pub(crate) fn working(app: &AppHandle, terminal: &str) -> bool {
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
            let Some((id, file)) = &target.undid_file else {
                return;
            };
            if let Some(r) = records.iter_mut().find(|r| &r.id == id) {
                r.undone = false;
                r.taken_back.retain(|taken| &taken.file != file);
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
    Ok(Undone {
        undo: Some(keep_copy(&target, terminal, saved, undid, None)),
    })
}

/// Notes `saved`, the files from before an undo of `target`: what its Undo takes.
pub(crate) fn keep_copy(
    target: &Record,
    terminal: &str,
    saved: Snap,
    undid: Vec<String>,
    undid_file: Option<(String, String)>,
) -> String {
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
        taken_back: Vec::new(),
        stopped: false,
        queued: false,
        undone: false,
        safety: true,
        undid,
        undid_file,
    });
    id
}

/// Saves the files, then puts them back; the save, for an Undo.
fn put_back(target: &Record, repo: &Repo, whole: bool) -> Result<Snap, String> {
    let dir = target.dir.as_str();
    with_worktree(&repo.top, |last| {
        let (scratch, now) = cgit::working_tree(dir, repo)?;
        let saved = cgit::save(dir, now.clone(), last.as_ref())?;
        *last = Some(saved.clone());
        if let Some((_, file)) = target.undid_file.as_ref().filter(|_| target.safety) {
            let patch = cgit::file_patch(dir, &now, &target.start.commit, file)?;
            cgit::apply(dir, repo, &patch, false)?;
        } else if target.safety || whole {
            cgit::rewind(&scratch, &now, &target.start.tree)?;
        } else {
            let from = end_of(target).unwrap_or_else(|| now.clone());
            let patch = cgit::patch(dir, &from, &target.start.commit, &target.left())?;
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
pub(crate) mod tests;
