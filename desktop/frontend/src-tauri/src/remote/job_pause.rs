//! Every automation paused at once from the phone (jobs/pause.rs), and resumed.
use super::result_reply;
use crate::rt::AppHandle;
use serde_json::Value;

/// The phone may send `pauseJobs` and `resumeJobs`.
pub const FEATURE: &str = "pauseJobs";

pub(super) fn pause(app: &AppHandle, v: &Value) -> Value {
    let until = v.get("until").and_then(Value::as_u64);
    result_reply(
        "pauseJobs",
        crate::jobs::pause::pause_jobs(app.clone(), until),
    )
}

pub(super) fn resume(app: &AppHandle) -> Value {
    result_reply("resumeJobs", crate::jobs::pause::resume_jobs(app.clone()))
}
