//! Which saved copy (agent_checkpoint_git.rs) each agent turn started and
//! ended at, kept in ~/.lpm beside the session and tab it was for, with no
//! prompt text. The conversation feed gives each prompt its turn's checkpoint
//! from here by time, a lookup and never a git call.
use crate::agent_checkpoint_git::Snap;
use crate::agent_checkpoint_whose::{among, changes_files};
use crate::agent_conversation::{Body, Item, What};
use crate::remote_answers::AgentSession;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeSet, HashMap, HashSet};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{LazyLock, Mutex};

const KEEP_MS: i64 = 7 * 24 * 3600 * 1000;
/// Turns kept per session, or per tab for a session lpm never learned.
const KEEP_TURNS: usize = 50;
/// Copies kept per worktree from before an undo, for its Undo.
const KEEP_SAFETY: usize = 20;
/// The transcript's clock may run a little ahead of the hook's.
const SKEW_MS: i64 = 5_000;
/// A turn's start is reported as its prompt goes in, not long before it.
const EARLY_MS: i64 = 60_000;

/// A file put back to how it was before a turn.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub(crate) struct TakenBack {
    /// From the worktree's top, as git names it.
    pub(crate) file: String,
    /// As the agent's transcript names it; empty when it went back with others.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub(crate) path: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Record {
    pub(crate) id: String,
    /// "provider/session"; empty until lpm learns the tab's session.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub(crate) session: String,
    pub(crate) key: String,
    pub(crate) pane: String,
    pub(crate) project: String,
    /// Where its git commands run.
    pub(crate) dir: String,
    /// The worktree's top, which turns of different tabs share.
    pub(crate) top: String,
    /// When the turn started.
    pub(crate) at: i64,
    /// When its start was saved: anything the agent did before this is in it.
    pub(crate) taken: i64,
    pub(crate) start: Snap,
    /// On a safety copy: the files as the undo left them.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) end: Option<Snap>,
    /// When its end was saved.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) ended: Option<i64>,
    /// Files the turn changed, once it ended.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) files: Option<u32>,
    /// Files its copies hold changes to that aren't its own, from the worktree's
    /// top (agent_checkpoint_whose.rs): undoing it leaves them.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub(crate) theirs: Vec<String>,
    /// Files it changed that were put back, by themselves or with the whole turn:
    /// undoing it leaves them.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub(crate) taken_back: Vec<TakenBack>,
    /// It ended where a stop left it, which the agent's own word on its end moves.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub(crate) stopped: bool,
    /// A prompt that waited for the turn before it, which started when that ended.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub(crate) queued: bool,
    /// Its changes were taken back, so there's nothing left to undo.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub(crate) undone: bool,
    /// Not a turn: the files as they were before an undo, for its Undo.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub(crate) safety: bool,
    /// On a safety copy: the turns that undo left nothing of.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub(crate) undid: Vec<String>,
    /// On a safety copy: each file that went back, after the turn it was of.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub(crate) undid_files: Vec<(String, String)>,
}

impl Record {
    pub(crate) fn offered(&self) -> bool {
        !self.safety && !self.undone && self.files != Some(0)
    }

    /// The files its copies hold changes to that undoing it leaves.
    pub(crate) fn left(&self) -> Vec<String> {
        let taken = self.taken_back.iter().map(|taken| &taken.file);
        self.theirs.iter().chain(taken).cloned().collect()
    }

    /// Whether both are of one chat, which goes on in another tab after a restart.
    pub(crate) fn same_chat(&self, other: &Record) -> bool {
        if self.session.is_empty() || other.session.is_empty() {
            self.pane == other.pane
        } else {
            self.session == other.session
        }
    }

    /// Whether it is a later turn of `other`'s chat, in the same worktree.
    pub(crate) fn follows(&self, other: &Record) -> bool {
        !self.safety && self.top == other.top && self.at > other.at && self.same_chat(other)
    }
}

static RECORDS: LazyLock<Mutex<Option<Vec<Record>>>> = LazyLock::new(|| Mutex::new(None));
static CHANGES: AtomicU64 = AtomicU64::new(0);
static NEXT_ID: AtomicU64 = AtomicU64::new(0);

fn path() -> PathBuf {
    crate::config::lpm_dir().join("agent-checkpoints.json")
}

/// Grows with every change, so a feed knows to fill its prompts again.
pub(crate) fn changes() -> u64 {
    CHANGES.load(Ordering::Relaxed)
}

