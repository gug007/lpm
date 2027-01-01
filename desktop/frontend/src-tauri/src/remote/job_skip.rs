//! One run of an automation left out from the phone (jobs/skip_next.rs), or put
//! back.
use super::result_reply;
use crate::rt::AppHandle;
use serde_json::{json, Value};

/// The phone may send `skipJobRun`.
pub const FEATURE: &str = "skipJobRun";

pub(super) fn skip(app: &AppHandle, v: &Value) -> Value {
    let text = |key: &str| v.get(key).and_then(Value::as_str).unwrap_or_default();
    let (project, job_id) = (text("project").to_string(), text("jobId").to_string());
    let skip = v.get("skip").and_then(Value::as_bool).unwrap_or(true);
    let result = if skip {
        let seen = v.get("seen").and_then(Value::as_u64);
        crate::jobs::skip_next::skip_job_run(app.clone(), project.clone(), job_id.clone(), seen)
            .map(|_| ())
    } else {
        crate::jobs::skip_next::unskip_job_run(app.clone(), project.clone(), job_id.clone())
    };
    let mut reply = result_reply("skipJobRun", result);
    reply["project"] = json!(project);
    reply["jobId"] = json!(job_id);
    reply
}
