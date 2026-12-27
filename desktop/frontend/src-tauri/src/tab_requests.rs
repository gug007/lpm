//! A question only the window that owns the tabs can answer, such as which tab a
//! task opened, asked from a thread that waits for the reply.
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{sync_channel, Receiver, SyncSender};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tauri::{Emitter, Manager};

/// Long enough for a project not shown since lpm started to bring its saved tabs
/// back first.
const WAIT: Duration = Duration::from_secs(20);
const CHECK_WAIT: Duration = Duration::from_secs(5);

static NEXT: AtomicU64 = AtomicU64::new(1);

fn waiting() -> &'static Mutex<HashMap<u64, SyncSender<Value>>> {
    static WAITING: OnceLock<Mutex<HashMap<u64, SyncSender<Value>>>> = OnceLock::new();
    WAITING.get_or_init(Default::default)
}

fn open() -> (u64, Receiver<Value>) {
    let request = NEXT.fetch_add(1, Ordering::SeqCst);
    let (tx, rx) = sync_channel(1);
    waiting().lock().unwrap().insert(request, tx);
    (request, rx)
}

/// Emits `event` with `payload` and the `request` its answer names, then waits
/// for that answer. None when the window gives none in time.
pub fn ask(app: &AppHandle, event: &str, payload: Value) -> Option<Value> {
    ask_within(app, event, payload, WAIT)
}

/// `ask`, giving up after `wait`.
pub fn ask_within(
    app: &AppHandle,
    event: &str,
    mut payload: Value,
    wait: Duration,
) -> Option<Value> {
    let (request, answer) = open();
    payload["request"] = json!(request);
    let given = app
        .emit(event, payload)
        .is_ok()
        .then(|| answer.recv_timeout(wait).ok())
        .flatten();
    waiting().lock().unwrap().remove(&request);
    given
}

/// What the window knows of `task` before it runs in `project` (src/taskCheck.ts):
/// a `warning` when its prompt goes nowhere, and an `error` when its agent can't
/// start on the model or effort it names.
pub fn check_task(app: &AppHandle, project: &str, task: &Value) -> Option<Value> {
    let asked = json!({ "project": project, "task": task });
    ask_within(app, "task-check-request", asked, CHECK_WAIT)
}

/// The error for a request no window here could answer, so the command stops
/// at once instead of waiting out `ask`: a headless host never opens one, and
/// the app may run with its main window closed.
pub fn no_window(app: &AppHandle, to: &str) -> Option<String> {
    windowless(crate::sys::headless(), main_open(app), to)
}

/// Whether a window here can answer.
pub fn window_open(app: &AppHandle) -> bool {
    !crate::sys::headless() && main_open(app)
}

fn main_open(app: &AppHandle) -> bool {
    app.get_window("main").is_some()
}

fn windowless(headless: bool, main_open: bool, to: &str) -> Option<String> {
    let machine = crate::sys::MACHINE;
    (headless || !main_open).then(|| format!("ERROR: open the lpm app on your {machine} to {to}"))
}

/// Where the tab a command names is, and whether `id` — `wanted` as a live
/// terminal's id would be now — is one. A live tab's id says which project it is
/// in, so it needs no project unless one was asked for; anything else is looked
/// for in `project`.
pub fn tab_target(
    wanted: &str,
    id: String,
    project: &str,
    named: bool,
    home: impl Fn(&str) -> Option<String>,
) -> Option<(String, String, bool)> {
    match home(&id) {
        Some(found) if !named || found == project => Some((found, id, true)),
        _ if project.is_empty() || wanted.is_empty() => None,
        _ => Some((project.to_string(), wanted.to_string(), false)),
    }
}

#[tauri::command]
pub fn answer_tab_request(request: u64, answer: Value) {
    if let Some(tx) = waiting().lock().unwrap().remove(&request) {
        let _ = tx.try_send(answer);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_answer_reaches_the_one_who_asked_once() {
        let (first, a) = open();
        let (second, b) = open();
        assert_ne!(first, second);
        answer_tab_request(second, json!({ "tab": "t2" }));
        answer_tab_request(second, json!({ "tab": "late" }));
        answer_tab_request(first, json!({ "tab": "t1" }));
        assert_eq!(a.recv().unwrap()["tab"], "t1");
        assert_eq!(b.recv().unwrap()["tab"], "t2");
        assert!(b.recv().is_err());
    }

    #[test]
    fn an_answer_nobody_waits_for_is_dropped() {
        answer_tab_request(u64::MAX, json!(null));
    }

    #[test]
    fn a_host_with_no_window_says_so_instead_of_waiting() {
        let machine = crate::sys::MACHINE;
        let want = Some(format!(
            "ERROR: open the lpm app on your {machine} to send to a tab"
        ));
        assert_eq!(windowless(true, true, "send to a tab"), want);
        assert_eq!(windowless(false, false, "send to a tab"), want);
        assert_eq!(windowless(false, true, "send to a tab"), None);
    }

    #[test]
    fn says_whether_the_tab_is_a_live_terminal() {
        let home = |id: &str| (id == "api-2").then(|| "api".to_string());
        let found = |project: &str, tab: &str, live| Some((project.into(), tab.into(), live));
        assert_eq!(
            tab_target("api-1", "api-2".into(), "web", false, home),
            found("api", "api-2", true)
        );
        assert_eq!(
            tab_target("api-1", "api-2".into(), "web", true, home),
            found("web", "api-1", false)
        );
        assert_eq!(
            tab_target("Docs", "Docs".into(), "web", false, home),
            found("web", "Docs", false)
        );
        assert_eq!(tab_target("Docs", "Docs".into(), "", false, home), None);
    }
}
