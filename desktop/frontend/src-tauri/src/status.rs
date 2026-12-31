// Per-pane status store — port of desktop/status.go.
//
// Agents running inside panes report status over the unix socket (socketsrv.rs),
// which lands here as StatusEntry rows keyed by (project, key). The store feeds
// the `statusEntries` array of each ProjectInfo (so badges render) and the
// pane-level ClearStatus command (tab-click dismiss of Done/Error).
use crate::rt::AppHandle;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::sync::{Arc, RwLock};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{Emitter, State};

pub use askers::Asker;

mod askers;
mod moving;
pub mod saved;
pub mod schedules;
pub mod seen;
pub mod unread;

#[allow(dead_code)] // agents send "Running"; kept for the full StatusKind set
pub const STATUS_RUNNING: &str = "Running";
pub const STATUS_DONE: &str = "Done";
pub const STATUS_WAITING: &str = "Waiting";
pub const STATUS_ERROR: &str = "Error";

fn is_zero(v: &i64) -> bool {
    *v == 0
}

#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(default)]
pub struct StatusEntry {
    pub key: String,
    pub value: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub icon: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub color: String,
    pub priority: i64,
    pub timestamp: i64, // unix millis — when this state began
    #[serde(rename = "agentPID", skip_serializing_if = "is_zero")]
    pub agent_pid: i64,
    #[serde(rename = "paneID", skip_serializing_if = "String::is_empty")]
    pub pane_id: String,
    /// When the agent picked this turn up, carried across the states within it
    /// so a UI can say how long the work has run rather than how long it has
    /// been in its latest state. Zero when the turn's start was never seen.
    #[serde(rename = "turnStart", skip_serializing_if = "is_zero")]
    pub turn_start: i64,
    /// When the turn finished, so an elapsed reading can stop there instead of
    /// counting on past the work it measures. Zero while the turn is running.
    #[serde(rename = "endedAt", skip_serializing_if = "is_zero")]
    pub ended_at: i64,
    /// A Waiting only the agent's own hooks can end. An MCP dialog answers with
    /// ElicitationResult, and the tool call's spinner keeps animating while it
    /// waits, so what the pane draws says nothing about it (agentturn.rs).
    #[serde(skip)]
    pub held: bool,
    /// Prompts submitted while this turn was still going. Claude runs each as a
    /// turn of its own once this one stops — with no start hook of its own, its
    /// UserPromptSubmit having fired at queue time.
    #[serde(skip)]
    pub queued: u32,
    /// A Running that starts a turn of its own, though the entry it replaces
    /// still shows the last one going: that one only waits beside background
    /// work (donehold.rs), or was stopped (agentturn.rs). Used up as it's stored.
    #[serde(skip)]
    pub fresh: bool,
    /// When the agent last reported this state, a re-report included: the dedup
    /// keeps `timestamp` at the first one, but each says the agent is still here.
    #[serde(skip)]
    pub reported_at: i64,
    /// The process that made the report, in this machine's terms only on a local
    /// pane. Zero when the report didn't say.
    #[serde(skip)]
    pub reporter_pid: i32,
    /// A tool call of the main thread is running: it draws nothing of its own,
    /// and a fullscreen agent scrolled away from its spinner draws nothing at all.
    #[serde(skip)]
    pub tool: bool,
    /// Who a Waiting is waiting for, the one whose question is on screen first.
    /// Empty when the report didn't say (a Notification).
    #[serde(skip)]
    pub askers: Vec<Asker>,
    /// A Waiting for a dialog of several steps (questions, plan feedback): an
    /// answer to one step is not the end of it: the hooks say when it is, or the
    /// transcript when one called it off (agentturn.rs).
    #[serde(skip)]
    pub form: bool,
    /// A Waiting whose question took over from an answered one, so it is news
    /// though the agent was waiting already.
    #[serde(skip)]
    pub follows: bool,
    /// A Waiting whose question came up behind an answered one, and which nobody
    /// has been told of yet (nextask.rs).
    #[serde(skip)]
    pub untold: bool,
    /// A Running a manual /compact started, which its PostCompact takes back.
    #[serde(skip)]
    pub compact: bool,
    /// The finish that Running stood in for, which comes back when it ends.
    #[serde(skip)]
    pub before: Option<Box<StatusEntry>>,
    /// When the user opened this finished agent, which made it seen (seen.rs).
    /// Zero on every entry `list` gives.
    #[serde(rename = "seenAt", skip_serializing_if = "is_zero")]
    pub seen_at: i64,
    /// A seen agent marked unread again: back in the list, but its finish was
    /// already announced, so nothing announces it a second time.
    #[serde(skip)]
    pub revived: bool,
    /// When the turn stopped beside background shells, on a Running that only
    /// waits for them (donehold.rs). Set by `list` alone, never stored.
    #[serde(rename = "pausedAt", skip_serializing_if = "is_zero")]
    pub paused_at: i64,
    /// What those shells are, as the model described each.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub shells: Vec<String>,
}

/// The `askers` entry of a question the main thread asked.
pub const MAIN_ASKER: &str = "main";

impl StatusEntry {
    /// A Waiting a sub-agent raised, which the main thread's own reports don't
    /// answer.
    pub fn sub_agent_asking(&self) -> bool {
        self.value == STATUS_WAITING && self.askers.iter().any(|a| a.id != MAIN_ASKER)
    }

    /// How long the turn has run: up to its end once it ended, up to `now`
    /// while it goes on. None when its start was never seen.
    pub fn turn_elapsed_ms(&self, now: i64) -> Option<u64> {
        if self.turn_start <= 0 {
            return None;
        }
        let end = if self.ended_at > 0 {
            self.ended_at
        } else {
            now
        };
        u64::try_from(end - self.turn_start).ok()
    }
}

/// Carry `turn_start` from the entry being replaced, and stamp `ended_at` when
/// this is the report that ends the turn. A turn spans the states the agent is
/// live in, so an approval pause (Running -> Waiting -> Running) stays one turn.
/// Done and Error both end one — an Error is the turn failing — so the next
/// report, like one with nothing before it, starts a fresh turn rather than
/// timing the new work from the start of the failed one.
fn carry_turn(existing: Option<&StatusEntry>, incoming: &mut StatusEntry) {
    let fresh = std::mem::take(&mut incoming.fresh);
    let existing = existing.filter(|_| !fresh);
    let started = existing.filter(|e| is_live(&e.value)).map(|e| {
        if e.turn_start > 0 {
            e.turn_start
        } else {
            e.timestamp
        }
    });
    if is_live(&incoming.value) {
        incoming.turn_start = started.unwrap_or(incoming.timestamp);
        incoming.ended_at = 0;
        incoming.queued = existing
            .filter(|e| is_live(&e.value))
            .map_or(0, |e| e.queued);
    } else if incoming.value == STATUS_DONE || incoming.value == STATUS_ERROR {
        incoming.turn_start = started.unwrap_or(0);
        incoming.ended_at = incoming.timestamp;
    }
}

