// Keep fixing until green, for the checks menu on the desktop and the CI sheet
// on the phones. The tab a Fix with … opens is followed: once its agent pushes,
// the new run is watched, and a failure goes back to the same agent with the
// checks that broke, until the checks pass, three rounds are used, or the agent
// needs the person. A card shipped from the Board arms it before anything has
// failed (armed.rs). One loop per project, in memory for as long as lpm runs; it
// ends with a single alert, or leaves it to the merge armed for the same
// checkout (pr_merge_watch.rs).
use crate::ci_checks::{commit_checks, short_sha, upstream_head};
use crate::ci_fix_loop_rules::{
    describe, fix_verdict, hand_over, read_agent, read_checks, round_prompt, Agent, Checks,
    Handover,
};
pub use crate::ci_fix_loop_rules::{first_prompt, FixLoop, Phase, MAX_ROUNDS};
use crate::pull_request::branch_pull_request_with_merge;
use crate::rt::AppHandle;
use crate::status::{is_live, now_millis, StatusStore};
use serde_json::Value;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::Manager;

pub mod armed;
mod ending;
mod runs;

use ending::{announce, end};
pub use runs::current;
use runs::{loops, running, sleep_while_current, Run, RUNS_CHANGED};
pub(crate) use runs::{passed_on, phase_at, quiets};

pub const EVENT: &str = "ci-fix-loop";

const POLL_EVERY: Duration = Duration::from_secs(15);
/// The fix tab has this long to show up after the loop is armed.
const OPEN_WITHIN: Duration = Duration::from_secs(2 * 60);
const NO_CHECKS: Duration = Duration::from_secs(10 * 60);
/// The same for a push nothing has failed on: there is only nothing to fix.
const NO_CHECKS_TO_FIX: Duration = Duration::from_secs(3 * 60);
/// GitHub takes a moment to queue a push's workflows; read sooner, the quick
/// checks can look like all of them.
const SETTLE: Duration = Duration::from_secs(60);
const RUN_WITHIN: Duration = Duration::from_secs(3 * 60 * 60);
const MAX_MISSES: u32 = 15;

/// Arms the loop for `project`, replacing any running there; the fix tab is
/// the next one the project opens.
pub fn start(app: &AppHandle, project: &str, agent: &str) -> Result<FixLoop, String> {
    begin(app, project, agent, None)
}

fn begin(
    app: &AppHandle,
    project: &str,
    agent: &str,
    launch: Option<Value>,
) -> Result<FixLoop, String> {
    let (path, remote) = crate::config::project_root(project)?;
    if remote {
        return Err("Keep fixing until green works for projects on this computer only.".into());
    }
    let (sha, branch) = upstream_head(&path).ok_or("This branch isn't pushed to GitHub.")?;
    let agent = if agent.trim().is_empty() {
        "The agent"
    } else {
        agent.trim()
    };
    static NEXT_ID: AtomicU64 = AtomicU64::new(1);
    let id = NEXT_ID.fetch_add(1, Ordering::Relaxed);
    let mut view = FixLoop {
        project: project.to_string(),
        agent: agent.to_string(),
        branch,
        round: if launch.is_some() { 0 } else { 1 },
        max_rounds: MAX_ROUNDS,
        state: if launch.is_some() {
            Phase::Watching
        } else {
            Phase::Starting
        },
        sha: short_sha(&sha).to_string(),
        detail: String::new(),
        reason: None,
        progress: 0.0,
        merges: None,
    };
    describe(&mut view);
    let run = Run {
        id,
        view: view.clone(),
        path,
        launch,
        terminal: None,
        known: terminal_ids(app, project),
        failed: sha.clone(),
        watched: sha,
        phase_since: Instant::now(),
        phase_started: now_millis(),
        misses: 0,
    };
    {
        let mut loops = loops().lock().unwrap();
        loops.ended.remove(project);
        loops.runs.insert(project.to_string(), run);
        RUNS_CHANGED.notify_all();
    }
    announce(app, &view);
    let (app, project) = (app.clone(), project.to_string());
    std::thread::spawn(move || follow(app, project, id));
    Ok(view)
}

pub fn cancel(app: &AppHandle, project: &str) -> Option<FixLoop> {
    let run = loops().lock().unwrap().runs.remove(project)?;
    RUNS_CHANGED.notify_all();
    Some(end(app, run, Phase::Cancelled, None, None))
}

/// Drops the loop at `path` without a word: its pull request merged or closed.
pub(crate) fn cancel_at(app: &AppHandle, path: &str) {
    if let Some(project) = runs::project_at(path) {
        cancel(app, &project);
    }
}

