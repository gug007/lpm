// A saved action without a terminal of its own, started by an automation. It
// runs in the app's list of background actions; the automation follows it to its
// end there, so it shows as running, can be stopped and records how it went.
use super::*;
use crate::actions;

/// The background run of each job whose action is going, by job key.
fn followed() -> &'static Mutex<HashMap<String, String>> {
    static MAP: OnceLock<Mutex<HashMap<String, String>>> = OnceLock::new();
    MAP.get_or_init(|| Mutex::new(HashMap::new()))
}

fn run_of(key: &str) -> Option<String> {
    followed().lock().unwrap().get(key).cloned()
}

/// An action may go on for as long as it likes, so it takes none of the seats
/// the runs with a time limit share.
pub(super) fn follows(key: &str) -> bool {
    followed().lock().unwrap().contains_key(key)
}

/// What the job's action has printed so far, while it is going.
pub(super) fn said(key: &str) -> Option<String> {
    actions::background_run_output(&run_of(key)?).map(|run| run.text)
}

pub(super) fn stop(key: &str) {
    if let Some(id) = run_of(key) {
        let _ = actions::cancel_action_background(id);
    }
}

/// Seconds alone collide when two action jobs start in the same one, and a
/// colliding id would merge both runs in the list of background actions.
fn new_run_id(now: u64) -> String {
    static SEQ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
    let seq = SEQ.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    format!("job-{now}-{seq}")
}

pub(super) fn start(
    app: &AppHandle,
    key: &str,
    target: &str,
    copy: Option<String>,
    ran_in: Option<String>,
    action: &str,
) -> Dispatch {
    let started = now_secs();
    let id = new_run_id(started);
    followed()
        .lock()
        .unwrap()
        .insert(key.to_string(), id.clone());
    active_runs()
        .lock()
        .unwrap()
        .insert(key.to_string(), started);
    let _ = with_state(|f| {
        f.jobs.entry(key.to_string()).or_default().active_run =
            Some(under_way_entry(started, copy.clone(), ran_in.clone()));
    });
    let (app, key) = (app.clone(), key.to_string());
    let (target, action) = (target.to_string(), action.to_string());
    std::thread::spawn(move || {
        let ended = if is_cancel_requested(&key) {
            Err(actions::CANCELLED_ERR.to_string())
        } else {
            actions::run_action_background_for_job(app.clone(), target, action, id)
        };
        let printed = said(&key).unwrap_or_default();
        followed().lock().unwrap().remove(&key);
        let stopped = take_canceled(&key);
        active_runs().lock().unwrap().remove(&key);
        let at = now_secs();
        let (result, output) = how_it_went(ended, stopped, &printed);
        let entry = HistoryEntry {
            at,
            result: result.to_string(),
            copy,
            ran_in,
            output,
            duration_secs: Some(at.saturating_sub(started)),
            ..HistoryEntry::default()
        };
        let detail = notification_detail(entry.output.as_deref(), None);
        let report = report_text(entry.output.as_deref(), None);
        close_run(&app, &key, entry, detail, report);
    });
    Dispatch::Captured
}

/// The record of a run under way. It names no process: once lpm has quit, there
/// is no telling how the action went.
fn under_way_entry(started_at: u64, copy: Option<String>, ran_in: Option<String>) -> ActiveRun {
    ActiveRun {
        pid: 0,
        started_at,
        log_path: String::new(),
        agent: None,
        copy,
        ran_in,
        question: None,
        resumed: None,
        follows: None,
        compacted: false,
        quiet: false,
        boot_at: None,
        proc_start: None,
        token: None,
        asks: Vec::new(),
        answer_to: None,
        model: String::new(),
        effort: String::new(),
    }
}

fn how_it_went(
    ended: Result<(), String>,
    stopped: bool,
    printed: &str,
) -> (&'static str, Option<String>) {
    let output = Some(fallback_output(None, printed)).filter(|o| !o.trim().is_empty());
    match ended {
        _ if stopped => (CANCELED, output),
        Err(why) if why == actions::CANCELLED_ERR => (CANCELED, output),
        Ok(()) => (COMPLETED, output),
        Err(why) => (ERROR, output.or(Some(why))),
    }
}

#[cfg(test)]
#[path = "action_run_tests.rs"]
mod tests;
