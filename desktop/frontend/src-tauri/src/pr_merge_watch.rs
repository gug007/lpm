// Merging a branch's pull request once its checks pass, for the footer's PR
// card. GitHub's own auto-merge needs a repository setting and required checks
// that most repositories don't have, so lpm follows the checks itself and
// merges the moment the last one passes. One wait per checkout, for as long as
// lpm runs; it ends when it merges, something stops it, or it is cancelled. It
// follows its pull request by number, so the checkout may move to another
// branch meanwhile. With a fix loop running in the checkout (ci_fix_loop.rs) it
// waits for that: a failed check is the loop's to fix, and when the loop gives
// up, the merge goes with it.
use crate::ci_fix_loop::{cancel_at, passed_on, phase_at};
use crate::notifychannels::NotificationEvent;
use crate::pr_merge_rules::{decide, failing, Next, Seen};
use crate::pull_request::{pull_request_with_merge, MergeReadiness, PullRequestInfo};
use crate::pull_request_merge::{merge, method_flag};
use crate::rt::AppHandle;
use crate::statusnotify::{notify, should_notify};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::Emitter;

pub const EVENT: &str = "pr-merge-watch";

const POLL_EVERY: Duration = Duration::from_secs(20);
/// While a fix loop runs only its own end, or the pull request's, is news.
const POLL_WHILE_FIXING: Duration = Duration::from_secs(60);
/// `gh` failing this many times in a row (offline, signed out) ends the wait.
const MAX_MISSES: u32 = 15;
/// The push watcher reads a failure within this long of the merge that said it.
const TOLD_FOR: Duration = Duration::from_secs(10 * 60);

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MergeWatch {
    pub path: String,
    pub number: u64,
    pub title: String,
    pub method: String,
    pub delete_branch: bool,
    /// Merge past the base branch's rules if they still hold it back once the
    /// checks pass. Only set when GitHub said this person may.
    pub bypass: bool,
    /// A commit no check runs on isn't merged: whoever armed it was promised
    /// that the checks would pass first.
    pub needs_checks: bool,
    /// "waiting", then "merged", "stopped" or "cancelled".
    pub state: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    pub deleted_branch: bool,
    /// The branch it merges into, once the pull request has been read.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub base: String,
    /// Stopped by a failed check: what a Fix with … agent is told.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fix_prompt: Option<String>,
}

struct Armed {
    id: u64,
    watch: MergeWatch,
    /// The pull request's newest commit, once it has been read.
    head: String,
}

fn armed() -> &'static Mutex<HashMap<String, Armed>> {
    static ARMED: OnceLock<Mutex<HashMap<String, Armed>>> = OnceLock::new();
    ARMED.get_or_init(Default::default)
}

fn is_current(path: &str, id: u64) -> bool {
    armed()
        .lock()
        .unwrap()
        .get(path)
        .is_some_and(|a| a.id == id)
}

#[tauri::command]
pub fn merge_pull_request_when_ready(
    app: AppHandle,
    cwd: String,
    number: u64,
    title: String,
    method: String,
    delete_branch: bool,
    bypass: bool,
    needs_checks: Option<bool>,
) -> Result<(), String> {
    if number == 0 {
        return Err("No pull request to merge".into());
    }
    method_flag(&method)?;
    static NEXT_ID: AtomicU64 = AtomicU64::new(1);
    let id = NEXT_ID.fetch_add(1, Ordering::Relaxed);
    let watch = MergeWatch {
        path: cwd.clone(),
        number,
        title,
        method,
        delete_branch,
        bypass,
        needs_checks: needs_checks.unwrap_or(false),
        state: "waiting",
        reason: None,
        deleted_branch: false,
        base: String::new(),
        fix_prompt: None,
    };
    let earlier = armed().lock().unwrap().insert(
        cwd.clone(),
        Armed {
            id,
            watch: watch.clone(),
            head: String::new(),
        },
    );
    let stopped = earlier.and_then(|e| replaced(e.watch, number));
    let news: Vec<MergeWatch> = stopped.into_iter().chain([watch]).collect();
    tell(&app, &news);
    std::thread::spawn(move || follow(app, cwd, id));
    Ok(())
}