/// project -> (key -> entry)
type Buckets = HashMap<String, HashMap<String, StatusEntry>>;

/// Drop every entry of `project` in `map` for which `drop` returns true, removing
/// the project bucket once it empties. Returns whether anything was removed.
fn retain_in(map: &RwLock<Buckets>, project: &str, drop: impl Fn(&StatusEntry) -> bool) -> bool {
    let mut m = map.write().unwrap();
    let Some(bucket) = m.get_mut(project) else {
        return false;
    };
    let before = bucket.len();
    bucket.retain(|_, e| !drop(e));
    let changed = bucket.len() != before;
    if changed && bucket.is_empty() {
        m.remove(project);
    }
    changed
}

/// Point every entry of `project` in `map` on `old_pane_id` at `new_pane_id`.
fn repane_in(map: &RwLock<Buckets>, project: &str, old_pane_id: &str, new_pane_id: &str) -> bool {
    let mut m = map.write().unwrap();
    let Some(bucket) = m.get_mut(project) else {
        return false;
    };
    let mut moved = false;
    for e in bucket.values_mut().filter(|e| e.pane_id == old_pane_id) {
        e.pane_id = new_pane_id.to_string();
        moved = true;
    }
    moved
}

#[derive(Default)]
pub struct StatusStore {
    entries: RwLock<Buckets>,
    // Tabs the user closed that can still be reopened: their agents keep
    // running and reporting, but nobody is shown or told about a tab that is gone.
    closing: RwLock<HashSet<String>>,
    // Pane ids a reconnected tab left behind, to the id it has now.
    moved: RwLock<HashMap<String, String>>,
    // (project, key) -> how many reports its agent has made, so a report held
    // back (donehold.rs) can tell whether the agent has spoken since. lpm's own
    // inferences (agentturn.rs) change entries without counting here.
    revs: RwLock<HashMap<(String, String), u64>>,
    // project -> (key -> entry): finished agents the user has opened (seen.rs).
    // Kept apart from `entries` so nothing that reads those — badges, chimes,
    // notifications — hears of them again. Always locked after `entries`.
    seen: RwLock<Buckets>,
    // Pane id -> the session on it that will wake itself up (schedules.rs).
    scheduled: RwLock<HashMap<String, schedules::Scheduled>>,
}

/// How many reconnects the store remembers; past it, the oldest are forgotten.
const MOVED_CAP: usize = 256;

/// Dedup gate (status.go shouldReplace): re-reporting the same status emits no
/// event, so timestamp and pid don't count. The pane does: a report that only
/// moves an agent to another tab must still move its badge there. So does a new
/// turn, which the same value can start.
fn should_replace(existing: &StatusEntry, incoming: &StatusEntry) -> bool {
    incoming.fresh
        || existing.value != incoming.value
        || existing.icon != incoming.icon
        || existing.color != incoming.color
        || existing.priority != incoming.priority
        || existing.pane_id != incoming.pane_id
}

/// Whether `current` is still the report `seen` was taken of: the dedup above
/// keeps a re-reported entry's timestamp, so value and timestamp name a report —
/// and a question another asker joined or left since is not the one seen, nor
/// one an MCP form or question form took over (approving a tool can open its form).
pub(crate) fn same_report(current: &StatusEntry, seen: &StatusEntry) -> bool {
    current.value == seen.value
        && current.timestamp == seen.timestamp
        && current.askers == seen.askers
        && current.held == seen.held
        && current.form == seen.form
}

/// Whether an agent's hooks report under `key` (agentkind.rs).
pub fn is_agent_key(key: &str) -> bool {
    crate::agentkind::AgentKind::of_key(key).is_some()
}

/// A state an agent holds only while something is happening right now.
pub fn is_live(value: &str) -> bool {
    value == STATUS_RUNNING || value == STATUS_WAITING
}

pub fn now_millis() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

impl StatusStore {
    pub fn new() -> Self {
        Self::default()
    }

    /// Whether storing `entry` changed anything.
    #[cfg(test)]
    pub fn set(&self, project: &str, entry: StatusEntry) -> bool {
        self.store(project, entry).is_some()
    }

    /// Store a report, handing back the entry as now held — dated into its
    /// turn — when it changed anything (the caller should emit status-changed).
    pub fn store(&self, project: &str, mut entry: StatusEntry) -> Option<StatusEntry> {
        let mut m = self.entries.write().unwrap();
        let bucket = m.entry(project.to_string()).or_default();
        entry.reported_at = entry.timestamp;
        // A re-report of the state already held keeps the entry it would have
        // replaced, timestamps and all, so the turn is dated from its first
        // report rather than its latest. What it says about right now is kept.
        if let Some(e) = bucket
            .get_mut(&entry.key)
            .filter(|e| !should_replace(e, &entry))
        {
            e.reported_at = entry.reported_at;
            e.reporter_pid = entry.reporter_pid;
            e.tool = entry.tool;
            e.compact &= entry.compact;
            return None;
        }
        let existing = bucket.get(&entry.key);
        // A /compact of a session already working takes back only what it added.
        entry.compact &= !existing.is_some_and(|e| is_live(&e.value));
        if entry.compact {
            entry.before = existing.cloned().map(Box::new);
        }
        carry_turn(existing, &mut entry);
        bucket.insert(entry.key.clone(), entry.clone());
        // A /compact is no new turn: the finish it follows stays seen.
        if !entry.compact {
            self.forget_seen(project, &entry);
        }
        Some(entry)
    }

    /// Count a report the agent made under `key`, returning the new count.
    pub fn note_report(&self, project: &str, key: &str) -> u64 {
        let mut revs = self.revs.write().unwrap();
        let rev = revs
            .entry((project.to_string(), key.to_string()))
            .or_default();
        *rev += 1;
        *rev
    }

    /// How many reports the agent has made under `key`.
    pub fn rev(&self, project: &str, key: &str) -> u64 {
        let revs = self.revs.read().unwrap();
        revs.get(&(project.to_string(), key.to_string()))
            .copied()
            .unwrap_or(0)
    }

    /// The entry `key` holds right now.
    pub fn get(&self, project: &str, key: &str) -> Option<StatusEntry> {
        let m = self.entries.read().unwrap();
        m.get(project)?.get(key).cloned()
    }