pub(crate) fn next_id(now: i64) -> String {
    let now = u64::try_from(now).unwrap_or(0);
    let mut last = NEXT_ID.load(Ordering::Relaxed);
    loop {
        let id = now.max(last + 1);
        match NEXT_ID.compare_exchange(last, id, Ordering::Relaxed, Ordering::Relaxed) {
            Ok(_) => return id.to_string(),
            Err(seen) => last = seen,
        }
    }
}

pub(crate) fn read<T>(f: impl FnOnce(&[Record]) -> T) -> T {
    let mut kept = RECORDS.lock().unwrap();
    f(kept.get_or_insert_with(load))
}

/// Changes the list, saves it and tells the feeds.
pub(crate) fn change<T>(f: impl FnOnce(&mut Vec<Record>) -> T) -> T {
    let (out, saved) = {
        let mut kept = RECORDS.lock().unwrap();
        let records = kept.get_or_insert_with(load);
        let out = f(records);
        (out, serde_json::to_vec(records).unwrap_or_default())
    };
    CHANGES.fetch_add(1, Ordering::Relaxed);
    if cfg!(test) {
        return out;
    }
    if let Err(e) = crate::fsatomic::write(&path(), &saved, crate::fsatomic::Mode::Exact(0o600)) {
        eprintln!("warning: could not save agent checkpoints: {e}");
    }
    out
}

fn load() -> Vec<Record> {
    if cfg!(test) {
        return Vec::new();
    }
    std::fs::read(path())
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

pub(crate) fn find(id: &str) -> Option<Record> {
    read(|records| records.iter().find(|r| r.id == id).cloned())
}

/// Drops what's past keeping, and says, by worktree, the saved copies no
/// record holds any more.
pub(crate) fn prune(records: &mut Vec<Record>, now: i64) -> HashMap<String, Vec<String>> {
    let before: Vec<Record> = records.clone();
    records.retain(|r| now - r.at < KEEP_MS);
    let mut seen: HashMap<String, usize> = HashMap::new();
    let mut kept = vec![true; records.len()];
    for (i, r) in records.iter().enumerate().rev() {
        let (group, cap) = if r.safety {
            (format!("safety:{}", r.top), KEEP_SAFETY)
        } else if r.session.is_empty() {
            (format!("pane:{}", r.pane), KEEP_TURNS)
        } else {
            (format!("session:{}", r.session), KEEP_TURNS)
        };
        let n = seen.entry(group).or_default();
        *n += 1;
        kept[i] = *n <= cap;
    }
    let mut keep = kept.into_iter();
    records.retain(|_| keep.next().unwrap_or(true));
    let held: HashSet<(&str, &str)> = records
        .iter()
        .flat_map(|r| snap_ids(r).map(move |id| (r.top.as_str(), id)))
        .collect();
    let mut gone: HashMap<String, Vec<String>> = HashMap::new();
    for r in &before {
        for id in snap_ids(r) {
            if held.contains(&(r.top.as_str(), id)) {
                continue;
            }
            let ids = gone.entry(r.dir.clone()).or_default();
            if !ids.iter().any(|kept| kept == id) {
                ids.push(id.to_string());
            }
        }
    }
    gone
}

fn snap_ids(r: &Record) -> impl Iterator<Item = &str> {
    std::iter::once(r.start.id.as_str()).chain(r.end.as_ref().map(|e| e.id.as_str()))
}

/// Every saved copy a record of the worktree `top` holds.
pub(crate) fn held_in(top: &str) -> HashSet<String> {
    read(|records| {
        records
            .iter()
            .filter(|r| r.top == top)
            .flat_map(snap_ids)
            .map(String::from)
            .collect()
    })
}

/// The turn the agent reporting under `key` was on at `at`, while nothing said
/// it ended; the agent's own word (`agents_word`) also ends one a key had stopped.
pub(crate) fn open_turn<'a>(
    records: &'a [Record],
    key: &str,
    project: &str,
    at: i64,
    agents_word: bool,
) -> Option<&'a Record> {
    let own = |r: &&Record| !r.safety && r.key == key && r.project == project && r.at <= at;
    let open = |r: &&Record| r.end.is_none() || (agents_word && r.stopped);
    records.iter().rev().find(own).filter(open)
}

/// The agents whose turns `pane` still has open, as (project, key).
pub(crate) fn agents_on(records: &[Record], pane: &str) -> BTreeSet<(String, String)> {
    records
        .iter()
        .filter(|r| !r.safety && r.end.is_none() && r.pane == pane)
        .map(|r| (r.project.clone(), r.key.clone()))
        .collect()
}

