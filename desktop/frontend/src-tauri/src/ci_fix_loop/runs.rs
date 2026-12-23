// The fix loops running now and the ones that ended lately, one per project, and
// what the push watcher and an armed merge ask about them.
use crate::ci_fix_loop_rules::{Ended, FixLoop, Phase, SHOWN_FOR};
use serde_json::Value;
use std::collections::HashMap;
use std::path::Path;
use std::sync::{Condvar, Mutex, OnceLock};
use std::time::{Duration, Instant};

#[derive(Clone)]
pub(super) struct Run {
    pub(super) id: u64,
    pub(super) view: FixLoop,
    pub(super) path: String,
    /// How to open the fix tab, when it's armed before anything failed.
    pub(super) launch: Option<Value>,
    pub(super) terminal: Option<String>,
    /// The project's terminals when it was armed: the fix tab is a new one.
    pub(super) known: Vec<String>,
    /// The pushed commit whose failure the agent is fixing.
    pub(super) failed: String,
    /// The commit pushed since, whose checks are followed.
    pub(super) watched: String,
    pub(super) phase_since: Instant,
    pub(super) phase_started: i64,
    pub(super) misses: u32,
}

#[derive(Default)]
pub(super) struct Loops {
    pub(super) runs: HashMap<String, Run>,
    pub(super) ended: HashMap<String, Ended>,
}

pub(super) fn loops() -> &'static Mutex<Loops> {
    static LOOPS: OnceLock<Mutex<Loops>> = OnceLock::new();
    LOOPS.get_or_init(Default::default)
}

/// Signalled whenever a run is replaced or removed, so a follower asleep on
/// one wakes at once instead of finishing its wait.
pub(super) static RUNS_CHANGED: Condvar = Condvar::new();

/// The loop running for `project`, else the one that ended there lately.
pub fn current(project: &str) -> Option<FixLoop> {
    let loops = loops().lock().unwrap();
    loops.runs.get(project).map(|r| r.view.clone()).or_else(|| {
        loops
            .ended
            .get(project)
            .filter(|e| e.at.elapsed() < SHOWN_FOR)
            .map(|e| e.view.clone())
    })
}

/// Where the loop running in the checkout at `path` is, if one is.
pub(crate) fn phase_at(path: &str) -> Option<Phase> {
    let loops = loops().lock().unwrap();
    loops
        .runs
        .values()
        .find(|run| same_checkout(&run.path, path))
        .map(|run| run.view.state)
}

/// Whether a loop at `path` ended with the checks of `sha` passing.
pub(crate) fn passed_on(path: &str, sha: &str) -> bool {
    loops()
        .lock()
        .unwrap()
        .ended
        .values()
        .any(|e| e.view.state == Phase::Passed && e.last == sha && same_checkout(&e.path, path))
}

/// The project whose loop follows the checkout at `path`.
pub(super) fn project_at(path: &str) -> Option<String> {
    let loops = loops().lock().unwrap();
    loops
        .runs
        .iter()
        .find(|(_, run)| same_checkout(&run.path, path))
        .map(|(project, _)| project.clone())
}

fn same_checkout(a: &str, b: &str) -> bool {
    a == b || crate::adopt::same_folder(Path::new(a), Path::new(b))
}

/// Whether the push watcher should leave the push of `sha` to `branch` of
/// `project`, which it saw at `seen`, to the loop.
pub(crate) fn quiets(project: &str, branch: &str, sha: &str, seen: Instant) -> bool {
    let loops = loops().lock().unwrap();
    match loops.runs.get(project) {
        Some(run) => run.view.branch == branch,
        None => loops
            .ended
            .get(project)
            .is_some_and(|e| e.covers(branch, sha, seen)),
    }
}

pub(super) fn running(project: &str, id: u64) -> Option<Run> {
    let loops = loops().lock().unwrap();
    loops.runs.get(project).filter(|r| r.id == id).cloned()
}

pub(super) fn sleep_while_current(project: &str, id: u64, total: Duration) {
    let deadline = Instant::now() + total;
    let mut loops = loops().lock().unwrap();
    while loops.runs.get(project).is_some_and(|r| r.id == id) {
        let left = deadline.saturating_duration_since(Instant::now());
        if left.is_zero() {
            return;
        }
        loops = RUNS_CHANGED.wait_timeout(loops, left).unwrap().0;
    }
}