    /// Change the entry `key` holds in place, leaving everything that dates or
    /// orders it alone. Nothing is announced: the visible state stays the same.
    pub fn amend(&self, project: &str, key: &str, change: impl FnOnce(&mut StatusEntry)) -> bool {
        let mut m = self.entries.write().unwrap();
        let Some(e) = m.get_mut(project).and_then(|b| b.get_mut(key)) else {
            return false;
        };
        change(e);
        true
    }

    /// Take back the Running a manual /compact started, and nothing else: a
    /// session that was already working when it compacted still is, and one
    /// that had finished is finished again, without announcing it twice.
    pub fn clear_compact(&self, project: &str, key: &str) -> bool {
        let mut m = self.entries.write().unwrap();
        let Some(bucket) = m.get_mut(project) else {
            return false;
        };
        if !bucket
            .get(key)
            .is_some_and(|e| e.compact && is_live(&e.value))
        {
            return false;
        }
        match bucket.remove(key).and_then(|e| e.before) {
            Some(mut before) => {
                before.revived = true;
                bucket.insert(key.to_string(), *before);
            }
            None if bucket.is_empty() => {
                m.remove(project);
            }
            None => {}
        }
        true
    }

    /// Remove `key` only if it still holds the report that was observed — a hook
    /// that reported since then knows better than whoever observed the old one.
    pub fn clear_if_unchanged(&self, project: &str, key: &str, seen: &StatusEntry) -> bool {
        let mut m = self.entries.write().unwrap();
        let Some(bucket) = m.get_mut(project) else {
            return false;
        };
        if !bucket.get(key).is_some_and(|e| same_report(e, seen)) {
            return false;
        }
        bucket.remove(key);
        if bucket.is_empty() {
            m.remove(project);
        }
        true
    }

    /// Replace the observed report with `next`, under the same condition as
    /// [`Self::clear_if_unchanged`]. The turn carries over as with any report.
    pub fn replace_if_unchanged(
        &self,
        project: &str,
        seen: &StatusEntry,
        mut next: StatusEntry,
    ) -> bool {
        let mut m = self.entries.write().unwrap();
        let Some(bucket) = m.get_mut(project) else {
            return false;
        };
        let Some(existing) = bucket.get(&seen.key).filter(|e| same_report(e, seen)) else {
            return false;
        };
        carry_turn(Some(existing), &mut next);
        bucket.insert(next.key.clone(), next);
        true
    }

    /// Count a submitted prompt against `key`'s turn when that turn is still
    /// working, so it queues rather than restarting it. False otherwise, in which
    /// case the prompt simply starts a turn: one sent while the agent waits on a
    /// dialog is the answer that ends the wait.
    pub fn queue_prompt(&self, project: &str, key: &str) -> bool {
        let mut m = self.entries.write().unwrap();
        let Some(e) = m.get_mut(project).and_then(|b| b.get_mut(key)) else {
            return false;
        };
        if e.value != STATUS_RUNNING {
            return false;
        }
        e.queued += 1;
        true
    }

    /// Take one queued prompt off `key`'s live turn, if it has any.
    pub fn take_queued_prompt(&self, project: &str, key: &str) -> bool {
        let mut m = self.entries.write().unwrap();
        let Some(e) = m.get_mut(project).and_then(|b| b.get_mut(key)) else {
            return false;
        };
        if !is_live(&e.value) || e.queued == 0 {
            return false;
        }
        e.queued -= 1;
        true
    }

    /// Retire what other sessions of the same agent left on `pane` when `key`
    /// reports there. A terminal runs one agent session in its foreground at a
    /// time, so another one's report there is over: one still marked working
    /// stopped without saying so and, outranking the live one, hid what that one
    /// reported; a finish (the session before a /clear, or before the agent was
    /// started again in the tab) would count as a second agent on the tab.
    /// Keys that name their pane instead (Codex's) mean another one on it was
    /// carried over from the pane id the tab had before it reconnected.
    pub fn retire_other_sessions(&self, project: &str, key: &str, pane: &str) -> bool {
        if pane.is_empty() {
            return false;
        }
        let Some(agent) = crate::agentkind::AgentKind::of_key(key) else {
            return false;
        };
        self.retain_where(project, |e| {
            e.key != key && e.pane_id == pane && e.key.starts_with(agent.key_prefix())
        })
    }

    /// Every agent report that says something is happening on a terminal right
    /// now, with its project.
    pub fn live_agent_entries(&self) -> Vec<(String, StatusEntry)> {
        let m = self.entries.read().unwrap();
        m.iter()
            .flat_map(|(project, bucket)| {
                bucket
                    .values()
                    .filter(|e| is_agent_key(&e.key) && is_live(&e.value) && !e.pane_id.is_empty())
                    .map(move |e| (project.clone(), e.clone()))
            })
            .collect()
    }

    /// The terminals [`Self::live_agent_entries`] are on.
    pub fn live_agent_panes(&self) -> std::collections::BTreeSet<String> {
        self.live_agent_entries()
            .into_iter()
            .map(|(_, entry)| entry.pane_id)
            .collect()
    }

    /// The terminals among those with an agent at work, not only waiting for an answer.
    pub fn working_agent_panes(&self) -> std::collections::BTreeSet<String> {
        self.live_agent_entries()
            .into_iter()
            .filter(|(_, entry)| entry.value == STATUS_RUNNING)
            .map(|(_, entry)| entry.pane_id)
            .collect()
    }

    /// How many terminals have an agent at work, and how many only ones that wait
    /// for an answer.
    pub fn agent_pane_counts(&self) -> (usize, usize) {
        let m = self.entries.read().unwrap();
        let (mut live, mut working) = (HashSet::new(), HashSet::new());
        for e in m.values().flat_map(|bucket| bucket.values()) {
            if !is_agent_key(&e.key) || !is_live(&e.value) || e.pane_id.is_empty() {
                continue;
            }
            live.insert(e.pane_id.as_str());
            if e.value == STATUS_RUNNING {
                working.insert(e.pane_id.as_str());
            }
        }
        (working.len(), live.len() - working.len())
    }

    /// [`Self::live_agent_entries`] of one terminal.
    pub fn live_agent_entries_on(&self, project: &str, pane_id: &str) -> Vec<StatusEntry> {
        let m = self.entries.read().unwrap();
        m.get(project)
            .map(|bucket| {
                bucket
                    .values()
                    .filter(|e| e.pane_id == pane_id && is_agent_key(&e.key) && is_live(&e.value))
                    .cloned()
                    .collect()
            })
            .unwrap_or_default()
    }

    /// Remove `key` only while it says something is happening now: whatever
    /// ended the agent leaves a finish or a problem for the user to see.
    pub fn clear_live(&self, project: &str, key: &str) -> bool {
        let mut m = self.entries.write().unwrap();
        let Some(bucket) = m.get_mut(project) else {
            return false;
        };
        if !bucket.get(key).is_some_and(|e| is_live(&e.value)) {
            return false;
        }
        bucket.remove(key);
        if bucket.is_empty() {
            m.remove(project);
        }
        true
    }