/// The wait `number`'s took the place of, ended; None when it was for the same
/// pull request, which is then only armed anew.
fn replaced(earlier: MergeWatch, number: u64) -> Option<MergeWatch> {
    (earlier.number != number).then(|| MergeWatch {
        state: "stopped",
        reason: Some(format!(
            "lpm waits for one pull request at a time here, and now it's #{number}."
        )),
        ..earlier
    })
}

#[tauri::command]
pub fn cancel_pull_request_merge(app: AppHandle, cwd: String) {
    if let Some(watch) = take(&cwd) {
        tell_cancelled(&app, watch);
    }
}

/// Takes the wait armed for the checkout at `path` away, without a word yet.
pub(crate) fn take(path: &str) -> Option<MergeWatch> {
    armed().lock().unwrap().remove(path).map(|a| a.watch)
}

pub(crate) fn tell_cancelled(app: &AppHandle, watch: MergeWatch) {
    let cancelled = MergeWatch {
        state: "cancelled",
        ..watch
    };
    tell(app, &[cancelled]);
}

/// The commits whose failed check stopped a merge lately, which said so.
fn told() -> &'static Mutex<Vec<(String, Instant)>> {
    static TOLD: OnceLock<Mutex<Vec<(String, Instant)>>> = OnceLock::new();
    TOLD.get_or_init(Default::default)
}

/// Whether a merge says, or just said, that a check failed on `sha`, so the push
/// watcher needn't say it too.
pub(crate) fn tells_failure(sha: &str) -> bool {
    let waiting = armed().lock().unwrap().values().any(|a| a.head == sha);
    waiting
        || told()
            .lock()
            .unwrap()
            .iter()
            .any(|(head, at)| head == sha && at.elapsed() < TOLD_FOR)
}

/// Every window, and every phone showing a project at that checkout, in order.
fn tell(app: &AppHandle, news: &[MergeWatch]) {
    for watch in news {
        let _ = app.emit(EVENT, watch);
    }
    crate::remote_ci::watch_changed(app, news);
}

/// The wait armed for the checkout at `cwd`, if any.
#[tauri::command]
pub fn pull_request_merge_watch(cwd: String) -> Option<MergeWatch> {
    armed().lock().unwrap().get(&cwd).map(|a| a.watch.clone())
}

fn follow(app: AppHandle, path: String, id: u64) {
    let mut waiting_since = Instant::now();
    let mut misses = 0;
    let mut head = (String::new(), Instant::now());
    loop {
        let Some(watch) = current(&path, id) else {
            return;
        };
        let fixing = phase_at(&path);
        let pr = pull_request_with_merge(&path, watch.number);
        // A loop that ended while GitHub answered may have moved the branch on
        // since: its commit is for the next look.
        let fixing = fixing.or_else(|| phase_at(&path));
        if fixing.is_some() {
            waiting_since = Instant::now();
        }
        let next = match &pr {
            Some(pr) => {
                misses = 0;
                if pr.merge.head != head.0 {
                    head = (pr.merge.head.clone(), Instant::now());
                    note_head(&path, id, &pr.merge);
                }
                let seen = Seen {
                    waited: waiting_since.elapsed(),
                    head_for: head.1.elapsed(),
                    settled: passed_on(&path, &head.0),
                    fixing,
                };
                decide(pr, &watch, seen)
            }
            None => {
                misses += 1;
                if misses < MAX_MISSES {
                    Next::Wait
                } else {
                    Next::Stop("lpm couldn't read the pull request from GitHub.".into())
                }
            }
        };
        if !is_current(&path, id) {
            return;
        }
        match next {
            Next::Wait => sleep_while_current(&path, id, fixing.is_some()),
            Next::Merged => {
                cancel_at(&app, &path);
                return finish(&app, &path, id, Ok(false), None);
            }
            Next::Stop(reason) => {
                let closed = pr.as_ref().is_some_and(|pr| pr.state == "CLOSED");
                if closed {
                    cancel_at(&app, &path);
                }
                let fix = pr.filter(|pr| !closed && failing(pr));
                return finish(&app, &path, id, Err(reason), fix);
            }
            Next::Merge { head, bypass } => {
                let result = merge(
                    &path,
                    watch.number,
                    &watch.method,
                    &head,
                    watch.delete_branch,
                    bypass,
                );
                match result {
                    Err(_) if moved_on(&path, watch.number, &head) => continue,
                    result => return finish(&app, &path, id, result, None),
                }
            }
        }
    }
}

