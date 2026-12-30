//! What a to-do's run changed, told from what was already uncommitted when it
//! began, by the copies lpm saves around every turn (agent_checkpoint.rs).
use crate::agent_checkpoint::{repo_of, with_worktree};
use crate::agent_checkpoint_changed::{changed, Changed};
use crate::agent_checkpoint_git as cgit;
use crate::agent_checkpoint_store::{self as store, Record};
use crate::gitbringapply::has_object;
use crate::gitlines::FileLines;
use crate::gitpaths::Place;
use crate::last_turn::left_at;
use crate::rt::AppHandle;
use crate::status::StatusStore;
use serde::Serialize;
use std::collections::BTreeSet;
use std::sync::Arc;
use tauri::Manager;

/// A to-do sent to an open tab is marked running a moment after it's sent.
const SENT_EARLIER_MS: i64 = 10_000;

#[derive(Debug, Serialize)]
pub struct RunFiles {
    /// The files the run changed, with what it did to each.
    pub files: Vec<FileLines>,
    /// The files with uncommitted changes as it began.
    pub before: Vec<String>,
}

/// The run of the chat `session` ("provider/id") or the tab `terminal` that went
/// from `since` to `until`. None when lpm kept no copy of its files.
#[tauri::command(async)]
pub fn todo_run_files(
    app: AppHandle,
    cwd: String,
    session: String,
    terminal: String,
    since: i64,
    until: i64,
) -> Result<Option<RunFiles>, String> {
    let status = app.state::<Arc<StatusStore>>();
    of_run(&cwd, since, until, |turn| {
        if turn.session.is_empty() || session.is_empty() {
            !terminal.is_empty() && status.current_pane(&turn.pane) == terminal
        } else {
            turn.session == session
        }
    })
}

fn of_run(
    cwd: &str,
    since: i64,
    until: i64,
    its: impl Fn(&Record) -> bool,
) -> Result<Option<RunFiles>, String> {
    let Some(repo) = repo_of(cwd) else {
        return Ok(None);
    };
    let mut turns: Vec<Record> = store::read(|records| {
        records
            .iter()
            .filter(|r| !r.safety && r.top == repo.top)
            .filter(|r| r.at >= since - SENT_EARLIER_MS && r.at <= until && its(r))
            .cloned()
            .collect()
    });
    turns.sort_by_key(|r| r.at);
    let Some(first) = turns.first().map(|turn| turn.start.clone()) else {
        return Ok(None);
    };
    let mut touched: BTreeSet<String> = BTreeSet::new();
    let mut end = first.commit.clone();
    // A lone turn's own files, which are the run's.
    let mut lone = None;
    for turn in &turns {
        let left = match left_at(turn, false) {
            Some(end) => end,
            None => with_worktree(&repo.top, |_| cgit::working_tree(cwd, &repo))?.1,
        };
        // The folder was cloned again, and the turn's copies went with it.
        if !has_object(cwd, &turn.start.commit) {
            return Ok(None);
        }
        if !turn.undone {
            let not_its = turn.left();
            let its_own = changed(cwd, &turn.start.commit, &left)?;
            touched.extend(
                its_own
                    .iter()
                    .map(|file| file.path.clone())
                    .filter(|path| !not_its.contains(path)),
            );
            lone = (turns.len() == 1).then_some(its_own);
        }
        end = left;
    }
    let place = Place::of(cwd);
    let lines = |file: Changed| FileLines {
        path: place.from_top(&file.path),
        added: file.added.into(),
        removed: file.removed.into(),
    };
    let whole = match lone {
        Some(files) => files,
        None if touched.is_empty() => Vec::new(),
        None => changed(cwd, &first.commit, &end)?,
    };
    let files = whole
        .into_iter()
        .filter(|file| touched.contains(&file.path))
        .map(lines)
        .collect();
    let before = if first.head.is_empty() {
        Vec::new()
    } else {
        changed(cwd, &first.head, &first.commit)?
            .iter()
            .map(|file| place.from_top(&file.path))
            .collect()
    };
    Ok(Some(RunFiles { files, before }))
}

#[cfg(test)]
#[path = "todo_run_files_tests.rs"]
mod tests;