    pub fn clear(&self, project: &str, key: &str) -> bool {
        let unseen = retain_in(&self.seen, project, |e| e.key == key);
        let mut m = self.entries.write().unwrap();
        let Some(bucket) = m.get_mut(project) else {
            return unseen;
        };
        if bucket.remove(key).is_none() {
            return unseen;
        }
        if bucket.is_empty() {
            m.remove(project);
        }
        true
    }

    fn retain_where<F: Fn(&StatusEntry) -> bool>(&self, project: &str, drop: F) -> bool {
        retain_in(&self.entries, project, drop)
    }

    /// Remove every entry of `project` whose value==value && pane_id==pane_id.
    /// Drives the tab-click dismiss (status.go ClearByPaneValue).
    pub fn clear_by_pane_value(&self, project: &str, pane_id: &str, value: &str) -> bool {
        self.retain_where(project, |e| e.value == value && e.pane_id == pane_id)
    }

    /// Remove every entry of `project` for `pane_id`, regardless of value.
    /// Drives close cleanup so a killed pane leaves no orphaned status behind
    /// (a stale Waiting/Done would otherwise outrank a new pane's status).
    pub fn clear_pane(&self, project: &str, pane_id: &str) -> bool {
        self.release_pane(pane_id);
        let unseen =
            !pane_id.is_empty() && retain_in(&self.seen, project, |e| e.pane_id == pane_id);
        let unscheduled = self.unschedule_pane(pane_id);
        self.retain_where(project, |e| e.pane_id == pane_id) || unseen || unscheduled
    }

    /// Keep a closing tab's statuses out of every list until the close is undone
    /// (`release_pane`) or completed (`clear_pane`). True when that changed.
    pub fn hold_pane(&self, pane_id: &str) -> bool {
        self.closing.write().unwrap().insert(pane_id.to_string())
    }

    pub fn release_pane(&self, pane_id: &str) -> bool {
        self.closing.write().unwrap().remove(pane_id)
    }

    pub fn is_closing(&self, pane_id: &str) -> bool {
        !pane_id.is_empty() && self.closing.read().unwrap().contains(pane_id)
    }

    /// Hand everything `old_pane_id` showed to `new_pane_id`: a reconnected SSH
    /// terminal is the same tab under a new pane id. An agent in the host's tmux
    /// outlived the dropped connection and is still working or asking; one that
    /// died with it is retired the usual way — a working one once its terminal
    /// goes quiet, a question by a click on the tab (agentturn.rs). Its later
    /// reports, and any it queued while the connection was down, still name the
    /// old pane, so the move is remembered for them (`current_pane`).
    ///
    /// Key, value and timestamp are left alone so the phone's already-delivered
    /// notification is neither withdrawn nor sent a second time — `remote.rs`
    /// dedups on those three and never on the pane.
    pub fn move_pane(&self, project: &str, old_pane_id: &str, new_pane_id: &str) -> bool {
        // An empty pane would match every status set outside a terminal.
        if old_pane_id.is_empty() || old_pane_id == new_pane_id {
            return false;
        }
        self.remember_move(old_pane_id, new_pane_id);
        let moved = repane_in(&self.entries, project, old_pane_id, new_pane_id);
        let scheduled = self.repane_schedule(old_pane_id, new_pane_id);
        repane_in(&self.seen, project, old_pane_id, new_pane_id) || moved || scheduled
    }

    fn remember_move(&self, old_pane_id: &str, new_pane_id: &str) {
        let mut moved = self.moved.write().unwrap();
        if moved.len() >= MOVED_CAP {
            moved.clear();
        }
        for to in moved.values_mut().filter(|to| *to == old_pane_id) {
            *to = new_pane_id.to_string();
        }
        moved.insert(old_pane_id.to_string(), new_pane_id.to_string());
    }

    /// The pane a report naming `pane_id` belongs to now.
    pub fn current_pane(&self, pane_id: &str) -> String {
        self.moved
            .read()
            .unwrap()
            .get(pane_id)
            .cloned()
            .unwrap_or_else(|| pane_id.to_string())
    }

    /// Entries for a project, sorted priority desc, timestamp desc, key asc.
    /// Missing project -> empty Vec (serializes to `[]`, never `null`).
    pub fn list(&self, project: &str) -> Vec<StatusEntry> {
        let mut out = self.visible_in(&self.entries, project);
        for e in out.iter_mut().filter(|e| e.value == STATUS_RUNNING) {
            if let Some(paused) = crate::donehold::paused(project, &e.key) {
                e.paused_at = paused.since;
                e.shells = paused.shells;
            }
        }
        out.sort_by(|a, b| {
            b.priority
                .cmp(&a.priority)
                .then(b.timestamp.cmp(&a.timestamp))
                .then(a.key.cmp(&b.key))
        });
        out
    }

    /// `project`'s entries in `map`, but a closing tab's.
    fn visible_in(&self, map: &RwLock<Buckets>, project: &str) -> Vec<StatusEntry> {
        let m = map.read().unwrap();
        let Some(bucket) = m.get(project) else {
            return Vec::new();
        };
        let closing = self.closing.read().unwrap();
        bucket
            .values()
            .filter(|e| !closing.contains(&e.pane_id))
            .cloned()
            .collect()
    }

    /// Every agent report on a terminal, whatever it says, with its project.
    pub fn agent_entries(&self) -> Vec<(String, StatusEntry)> {
        let m = self.entries.read().unwrap();
        let closing = self.closing.read().unwrap();
        m.iter()
            .flat_map(|(project, bucket)| {
                bucket
                    .values()
                    .filter(|e| is_agent_key(&e.key) && !e.pane_id.is_empty())
                    .filter(|e| !closing.contains(&e.pane_id))
                    .map(move |e| (project.clone(), e.clone()))
            })
            .collect()
    }

    /// Every entry that names the process it speaks for (`--pid`), with its
    /// project — the agent sweep retires them once that process is gone.
    pub fn pid_entries(&self) -> Vec<(String, StatusEntry)> {
        let m = self.entries.read().unwrap();
        m.iter()
            .flat_map(|(project, bucket)| {
                bucket
                    .values()
                    .filter(|e| e.agent_pid > 0)
                    .map(move |e| (project.clone(), e.clone()))
            })
            .collect()
    }
}