/// Gives each prompt in `items` the checkpoint its turn started at, when one
/// was saved before the agent did anything. `rest` is what comes after `items`,
/// where the last turn may go on.
pub(crate) fn fill(session: Option<&AgentSession>, items: &mut [Item], rest: &[Item]) {
    let Some(session) = session else {
        return;
    };
    let key = session.key();
    let mut turns: Vec<Record> = read(|records| {
        records
            .iter()
            .filter(|r| r.session == key && !r.safety)
            .cloned()
            .collect()
    });
    if turns.is_empty() {
        return;
    }
    turns.sort_by_key(|r| r.at);
    for (at, turn) in paired(&turns, items) {
        let undone = undone_files(turn, items[at + 1..].iter().chain(rest));
        if let Body::Prompt {
            checkpoint,
            undone_files,
            ..
        } = &mut items[at].body
        {
            *checkpoint = turn.offered().then(|| turn.id.clone());
            *undone_files = undone;
        }
    }
}

/// The files of `turn` that went back, as the transcript names them in `after`,
/// which starts with what the turn did.
fn undone_files<'a>(turn: &Record, after: impl Iterator<Item = &'a Item>) -> Vec<String> {
    let taken = &turn.taken_back;
    let mut paths: Vec<String> = taken
        .iter()
        .filter(|t| !t.path.is_empty())
        .map(|t| t.path.clone())
        .collect();
    if taken.is_empty() {
        return paths;
    }
    let mut looked_at = HashSet::new();
    let edits = after
        .take_while(|item| !matches!(item.body, Body::Prompt { .. }))
        .filter_map(|item| match &item.body {
            Body::Tool(call) if call.what == What::Edit && !call.path.is_empty() => {
                Some(&call.path)
            }
            _ => None,
        })
        .filter(|path| looked_at.insert(path.as_str()));
    for path in edits {
        let went_back = |file: &str| taken.iter().any(|t| t.file == file);
        if !paths.contains(path) && among(&turn.top, &turn.dir, path, went_back).is_some() {
            paths.push(path.clone());
        }
    }
    paths
}

/// Each prompt in `items` that a turn in `turns` (oldest first) started at, with
/// that turn, when its copies say what it changed.
pub(crate) fn paired<'a>(turns: &'a [Record], items: &[Item]) -> Vec<(usize, &'a Record)> {
    let prompts: Vec<(usize, i64)> = items
        .iter()
        .enumerate()
        .filter_map(|(i, item)| match (&item.body, item.at) {
            (Body::Prompt { .. }, Some(at)) => Some((i, at)),
            _ => None,
        })
        .collect();
    let mut out = Vec::new();
    for (k, &(index, at)) in prompts.iter().enumerate() {
        let before = k.checked_sub(1).map(|p| prompts[p].1);
        let next = prompts.get(k + 1);
        let own = turns
            .iter()
            .filter(|r| !r.queued)
            .filter(|r| r.at >= at - EARLY_MS && r.at <= at + SKEW_MS)
            .filter(|r| before.is_none_or(|b| r.at > b + SKEW_MS))
            .min_by_key(|r| (r.at - at).abs());
        let waited = || {
            turns
                .iter()
                .filter(|r| r.queued && r.at > at)
                .find(|r| next.is_none_or(|&(_, n)| r.at < n - SKEW_MS))
        };
        let Some(turn) = own.or_else(waited) else {
            continue;
        };
        let end = next.map_or(items.len(), |&(i, _)| i);
        let did = &items[index + 1..end];
        // How a turn left the files is saved a moment after it ends: one that only
        // talked has nothing to undo meanwhile.
        let talked = turn.files.is_none() && !acted(did);
        if !talked && !acted_before(did, turn.taken) {
            out.push((index, turn));
        }
    }
    out
}

fn acted(turn: &[Item]) -> bool {
    turn.iter()
        .any(|item| matches!(&item.body, Body::Tool(call) if changes_files(call.what)))
}

/// Whether the agent changed anything in its turn before `taken`, which the
/// copy would then hold.
fn acted_before(turn: &[Item], taken: i64) -> bool {
    turn.iter().any(|item| match (&item.body, item.at) {
        (Body::Tool(call), Some(at)) => matches!(call.what, What::Edit | What::Run) && at < taken,
        _ => false,
    })
}

#[cfg(test)]
#[path = "agent_checkpoint_store_tests.rs"]
pub(crate) mod tests;