fn terminal_ids(app: &AppHandle, project: &str) -> Vec<String> {
    let state = app.state::<crate::pty::PtyState>();
    crate::pty::remote_terminals(&state, project)
        .into_iter()
        .map(|t| t.id)
        .collect()
}

fn follow(app: AppHandle, project: String, id: u64) {
    loop {
        sleep_while_current(&project, id, POLL_EVERY);
        let Some(run) = running(&project, id) else {
            return;
        };
        let step = match run.view.state {
            Phase::Starting => bind(&app, &run),
            Phase::Fixing => fixing(&app, &run),
            Phase::Watching => watching(&app, &run),
            Phase::Passed | Phase::Stopped | Phase::Cancelled => return,
        };
        let mut loops = loops().lock().unwrap();
        if loops.runs.get(&project).is_none_or(|r| r.id != id) {
            return;
        }
        match step {
            Step::Stay(misses) => {
                if let Some(r) = loops.runs.get_mut(&project) {
                    r.misses = misses;
                }
            }
            Step::Next(mut next) => {
                describe(&mut next.view);
                let view = next.view.clone();
                loops.runs.insert(project.clone(), *next);
                drop(loops);
                announce(&app, &view);
            }
            Step::End(state, reason) => {
                let Some(run) = loops.runs.remove(&project) else {
                    return;
                };
                // Taken before anyone can see the loop gone, so a merge waiting
                // on it doesn't also stop by itself and say so.
                let unmerged = (state == Phase::Stopped)
                    .then(|| crate::pr_merge_watch::take(&run.path))
                    .flatten();
                drop(loops);
                end(&app, run, state, reason, unmerged);
                return;
            }
        }
    }
}

enum Step {
    Stay(u32),
    Next(Box<Run>),
    End(Phase, Option<String>),
}

fn stop(reason: String) -> Step {
    Step::End(Phase::Stopped, Some(reason))
}

fn phase(run: &Run, state: Phase) -> Run {
    let mut next = run.clone();
    next.view.state = state;
    next.phase_since = Instant::now();
    next.phase_started = now_millis();
    next.misses = 0;
    next
}

/// Waits for the tab Fix with … opens: a new terminal in the project, else
/// one whose agent picked up work after the loop was armed (a reused tab).
fn bind(app: &AppHandle, run: &Run) -> Step {
    let ids = terminal_ids(app, &run.view.project);
    let entries = app.state::<Arc<StatusStore>>().list(&run.view.project);
    let found = ids
        .iter()
        .find(|id| !run.known.contains(id))
        .cloned()
        .or_else(|| {
            entries
                .iter()
                .find(|e| {
                    e.timestamp >= run.phase_started
                        && is_live(&e.value)
                        && ids.contains(&e.pane_id)
                })
                .map(|e| e.pane_id.clone())
        });
    match found {
        Some(terminal) => {
            let mut next = phase(run, Phase::Fixing);
            next.terminal = Some(terminal);
            Step::Next(Box::new(next))
        }
        None if run.phase_since.elapsed() >= OPEN_WITHIN => {
            stop(format!("The {} tab didn't open.", run.view.agent))
        }
        None => Step::Stay(0),
    }
}

/// The agent in the fix tab, and whether that tab's shell is back at its prompt.
fn agent_now(app: &AppHandle, run: &Run) -> (Agent, Option<bool>) {
    let Some(terminal) = run.terminal.as_deref() else {
        return (Agent::Quiet, None);
    };
    let Some(session) = crate::pty::session(&app.state::<crate::pty::PtyState>(), terminal) else {
        return (Agent::Gone, None);
    };
    let entries = app.state::<Arc<StatusStore>>().list(&run.view.project);
    let at_prompt = session.shell_at_prompt_now();
    let agent = read_agent(&entries, terminal, run.phase_started, at_prompt);
    (agent, at_prompt)
}

/// Whether the checkout is still on the branch the loop follows.
fn on_its_branch(run: &Run) -> bool {
    upstream_head(&run.path).is_some_and(|(_, branch)| branch == run.view.branch)
}

/// A push since `sha`: its checks are the ones to watch now.
fn new_push(run: &Run, sha: &str) -> Option<Step> {
    let (pushed, _) = upstream_head(&run.path)
        .filter(|(pushed, branch)| pushed != sha && *branch == run.view.branch)?;
    let mut next = phase(run, Phase::Watching);
    next.view.sha = short_sha(&pushed).to_string();
    next.watched = pushed;
    Some(Step::Next(Box::new(next)))
}