/// App-level ClearStatus: the user looked at the status of `value` on pane
/// `pane_id` — a finish is kept as seen (seen.rs), anything else dismissed.
/// Frontend sends {project, paneId, value}; paneId -> pane_id via Tauri camelCase.
#[tauri::command]
pub fn clear_status(
    app: AppHandle,
    store: State<'_, Arc<StatusStore>>,
    project: String,
    pane_id: String,
    value: String,
) -> Result<(), String> {
    if seen::retire_viewed(&store, &project, &pane_id, &value) {
        let _ = app.emit("status-changed", &project);
    }
    Ok(())
}

/// App-level ClearPaneStatus: drop ALL status of a pane (used when its terminal
/// is closed). Frontend sends {project, paneId}; paneId -> pane_id via camelCase.
#[tauri::command]
pub fn clear_pane_status(
    app: AppHandle,
    store: State<'_, Arc<StatusStore>>,
    project: String,
    pane_id: String,
) -> Result<(), String> {
    if store.clear_pane(&project, &pane_id) {
        let _ = app.emit("status-changed", &project);
    }
    Ok(())
}

/// App-level HoldPaneStatus / ReleasePaneStatus: a tab closed with Undo still
/// on offer hides its statuses until the close is undone, or until
/// ClearPaneStatus completes it.
#[tauri::command]
pub fn hold_pane_status(
    app: AppHandle,
    store: State<'_, Arc<StatusStore>>,
    project: String,
    pane_id: String,
) -> Result<(), String> {
    if store.hold_pane(&pane_id) {
        let _ = app.emit("status-changed", &project);
    }
    Ok(())
}

#[tauri::command]
pub fn release_pane_status(
    app: AppHandle,
    store: State<'_, Arc<StatusStore>>,
    project: String,
    pane_id: String,
) -> Result<(), String> {
    if store.release_pane(&pane_id) {
        let _ = app.emit("status-changed", &project);
    }
    Ok(())
}

