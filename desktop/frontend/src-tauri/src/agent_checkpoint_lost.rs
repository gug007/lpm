//! Turns cut off with their terminal while lpm was closed: the computer
//! restarted, or something ended lpm and its terminals. No hook says such a turn
//! is over, so lpm ends it as it starts, or whatever is changed later would pass
//! for the agent's work.
use crate::agent_checkpoint::{end_turn, with_worktree};
use crate::agent_checkpoint_git::{self as cgit, Snap};
use crate::agent_checkpoint_restore::end_of;
use crate::agent_checkpoint_store::{self as store, Record};
use std::collections::{HashMap, HashSet};

/// Ends every turn left open whose terminal isn't in `kept`, those still running.
pub(crate) fn end_lost(kept: &HashSet<String>) {
    let open = store::read(|records| open_without(records, kept));
    let mut found = HashMap::new();
    for turn in open.iter().filter(|turn| end_of(turn).is_none()) {
        if end(turn, &mut found).is_some() {
            crate::gitmoved::announce_turn(&turn.project);
        }
    }
}

fn open_without(records: &[Record], kept: &HashSet<String>) -> Vec<Record> {
    records
        .iter()
        .filter(|r| !r.safety && r.end.is_none() && !kept.contains(&r.pane))
        .cloned()
        .collect()
}

/// `found`: how lpm found the worktrees it has saved since it started, by their tops.
fn end(turn: &Record, found: &mut HashMap<String, Snap>) -> Option<()> {
    // Not `repo_of`, which would take a host that isn't up yet for a folder outside git.
    let repo = cgit::repo(&turn.dir)?;
    if !found.contains_key(&repo.top) {
        let snap = with_worktree(&repo.top, |last| {
            let snap = cgit::snapshot(&turn.dir, &repo, last.as_ref()).ok()?;
            *last = Some(snap.clone());
            Some(snap)
        })?;
        found.insert(repo.top.clone(), snap);
    }
    end_turn(turn, &turn.dir, &turn.session, &found[&repo.top], true);
    Some(())
}

#[cfg(test)]
#[path = "agent_checkpoint_lost_tests.rs"]
mod tests;
