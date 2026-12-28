//! Whose changes a turn's copies hold. A copy (agent_checkpoint_git.rs) is of the
//! whole folder, so what others changed while the turn ran is in it too. Each
//! agent's own transcript says what it did, which tells the turn's changes from
//! those of an agent working beside it, and a turn that only talked from one
//! that worked.
use crate::agent_checkpoint_git::{from_top, held_at, real_path};
use crate::agent_checkpoint_store::{self as store, Record};
use crate::agent_conversation::{Body, Item, Reader, What};
use crate::agent_conversation_codex_commands::absolute;
use crate::remote_answers::AgentSession;
use std::collections::HashSet;

/// A turn longer than this surely did more than talk, and isn't read whole.
const LOOK_BACK: usize = 400;
/// The transcript's clock may run a little ahead of lpm's.
const SKEW_MS: i64 = 1_000;

/// What an agent did in a stretch of time, by its transcript.
#[derive(Default, Debug, PartialEq)]
pub(crate) struct Did {
    /// Something that can change files: an edit, a command, an agent of its own.
    pub(crate) acted: bool,
    /// The files it edited, as the transcript names them.
    pub(crate) edited: Vec<String>,
}

/// None when `items` don't reach back to `from`, or have nothing after it.
pub(crate) fn did(items: &[Item], from: i64, until: i64) -> Option<Did> {
    let first = items.iter().find_map(|item| item.at)?;
    if items.len() >= LOOK_BACK && first > from {
        return None;
    }
    let within = |item: &&Item| {
        item.at
            .is_some_and(|at| at >= from - SKEW_MS && at <= until + SKEW_MS)
    };
    let mut items = items.iter().filter(within).peekable();
    items.peek()?;
    let mut did = Did::default();
    for item in items {
        let Body::Tool(call) = &item.body else {
            continue;
        };
        did.acted |= changes_files(call.what);
        if call.what == What::Edit && !call.path.is_empty() {
            did.edited.push(call.path.clone());
        }
    }
    Some(did)
}

pub(crate) fn changes_files(what: What) -> bool {
    matches!(what, What::Edit | What::Run | What::Other)
}

fn read(project: &str, session: &str, from: i64, until: i64) -> Option<Did> {
    let session = AgentSession::of_key(session)?;
    let found = crate::agent_conversation_fork::find(project, &session).ok()??;
    let reader = Reader::open(found.transcript, LOOK_BACK).ok()?;
    did(reader.items(), from, until)
}

/// Of `files`, from the worktree's top, the ones `turn` didn't change though
/// they changed while it ran, up to `until`: every one when it only talked.
pub(crate) fn not_its(turn: &Record, session: &str, files: &[String], until: i64) -> Vec<String> {
    if files.is_empty() {
        return Vec::new();
    }
    let Some(own) = read(&turn.project, session, turn.at, until) else {
        return Vec::new();
    };
    if !own.acted {
        return files.to_vec();
    }
    let mut beside: Vec<(String, String)> = store::read(|records| {
        records
            .iter()
            .filter(|r| !r.safety && r.top == turn.top && r.pane != turn.pane)
            .filter(|r| r.at <= until && !r.session.is_empty())
            .filter(|r| r.end.is_none() || r.ended.is_none_or(|ended| ended >= turn.at))
            .map(|r| (r.project.clone(), r.session.clone()))
            .collect()
    });
    beside.sort();
    beside.dedup();
    let theirs = beside
        .iter()
        .filter(|(_, other)| other != session)
        .filter_map(|(project, other)| read(project, other, turn.at, until))
        .flat_map(|did| did.edited);
    others_alone(turn, files, &own.edited, theirs)
}

fn others_alone(
    turn: &Record,
    files: &[String],
    own: &[String],
    theirs: impl Iterator<Item = String>,
) -> Vec<String> {
    let changed: HashSet<&str> = files.iter().map(String::as_str).collect();
    let named = |path: &str| among(&turn.top, &turn.dir, path, |file| changed.contains(file));
    let own: HashSet<String> = own.iter().filter_map(|path| named(path)).collect();
    let theirs: HashSet<String> = theirs.filter_map(|path| named(&path)).collect();
    files
        .iter()
        .filter(|file| theirs.contains(*file) && !own.contains(*file))
        .cloned()
        .collect()
}

/// `path` from the worktree's top, as git names it.
pub(crate) fn inside(top: &str, dir: &str, path: &str) -> Option<String> {
    let path = absolute(path, dir).replace('\\', "/");
    from_top(top, &path).or_else(|| from_top(top, &real_path(&path)))
}

/// The file `path` names, from the worktree's top, when it is one of those asked
/// for: through its links too, as an edit to a linked CLAUDE.md changes AGENTS.md.
pub(crate) fn among(top: &str, dir: &str, path: &str, of: impl Fn(&str) -> bool) -> Option<String> {
    inside(top, dir, path)
        .filter(|file| of(file))
        .or_else(|| held_at(top, &absolute(path, dir).replace('\\', "/")).filter(|file| of(file)))
}

#[cfg(test)]
#[path = "agent_checkpoint_whose_tests.rs"]
mod tests;
