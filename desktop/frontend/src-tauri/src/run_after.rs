// Actions waiting to run once something else happens: "Run after › CI passes"
// in an action's menu. The list lives here so every window shows the same waits
// and a phone can read and arm them; the main window watches for the event and
// runs the action as a click would (src/runAfter/runner.ts). Like a pull
// request armed to merge, a wait lasts as long as lpm runs.
use crate::rt::AppHandle;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::Emitter;

pub const CHANGED_EVENT: &str = "run-after-changed";

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Wait {
    pub project: String,
    pub action: String,
    #[serde(default)]
    pub action_label: String,
    /// "ciPassed", "agentFinished" or "actionFinished".
    pub on: String,
    /// The branch, the agent's terminal, or the background run it waits on.
    pub target: String,
    /// "CI passes on main".
    pub label: String,
    /// "after CI": what the button wears while it waits.
    pub chip: String,
    /// How it stands right now: "2 of 6 checks done".
    #[serde(default)]
    pub now: String,
    #[serde(default)]
    pub input_values: HashMap<String, String>,
    /// Millis.
    #[serde(default)]
    pub armed_at: u64,
    /// What the watcher has seen so far, kept across a window reload.
    #[serde(default)]
    pub state: Value,
}

pub const KINDS: [&str; 3] = ["ciPassed", "agentFinished", "actionFinished"];

fn waits() -> &'static Mutex<Vec<Wait>> {
    static WAITS: OnceLock<Mutex<Vec<Wait>>> = OnceLock::new();
    WAITS.get_or_init(Default::default)
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn same(w: &Wait, project: &str, action: &str) -> bool {
    w.project == project && w.action == action
}

/// One wait per action: a new one for the same action takes its place.
fn put(list: &mut Vec<Wait>, mut wait: Wait, now: u64) -> Result<(), String> {
    if wait.project.is_empty() || wait.action.is_empty() || wait.target.is_empty() {
        return Err("Nothing to wait for.".into());
    }
    if !KINDS.contains(&wait.on.as_str()) {
        return Err(format!("{:?} isn't something lpm can wait for.", wait.on));
    }
    if wait.armed_at == 0 {
        wait.armed_at = now;
    }
    match list
        .iter_mut()
        .find(|w| same(w, &wait.project, &wait.action))
    {
        Some(slot) => *slot = wait,
        None => list.push(wait),
    }
    Ok(())
}

/// Whether anything changed.
fn note(list: &mut [Wait], project: &str, action: &str, now: String, state: Value) -> bool {
    let Some(w) = list.iter_mut().find(|w| same(w, project, action)) else {
        return false;
    };
    if w.now == now && w.state == state {
        return false;
    }
    w.now = now;
    w.state = state;
    true
}

fn remove(list: &mut Vec<Wait>, project: &str, action: &str) -> Option<Wait> {
    let at = list.iter().position(|w| same(w, project, action))?;
    Some(list.remove(at))
}

fn changed(app: &AppHandle, list: &[Wait]) {
    let _ = app.emit(CHANGED_EVENT, list);
    crate::remote_run_after::changed(app, list);
}

pub fn list() -> Vec<Wait> {
    waits().lock().unwrap().clone()
}

pub fn arm(app: &AppHandle, wait: Wait) -> Result<(), String> {
    let mut list = waits().lock().unwrap();
    put(&mut list, wait, now_ms())?;
    changed(app, &list);
    Ok(())
}

pub fn end(app: &AppHandle, project: &str, action: &str) -> Option<Wait> {
    let mut list = waits().lock().unwrap();
    let taken = remove(&mut list, project, action);
    if taken.is_some() {
        changed(app, &list);
    }
    taken
}

#[tauri::command(async)]
pub fn run_after_list() -> Vec<Wait> {
    list()
}

#[tauri::command(async)]
pub fn run_after_arm(app: AppHandle, wait: Wait) -> Result<(), String> {
    arm(&app, wait)
}

/// The watcher's reading of a wait it still holds; nothing once it's gone.
#[tauri::command(async)]
pub fn run_after_update(
    app: AppHandle,
    project: String,
    action: String,
    now: String,
    state: Value,
) {
    let mut list = waits().lock().unwrap();
    if note(&mut list, &project, &action, now, state) {
        changed(&app, &list);
    }
}

/// Ends a wait and hands it back: whoever gets it runs the action or says why
/// not, so it happens once however many ask.
#[tauri::command(async)]
pub fn run_after_take(app: AppHandle, project: String, action: String) -> Option<Wait> {
    end(&app, &project, &action)
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ActionRun {
    pub run_id: String,
    pub action: String,
    pub running: bool,
    pub success: bool,
    pub error: String,
}

/// A project's background action runs, running or just ended: what an action
/// can wait for, and how a wait on one stands. Asked of the computer the
/// project is on, which is where its runs are.
#[tauri::command(async)]
pub fn background_action_runs(project_name: String) -> Vec<ActionRun> {
    crate::actions::list_background_runs(&project_name)
        .into_iter()
        .map(|run| ActionRun {
            run_id: run.run_id,
            action: run.label,
            running: run.running,
            success: run.success,
            error: run.error,
        })
        .collect()
}

#[cfg(test)]
#[path = "run_after_tests.rs"]
mod tests;
