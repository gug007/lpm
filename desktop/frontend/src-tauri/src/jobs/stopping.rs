// Stopping a run. A Stop is for the run going when it's pressed: it waits
// through a step that can't be cut short, like a copy, and goes with the run, so
// one that comes as the run ends never stops the next.
use super::*;

/// Runs asked to stop that haven't ended, for the views. `canceled_keys` is the
/// order itself, which the loop that ends the run takes as it does.
fn stopping() -> &'static Mutex<HashSet<String>> {
    static SET: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    SET.get_or_init(|| Mutex::new(HashSet::new()))
}

pub(super) fn is_stopping(key: &str) -> bool {
    stopping().lock().unwrap().contains(key)
}

/// Flag a running job for cancellation; false when no run of it is going.
pub(super) fn request_cancel(key: &str) -> bool {
    {
        let pipelines = inflight().lock().unwrap();
        let runs = active_runs().lock().unwrap();
        if !pipelines.contains_key(key) && !runs.contains_key(key) {
            return false;
        }
        canceled_keys().lock().unwrap().insert(key.to_string());
        stopping().lock().unwrap().insert(key.to_string());
    }
    action_run::stop(key);
    true
}

/// The pipeline is done with the job; the agent it started may go on.
pub(super) fn clear_inflight(key: &str) {
    let mut pipelines = inflight().lock().unwrap();
    let runs = active_runs().lock().unwrap();
    pipelines.remove(key);
    if !runs.contains_key(key) {
        forget(key);
    }
}

/// The run's process is gone, and its result with it.
pub(super) fn clear_active(key: &str) {
    let pipelines = inflight().lock().unwrap();
    let mut runs = active_runs().lock().unwrap();
    runs.remove(key);
    if !pipelines.contains_key(key) {
        forget(key);
    }
}

fn forget(key: &str) {
    canceled_keys().lock().unwrap().remove(key);
    stopping().lock().unwrap().remove(key);
}

#[cfg(test)]
#[path = "stopping_tests.rs"]
mod tests;