/// Whether a refused merge was of a commit that isn't the newest any more: the
/// new one's checks are to be waited for as well.
fn moved_on(path: &str, number: u64, head: &str) -> bool {
    pull_request_with_merge(path, number)
        .is_some_and(|pr| pr.state == "OPEN" && !pr.merge.head.is_empty() && pr.merge.head != head)
}

fn note_head(path: &str, id: u64, merge: &MergeReadiness) {
    if let Some(a) = armed().lock().unwrap().get_mut(path) {
        if a.id == id {
            a.head = merge.head.clone();
            a.watch.base = merge.base.clone();
        }
    }
}

fn current(path: &str, id: u64) -> Option<MergeWatch> {
    let armed = armed().lock().unwrap();
    armed
        .get(path)
        .filter(|a| a.id == id)
        .map(|a| a.watch.clone())
}

/// Sleeps until the next look, or until a fix loop in the checkout ends or starts.
fn sleep_while_current(path: &str, id: u64, fixing: bool) {
    let step = Duration::from_secs(1);
    let total = if fixing {
        POLL_WHILE_FIXING
    } else {
        POLL_EVERY
    };
    let mut slept = Duration::ZERO;
    while slept < total && is_current(path, id) && phase_at(path).is_some() == fixing {
        std::thread::sleep(step);
        slept += step;
    }
}

/// Ends the wait with how it went (Ok: merged, and whether the branch went
/// too), says so in the app, on connected Macs, and in a banner. `failed` is the
/// pull request whose failed check stopped it.
fn finish(
    app: &AppHandle,
    path: &str,
    id: u64,
    result: Result<bool, String>,
    failed: Option<PullRequestInfo>,
) {
    if let Some(pr) = &failed {
        let mut told = told().lock().unwrap();
        told.retain(|(_, at)| at.elapsed() < TOLD_FOR);
        told.push((pr.merge.head.clone(), Instant::now()));
    }
    let Some(armed) = ({
        let mut map = armed().lock().unwrap();
        match map.get(path) {
            Some(a) if a.id == id => map.remove(path),
            _ => None,
        }
    }) else {
        return;
    };
    let watch = match result {
        Ok(deleted_branch) => MergeWatch {
            state: "merged",
            deleted_branch,
            ..armed.watch
        },
        Err(reason) => MergeWatch {
            state: "stopped",
            reason: Some(reason),
            fix_prompt: failed.and_then(|pr| pr.fix_prompt),
            ..armed.watch
        },
    };
    tell(app, std::slice::from_ref(&watch));
    if should_notify(app, NotificationEvent::Ci, crate::projectnotify::About::App) {
        let (title, body) = banner_text(&watch);
        notify(app, &title, &body);
    }
}

pub(crate) fn banner_text(watch: &MergeWatch) -> (String, String) {
    if watch.state == "merged" {
        return (format!("Merged #{}", watch.number), watch.title.clone());
    }
    (
        format!("Stopped waiting to merge #{}", watch.number),
        watch.reason.clone().unwrap_or_default(),
    )
}

#[cfg(test)]
#[path = "pr_merge_watch_tests.rs"]
mod tests;