/// App-level MovePaneStatus: a remote terminal that came back under a new pane
/// id keeps the finishes and problems it was already showing. Frontend sends
/// {project, oldPaneId, newPaneId}.
#[tauri::command]
pub fn move_pane_status(
    app: AppHandle,
    store: State<'_, Arc<StatusStore>>,
    project: String,
    old_pane_id: String,
    new_pane_id: String,
) -> Result<(), String> {
    if store.move_pane(&project, &old_pane_id, &new_pane_id) {
        let _ = app.emit("status-changed", &project);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn agent_keys_are_the_ones_the_hooks_report_under() {
        assert!(is_agent_key("claude_code_9a15513b-e4a3"));
        assert!(is_agent_key("codex_pty-3"));
        // A caller's own key: `lpm set-status` names whatever it likes, and the
        // nested-agent rule has no business second-guessing it.
        assert!(!is_agent_key("deploy"));
        assert!(!is_agent_key("claude"));
        assert!(!is_agent_key("my_codex_run"));
    }

    fn entry(key: &str, value: &str, priority: i64, ts: i64, pane: &str) -> StatusEntry {
        StatusEntry {
            key: key.into(),
            value: value.into(),
            priority,
            timestamp: ts,
            pane_id: pane.into(),
            ..Default::default()
        }
    }

    // Issue #150: a re-report changes nothing anyone sees, but it does say who
    // is reporting now, which is what tells a working agent from an idle shell.
    #[test]
    fn a_re_report_keeps_the_entry_and_names_its_reporter() {
        let s = StatusStore::new();
        let reported = |pid| StatusEntry {
            reporter_pid: pid,
            ..entry("k", STATUS_RUNNING, 0, 100, "p-1")
        };
        assert!(s.set("p", reported(41)));
        assert!(!s.set("p", reported(42)));
        assert_eq!(only(&s, "p").reporter_pid, 42);
    }

    #[test]
    fn a_reconnected_codex_tab_keeps_one_codex() {
        let s = StatusStore::new();
        s.set("p", entry("codex_p-1", STATUS_DONE, 0, 100, "p-1"));
        assert!(s.move_pane("p", "p-1", "p-2"));
        assert!(s.retire_other_sessions("p", "codex_p-2", "p-2"));
        s.set("p", entry("codex_p-2", STATUS_RUNNING, 0, 200, "p-2"));
        assert_eq!(only(&s, "p").key, "codex_p-2");
        assert!(
            !s.retire_other_sessions("p", "claude_code_x", "p-2"),
            "another agent's stays"
        );
    }

    #[test]
    fn a_closing_tab_is_out_of_sight_until_reopened_or_closed_for_good() {
        let s = StatusStore::new();
        s.set("p", entry("a", STATUS_WAITING, 0, 100, "p-1"));
        s.set("p", entry("b", STATUS_RUNNING, 0, 100, "p-2"));
        assert!(s.hold_pane("p-1"));
        assert!(s.is_closing("p-1"));
        s.set("p", entry("a", STATUS_DONE, 0, 200, "p-1"));
        assert_eq!(
            s.list("p")
                .iter()
                .map(|e| e.key.as_str())
                .collect::<Vec<_>>(),
            ["b"]
        );

        assert!(s.release_pane("p-1"));
        assert_eq!(
            s.list("p").len(),
            2,
            "undo brings back what it reported meanwhile"
        );

        s.hold_pane("p-1");
        assert!(s.clear_pane("p", "p-1"));
        assert!(!s.is_closing("p-1"));
    }

    #[test]
    fn a_report_from_another_tab_moves_the_badge() {
        let s = StatusStore::new();
        s.set("p", entry("k", STATUS_RUNNING, 0, 100, "p-1"));
        assert!(s.set("p", entry("k", STATUS_RUNNING, 0, 200, "p-2")));
        let e = only(&s, "p");
        assert_eq!(e.pane_id, "p-2");
        assert_eq!(e.turn_start, 100, "still the same turn");
    }

    #[test]
    fn an_observed_report_is_only_retired_if_nothing_newer_came() {
        let s = StatusStore::new();
        s.set("p", entry("k", STATUS_WAITING, 0, 100, "p-1"));
        let seen = only(&s, "p");
        s.set("p", entry("k", STATUS_RUNNING, 0, 200, "p-1"));
        assert!(!s.clear_if_unchanged("p", "k", &seen));
        assert!(!s.replace_if_unchanged("p", &seen, entry("k", STATUS_RUNNING, 0, 300, "p-1")));
        assert_eq!(only(&s, "p").timestamp, 200);
        let seen = only(&s, "p");
        assert!(s.clear_if_unchanged("p", "k", &seen));
        assert!(s.list("p").is_empty());
    }

    // Approving an MCP tool opened its form, which the server's hook marked as
    // held: the answer's watch then turned the form's Waiting into Running.
    #[test]
    fn a_wait_a_form_took_over_is_not_the_one_seen() {
        let s = StatusStore::new();
        s.set("p", entry("k", STATUS_WAITING, 0, 100, "p-1"));
        let seen = only(&s, "p");
        s.amend("p", "k", |e| e.held = true);
        assert!(!s.replace_if_unchanged("p", &seen, entry("k", STATUS_RUNNING, 0, 300, "p-1")));
        assert!(only(&s, "p").held);
        let seen = only(&s, "p");
        s.amend("p", "k", |e| e.form = true);
        assert!(!s.clear_if_unchanged("p", "k", &seen));
    }

    #[test]
    fn an_answered_wait_resumes_the_same_turn() {
        let s = StatusStore::new();
        s.set("p", entry("k", STATUS_RUNNING, 0, 100, "p-1"));
        s.set("p", entry("k", STATUS_WAITING, 0, 200, "p-1"));
        let seen = only(&s, "p");
        assert!(s.replace_if_unchanged("p", &seen, entry("k", STATUS_RUNNING, 0, 300, "p-1")));
        let e = only(&s, "p");
        assert_eq!((e.value.as_str(), e.turn_start), (STATUS_RUNNING, 100));
    }

    #[test]
    fn a_live_clear_leaves_a_finish_for_the_user() {
        let s = StatusStore::new();
        s.set("p", entry("claude_code_a", STATUS_DONE, 0, 100, "p-1"));
        s.set("p", entry("claude_code_b", STATUS_WAITING, 0, 100, "p-1"));
        assert!(!s.clear_live("p", "claude_code_a"));
        assert!(s.clear_live("p", "claude_code_b"));
        assert_eq!(only(&s, "p").key, "claude_code_a");
    }

    #[test]
    fn live_agent_entries_are_agents_doing_something_on_a_terminal() {
        let s = StatusStore::new();
        s.set("p", entry("claude_code_a", STATUS_RUNNING, 0, 1, "p-1"));
        s.set("p", entry("codex_p-2", STATUS_WAITING, 0, 1, "p-2"));
        s.set("p", entry("claude_code_b", STATUS_DONE, 0, 1, "p-1"));
        s.set("p", entry("deploy", STATUS_RUNNING, 0, 1, "p-1"));
        s.set("q", entry("codex_x", STATUS_RUNNING, 0, 1, ""));
        let mut keys: Vec<String> = s
            .live_agent_entries()
            .into_iter()
            .map(|(_, e)| e.key)
            .collect();
        keys.sort();
        assert_eq!(keys, ["claude_code_a", "codex_p-2"]);
        assert_eq!(s.live_agent_entries_on("p", "p-1").len(), 1);
    }

    #[test]
    fn set_dedups_unchanged() {
        let s = StatusStore::new();
        assert!(
            s.set("p", entry("k", "Running", 0, 1, "p-1")),
            "first set changes"
        );
        assert!(
            !s.set("p", entry("k", "Running", 0, 999, "p-1")),
            "same value/icon/color/priority dedups"
        );
        assert!(
            s.set("p", entry("k", "Done", 0, 2, "p-1")),
            "value change replaces"
        );
    }

    fn only(s: &StatusStore, project: &str) -> StatusEntry {
        s.list(project).into_iter().next().expect("one entry")
    }

    #[test]
    fn turn_starts_at_the_first_active_report() {
        let s = StatusStore::new();
        s.set("p", entry("k", STATUS_RUNNING, 0, 100, "p-1"));
        let e = only(&s, "p");
        assert_eq!(e.turn_start, 100);
        assert_eq!(e.ended_at, 0, "a running turn has not ended");
    }

    #[test]
    fn turn_spans_an_approval_pause() {
        let s = StatusStore::new();
        s.set("p", entry("k", STATUS_RUNNING, 0, 100, "p-1"));
        s.set("p", entry("k", STATUS_WAITING, 0, 200, "p-1"));
        s.set("p", entry("k", STATUS_RUNNING, 0, 300, "p-1"));
        let e = only(&s, "p");
        assert_eq!(e.turn_start, 100, "one turn, not three");
        assert_eq!(e.timestamp, 300, "but the state itself began at 300");
    }

    #[test]
    fn done_keeps_the_turn_and_stamps_its_end() {
        let s = StatusStore::new();
        s.set("p", entry("k", STATUS_RUNNING, 0, 100, "p-1"));
        s.set("p", entry("k", STATUS_DONE, 0, 400, "p-1"));
        let e = only(&s, "p");
        assert_eq!(e.turn_start, 100);
        assert_eq!(e.ended_at, 400, "300ms of work, held still");
    }

    #[test]
    fn a_repeated_report_does_not_redate_the_turn() {
        let s = StatusStore::new();
        s.set("p", entry("k", STATUS_RUNNING, 0, 100, "p-1"));
        s.set("p", entry("k", STATUS_RUNNING, 0, 999, "p-1"));
        assert_eq!(only(&s, "p").turn_start, 100);
    }

    #[test]
    fn work_after_a_finish_is_a_new_turn() {
        let s = StatusStore::new();
        s.set("p", entry("k", STATUS_RUNNING, 0, 100, "p-1"));
        s.set("p", entry("k", STATUS_DONE, 0, 200, "p-1"));
        s.set("p", entry("k", STATUS_RUNNING, 0, 300, "p-1"));
        let e = only(&s, "p");
        assert_eq!(e.turn_start, 300);
        assert_eq!(e.ended_at, 0, "the finish stamp does not outlive its turn");
    }

    #[test]
    fn a_prompt_beside_background_work_starts_its_own_turn() {
        let s = StatusStore::new();
        s.set("p", entry("k", STATUS_RUNNING, 0, 100, "p-1"));
        s.queue_prompt("p", "k");
        let mut next = entry("k", STATUS_RUNNING, 0, 300, "p-1");
        next.fresh = true;
        let held = s.store("p", next).expect("a new turn");
        assert_eq!(
            (held.turn_start, held.timestamp, held.queued),
            (300, 300, 0)
        );
        s.set("p", entry("k", STATUS_RUNNING, 0, 350, "p-1"));
        s.set("p", entry("k", STATUS_DONE, 0, 400, "p-1"));
        let e = only(&s, "p");
        assert_eq!((e.turn_start, e.ended_at), (300, 400));
    }

    #[test]
    fn a_prompt_queued_behind_a_stopped_turn_starts_its_own() {
        let s = StatusStore::new();
        s.set("p", entry("k", STATUS_RUNNING, 0, 100, "p-1"));
        s.queue_prompt("p", "k");
        let seen = only(&s, "p");
        let mut next = entry("k", STATUS_RUNNING, 0, 300, "p-1");
        next.fresh = true;
        assert!(s.replace_if_unchanged("p", &seen, next));
        let e = only(&s, "p");
        assert_eq!((e.turn_start, e.queued, e.fresh), (300, 0, false));
    }

    #[test]
    fn a_finish_with_nothing_before_it_reports_no_turn() {
        let s = StatusStore::new();
        s.set("p", entry("k", STATUS_DONE, 0, 400, "p-1"));
        let e = only(&s, "p");
        assert_eq!(e.turn_start, 0, "how long it ran is unknowable");
        assert_eq!(e.ended_at, 400);
    }

    #[test]
    fn a_turn_is_timed_to_its_end_or_to_now() {
        let s = StatusStore::new();
        s.set("p", entry("k", STATUS_RUNNING, 0, 100, "p-1"));
        assert_eq!(only(&s, "p").turn_elapsed_ms(250), Some(150));
        s.set("p", entry("k", STATUS_DONE, 0, 400, "p-1"));
        assert_eq!(only(&s, "p").turn_elapsed_ms(9_000), Some(300));
        assert_eq!(
            entry("k", STATUS_DONE, 0, 400, "p-1").turn_elapsed_ms(900),
            None
        );
    }

    #[test]
    fn a_stored_report_comes_back_dated_into_its_turn() {
        let s = StatusStore::new();
        s.set("p", entry("k", STATUS_RUNNING, 0, 100, "p-1"));
        let held = s
            .store("p", entry("k", STATUS_DONE, 0, 400, "p-1"))
            .unwrap();
        assert_eq!((held.turn_start, held.ended_at), (100, 400));
        assert!(s
            .store("p", entry("k", STATUS_DONE, 0, 450, "p-1"))
            .is_none());
    }

    #[test]
    fn a_problem_belongs_to_the_turn_it_interrupts() {
        let s = StatusStore::new();
        s.set("p", entry("k", STATUS_RUNNING, 0, 100, "p-1"));
        s.set("p", entry("k", STATUS_ERROR, 0, 200, "p-1"));
        assert_eq!(only(&s, "p").turn_start, 100);
    }

    #[test]
    fn work_after_a_failure_is_a_new_turn() {
        let s = StatusStore::new();
        s.set("p", entry("k", STATUS_RUNNING, 0, 100, "p-1"));
        s.set("p", entry("k", STATUS_ERROR, 0, 200, "p-1"));
        assert_eq!(only(&s, "p").ended_at, 200, "the failure ends the turn");
        s.set("p", entry("k", STATUS_RUNNING, 0, 500, "p-1"));
        let e = only(&s, "p");
        assert_eq!((e.turn_start, e.ended_at), (500, 0));
    }

    #[test]
    fn a_prompt_sent_mid_turn_queues_behind_it() {
        let s = StatusStore::new();
        assert!(!s.queue_prompt("p", "k"), "nothing to queue behind");
        s.set("p", entry("k", STATUS_RUNNING, 0, 100, "p-1"));
        assert!(s.queue_prompt("p", "k"));
        s.set("p", entry("k", STATUS_WAITING, 0, 200, "p-1"));
        s.set("p", entry("k", STATUS_RUNNING, 0, 300, "p-1"));
        assert!(
            s.take_queued_prompt("p", "k"),
            "the queue survives the turn's pauses"
        );
        assert!(!s.take_queued_prompt("p", "k"));
        s.set("p", entry("k", STATUS_DONE, 0, 400, "p-1"));
        assert!(!s.queue_prompt("p", "k"), "a finished turn queues nothing");
    }

    // cc-scrollblur: a fullscreen Claude scrolled away from its spinner drew
    // nothing while its hooks kept reporting; the sweep only saw the silence.
    #[test]
    fn a_repeated_report_still_says_the_agent_is_there() {
        let s = StatusStore::new();
        let tool = StatusEntry {
            tool: true,
            ..entry("k", STATUS_RUNNING, 0, 100, "p-1")
        };
        assert!(s.set("p", tool));
        assert!(!s.set("p", entry("k", STATUS_RUNNING, 0, 900, "p-1")));
        let e = only(&s, "p");
        assert_eq!((e.timestamp, e.reported_at, e.tool), (100, 900, false));
    }

    // subagent-s4d: a task notification arriving while a sub-agent's dialog was
    // open queued behind the Waiting, and the turn's Done was never told.
    #[test]
    fn a_prompt_sent_to_a_waiting_agent_is_no_queue() {
        let s = StatusStore::new();
        s.set("p", entry("k", STATUS_WAITING, 0, 100, "p-1"));
        assert!(!s.queue_prompt("p", "k"));
    }

    #[test]
    fn a_compact_takes_back_only_the_running_it_started() {
        let s = StatusStore::new();
        let compacting = || StatusEntry {
            compact: true,
            ..entry("k", STATUS_RUNNING, 0, 200, "p-1")
        };
        s.set("p", compacting());
        assert!(s.clear_compact("p", "k"));

        s.set("p", entry("k", STATUS_RUNNING, 0, 100, "p-1"));
        s.set("p", compacting());
        assert!(!s.clear_compact("p", "k"), "the session was working before");

        s.set("p", entry("k", STATUS_DONE, 0, 300, "p-1"));
        assert!(s.set("p", compacting()));
        assert!(s.clear_compact("p", "k"));
        let back = s.list("p");
        assert_eq!(back.len(), 1);
        assert_eq!(
            (back[0].value.as_str(), back[0].timestamp),
            (STATUS_DONE, 300)
        );
        assert!(back[0].revived, "its finish was announced already");
    }

    #[test]
    fn a_compact_of_a_seen_finish_leaves_it_seen() {
        let s = StatusStore::new();
        s.set("p", entry("k", STATUS_DONE, 0, 300, "p-1"));
        assert!(s.mark_seen("p", &["k".to_string()], 400));
        s.set(
            "p",
            StatusEntry {
                compact: true,
                ..entry("k", STATUS_RUNNING, 0, 500, "p-1")
            },
        );
        assert!(s.clear_compact("p", "k"));
        assert!(s.list("p").is_empty());
        let seen = s.seen_list("p");
        assert_eq!(seen.len(), 1);
        assert_eq!(
            (seen[0].value.as_str(), seen[0].seen_at),
            (STATUS_DONE, 400)
        );

        s.set("p", entry("k", STATUS_RUNNING, 0, 600, "p-1"));
        assert!(s.seen_list("p").is_empty(), "a new turn moves on");
    }

    #[test]
    fn reports_are_counted_per_key() {
        let s = StatusStore::new();
        assert_eq!(s.rev("p", "k"), 0);
        assert_eq!(s.note_report("p", "k"), 1);
        assert_eq!(s.note_report("p", "k"), 2);
        assert_eq!(s.rev("p", "j"), 0);
        s.set("p", entry("k", STATUS_WAITING, 0, 100, "p-1"));
        assert!(s.amend("p", "k", |e| e.askers = vec!["a7".into()]));
        assert!(s.get("p", "k").unwrap().sub_agent_asking());
        assert_eq!(s.rev("p", "k"), 2, "only the agent's reports count");
    }

    #[test]
    fn a_newer_session_on_a_tab_retires_the_older_ones() {
        let s = StatusStore::new();
        s.set("p", entry("claude_code_old", STATUS_RUNNING, 0, 1, "p-1"));
        s.set("p", entry("claude_code_cleared", STATUS_DONE, 0, 1, "p-1"));
        s.set(
            "p",
            entry("claude_code_elsewhere", STATUS_RUNNING, 0, 1, "p-2"),
        );
        s.set("p", entry("codex_p-1", STATUS_RUNNING, 0, 1, "p-1"));
        assert!(s.retire_other_sessions("p", "claude_code_new", "p-1"));
        let mut keys: Vec<String> = s.list("p").into_iter().map(|e| e.key).collect();
        keys.sort();
        assert_eq!(keys, ["claude_code_elsewhere", "codex_p-1"]);
        assert!(
            !s.retire_other_sessions("p", "claude_code_new", "p-1"),
            "nothing left to retire"
        );
    }

    #[test]
    fn a_cleared_agent_starts_over() {
        let s = StatusStore::new();
        s.set("p", entry("k", STATUS_RUNNING, 0, 100, "p-1"));
        assert!(s.clear("p", "k"));
        s.set("p", entry("k", STATUS_RUNNING, 0, 300, "p-1"));
        assert_eq!(only(&s, "p").turn_start, 300);
    }

    #[test]
    fn list_sorts_priority_then_ts_then_key() {
        let s = StatusStore::new();
        s.set("p", entry("a", "Running", 1, 100, "p-1"));
        s.set("p", entry("b", "Running", 5, 50, "p-2"));
        s.set("p", entry("c", "Running", 5, 50, "p-3"));
        let got: Vec<String> = s.list("p").into_iter().map(|e| e.key).collect();
        assert_eq!(got, ["b", "c", "a"]); // priority desc; tie -> ts desc; tie -> key asc
        assert!(s.list("missing").is_empty()); // -> serializes to []
    }

    #[test]
    fn clear_by_pane_value_only_matching() {
        let s = StatusStore::new();
        s.set("p", entry("done1", "Done", 0, 1, "p-1"));
        s.set("p", entry("wait1", "Waiting", 0, 1, "p-1"));
        s.set("p", entry("done2", "Done", 0, 1, "p-2"));
        assert!(s.clear_by_pane_value("p", "p-1", "Done"));
        let keys: Vec<String> = s.list("p").into_iter().map(|e| e.key).collect();
        assert_eq!(keys, ["done2", "wait1"]); // p-1 Done gone; Waiting survives (persist rule); p-2 Done untouched
        assert!(
            !s.clear_by_pane_value("p", "p-1", "Done"),
            "second clear is a no-op"
        );
    }

    #[test]
    fn clear_pane_removes_all_values_for_pane() {
        let s = StatusStore::new();
        s.set("p", entry("run1", "Running", 0, 1, "p-1"));
        s.set("p", entry("wait1", "Waiting", 0, 1, "p-1"));
        s.set("p", entry("run2", "Running", 0, 1, "p-2"));
        assert!(s.clear_pane("p", "p-1"));
        let keys: Vec<String> = s.list("p").into_iter().map(|e| e.key).collect();
        assert_eq!(keys, ["run2"]); // every p-1 entry gone regardless of value; p-2 untouched
        assert!(!s.clear_pane("p", "p-1"), "second clear is a no-op");
    }

    #[test]
    fn a_reconnected_pane_keeps_the_work_that_finished() {
        let s = StatusStore::new();
        s.set("p", entry("done1", STATUS_DONE, 0, 100, "p-1"));
        s.set("p", entry("err1", STATUS_ERROR, 0, 100, "p-1"));
        s.set("p", entry("done2", STATUS_DONE, 0, 100, "p-2"));

        assert!(s.move_pane("p", "p-1", "p-9"));

        let got: Vec<(String, String)> = s
            .list("p")
            .into_iter()
            .map(|e| (e.key, e.pane_id))
            .collect();
        assert_eq!(
            got,
            [
                ("done1".to_string(), "p-9".to_string()),
                ("done2".to_string(), "p-2".to_string()),
                ("err1".to_string(), "p-9".to_string()),
            ]
        );
    }

    // An agent in the host's tmux outlives the connection: it is still working
    // or asking on the reconnected tab, and its reports still name the old pane.
    #[test]
    fn a_reconnected_pane_keeps_what_its_agents_are_doing() {
        let s = StatusStore::new();
        s.set("p", entry("run1", STATUS_RUNNING, 0, 100, "p-1"));
        s.set("p", entry("wait1", STATUS_WAITING, 0, 100, "p-1"));
        assert!(s.move_pane("p", "p-1", "p-9"));
        assert!(s.list("p").iter().all(|e| e.pane_id == "p-9"));
        assert_eq!(s.current_pane("p-1"), "p-9");
        s.move_pane("p", "p-9", "p-12");
        assert_eq!(s.current_pane("p-1"), "p-12", "a second reconnect");
        assert_eq!(s.current_pane("p-3"), "p-3");
    }

    // An empty pane id belongs to every status set outside a terminal, so it must
    // never be read as "this pane".
    #[test]
    fn moving_nothing_in_particular_moves_nothing() {
        let s = StatusStore::new();
        s.set("p", entry("job", STATUS_DONE, 0, 100, ""));
        assert!(!s.move_pane("p", "", "p-9"));
        assert!(!s.move_pane("p", "p-1", "p-1"));
        assert_eq!(only(&s, "p").pane_id, "");
    }

    // The phone withdraws a notification when its key disappears, so a move must
    // not look like one — key, value and timestamp are what it compares.
    #[test]
    fn moving_a_pane_leaves_the_notification_alone() {
        let s = StatusStore::new();
        s.set("p", entry("done1", STATUS_DONE, 0, 100, "p-1"));
        let before = only(&s, "p");
        s.move_pane("p", "p-1", "p-9");
        let after = only(&s, "p");
        assert_eq!(
            (after.key, after.value, after.timestamp),
            (before.key, before.value, before.timestamp)
        );
        assert_eq!(
            (after.turn_start, after.ended_at),
            (before.turn_start, before.ended_at)
        );
    }

    #[test]
    fn moving_a_pane_with_nothing_on_it_changes_nothing() {
        let s = StatusStore::new();
        s.set("p", entry("done2", STATUS_DONE, 0, 100, "p-2"));
        assert!(!s.move_pane("p", "p-1", "p-9"));
        assert!(!s.move_pane("missing", "p-1", "p-9"));
    }
}
