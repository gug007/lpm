//! The last turn an agent took in a folder, to review what it changed alone:
//! the files as it started against the files as it left them, from the copies
//! lpm saves around every turn (agent_checkpoint.rs).
use crate::agent_checkpoint::{repo_of, with_worktree};
use crate::agent_checkpoint_git as cgit;
use crate::agent_checkpoint_restore::end_of;
use crate::agent_checkpoint_store::{self as store, Record};
use crate::agentkind::AgentKind;
use crate::git::{changed_files_between, ChangedFile};
use crate::gitbringapply::has_object;
use crate::gitpaths::Place;
use crate::rt::AppHandle;
use crate::status::StatusStore;
use serde::Serialize;
use std::sync::Arc;
use tauri::Manager;

#[derive(Serialize)]
pub struct LastTurn {
    /// The files as the turn started, and as it left them, to compare.
    pub base: String,
    pub head: String,
    /// When it started.
    pub at: i64,
    pub agent: String,
    /// It hasn't ended: `head` is the files now.
    pub running: bool,
    pub files: Vec<ChangedFile>,
}

/// The latest turn that changed files in `cwd`'s worktree. One that has changed
/// nothing yet leaves the turn before it in place.
#[tauri::command(async)]
pub fn git_last_turn(app: AppHandle, cwd: String) -> Result<Option<LastTurn>, String> {
    let status = app.state::<Arc<StatusStore>>();
    let live = status.live_agent_entries();
    last(&cwd, |turn| {
        let pane = status.current_pane(&turn.pane);
        live.iter()
            .any(|(_, e)| e.key == turn.key && status.current_pane(&e.pane_id) == pane)
    })
}

pub(crate) fn last(
    cwd: &str,
    working: impl Fn(&Record) -> bool,
) -> Result<Option<LastTurn>, String> {
    let Some(repo) = repo_of(cwd) else {
        return Ok(None);
    };
    let mut turns: Vec<Record> = store::read(|records| {
        records
            .iter()
            .filter(|r| r.offered() && r.top == repo.top)
            .cloned()
            .collect()
    });
    turns.sort_by_key(|r| std::cmp::Reverse(r.at));
    for turn in turns {
        let (head, running) = match left_at(&turn, working(&turn)) {
            Some(end) => (end, false),
            None => (
                with_worktree(&repo.top, |_| cgit::working_tree(cwd, &repo))?.1,
                working(&turn),
            ),
        };
        let there = || {
            [&turn.start.commit, &head]
                .iter()
                .all(|c| has_object(cwd, c))
        };
        let files = match changed_files_between(cwd, &turn.start.commit, &head) {
            Ok(mut files) => {
                let left = turn.left();
                if !left.is_empty() {
                    let place = Place::of(cwd);
                    files.retain(|file| !left.contains(&place.to_top(&file.path)));
                }
                files
            }
            // The folder was cloned again, and the turn's copies went with it.
            Err(_) if !there() => continue,
            Err(e) => return Err(e),
        };
        if files.is_empty() {
            continue;
        }
        return Ok(Some(LastTurn {
            base: turn.start.commit.clone(),
            head,
            at: turn.at,
            agent: AgentKind::of_key(&turn.key)
                .map(|agent| agent.id().to_string())
                .unwrap_or_default(),
            running,
            files,
        }));
    }
    Ok(None)
}

/// Where the turn left the files, or None while they're still its to change. One
/// lpm quit during never said its end: it's over by the next turn of any agent.
pub(crate) fn left_at(turn: &Record, working: bool) -> Option<String> {
    if working && turn.end.is_none() {
        return None;
    }
    end_of(turn).or_else(|| {
        store::read(|records| {
            records
                .iter()
                .filter(|r| r.top == turn.top && r.at > turn.at)
                .min_by_key(|r| r.at)
                .map(|r| r.start.commit.clone())
        })
    })
}

#[cfg(test)]
#[path = "last_turn_tests.rs"]
mod tests;