/// The agent is fixing: wait for its push, unless it can't get there.
fn fixing(app: &AppHandle, run: &Run) -> Step {
    if let Some(step) = new_push(run, &run.failed) {
        return step;
    }
    let verdict = fix_verdict(
        agent_now(app, run).0,
        &run.view.agent,
        run.phase_since.elapsed(),
        now_millis(),
    );
    let Some(reason) = verdict else {
        return Step::Stay(0);
    };
    // An agent can also run the failed jobs again, with nothing to push.
    match commit_checks(&run.path, &run.failed, &run.view.branch) {
        Ok(Some(info)) => match read_checks(&info.checks) {
            Checks::Passed => Step::End(Phase::Passed, None),
            Checks::Running if run.phase_since.elapsed() < RUN_WITHIN => Step::Stay(0),
            _ => stop(reason),
        },
        _ => stop(reason),
    }
}

/// The new push's checks: wait for them, then pass, stop, or hand the next
/// failure to the agent.
fn watching(app: &AppHandle, run: &Run) -> Step {
    if let Some(step) = new_push(run, &run.watched) {
        return step;
    }
    let age = run.phase_since.elapsed();
    let info = match commit_checks(&run.path, &run.watched, &run.view.branch) {
        Ok(info) => info,
        Err(_) if run.misses + 1 >= MAX_MISSES => {
            return stop("lpm couldn't read the checks from GitHub.".into())
        }
        Err(_) => return Step::Stay(run.misses + 1),
    };
    let checks = info
        .as_ref()
        .map(|i| i.checks.as_slice())
        .unwrap_or_default();
    let armed = run.view.round == 0;
    match read_checks(checks) {
        Checks::Passed if age < SETTLE => Step::Stay(0),
        Checks::Stale(_) if armed => Step::End(Phase::Passed, None),
        Checks::Nothing if armed && age >= NO_CHECKS_TO_FIX => Step::End(Phase::Passed, None),
        Checks::Failed if armed => armed::open_tab(app, run, info.and_then(|i| i.fix_prompt)),
        Checks::Nothing if age >= NO_CHECKS => stop(format!("Nothing ran on {}.", run.view.sha)),
        Checks::Running if age >= RUN_WITHIN => {
            stop("The checks were still running after 3 hours.".into())
        }
        Checks::Nothing | Checks::Running => Step::Stay(0),
        Checks::Passed => Step::End(Phase::Passed, None),
        Checks::Stale(name) => stop(format!("{name} didn't run again on {}.", run.view.sha)),
        Checks::Failed if run.view.round >= MAX_ROUNDS => {
            stop(format!("CI still fails after {MAX_ROUNDS} rounds."))
        }
        Checks::Failed => next_round(app, run, info.and_then(|i| i.fix_prompt)),
    }
}

/// What the agent is told about the checks that fail now: the open pull
/// request's, else the commit's. Err once the pull request merged or closed.
fn failing_prompt(run: &Run, commit_prompt: Option<String>) -> Result<Option<String>, ()> {
    match branch_pull_request_with_merge(&run.path) {
        Some(pr) if pr.state == "OPEN" => Ok(pr.fix_prompt.or(commit_prompt)),
        Some(_) => Err(()),
        None => Ok(commit_prompt),
    }
}

fn next_round(app: &AppHandle, run: &Run, commit_prompt: Option<String>) -> Step {
    let agent = &run.view.agent;
    let (now, at_prompt) = agent_now(app, run);
    match hand_over(&now, at_prompt, agent) {
        Handover::Stop(reason) => return stop(reason),
        Handover::Wait => return Step::Stay(0),
        Handover::Send => {}
    }
    let Some(prompt) = failing_prompt(run, commit_prompt.clone()).unwrap_or(commit_prompt) else {
        return Step::Stay(0);
    };
    let round = run.view.round + 1;
    let terminal = run.terminal.as_deref().unwrap_or_default();
    if let Err(e) = crate::remote::answer::type_prompt(app, terminal, &round_prompt(&prompt, round))
    {
        return stop(format!("The next failure couldn't be sent: {e}"));
    }
    let mut next = phase(run, Phase::Fixing);
    next.view.round = round;
    next.failed = run.watched.clone();
    Step::Next(Box::new(next))
}

#[tauri::command(async)]
pub fn start_ci_fix_loop(
    app: AppHandle,
    project_name: String,
    agent: String,
    prompt: String,
) -> Result<String, String> {
    start(&app, &project_name, &agent)?;
    Ok(first_prompt(&prompt))
}

#[tauri::command]
pub fn cancel_ci_fix_loop(app: AppHandle, project_name: String) {
    cancel(&app, &project_name);
}

#[tauri::command]
pub fn ci_fix_loop_state(project_name: String) -> Option<FixLoop> {
    current(&project_name)
}
