//! What an automation started by an email would have started on lately, for the phone's
//! editor (jobs/mail_preview.rs).
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;

/// The phone may send `mailPreview`.
pub const FEATURE: &str = "mailPreview";

/// Signing in to Gmail takes a moment, so it runs off the read loop.
pub(super) fn handle(app: &AppHandle, out: &SyncSender<String>, v: &Value) {
    let text = |key: &str| {
        v.get(key)
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string()
    };
    let (app, out) = (app.clone(), out.clone());
    let (project, job_id) = (text("project"), text("jobId"));
    std::thread::spawn(move || {
        let reply = match crate::jobs::mail_preview::of_job(&app, &project, &job_id) {
            Ok(mail) => json!({ "ok": true, "mail": mail }),
            Err(error) => json!({ "ok": false, "error": error }),
        };
        let _ = out.try_send(addressed(reply, &project, &job_id).to_string());
    });
}

fn addressed(mut reply: Value, project: &str, job_id: &str) -> Value {
    reply["t"] = json!("mailPreview");
    reply["project"] = json!(project);
    reply["jobId"] = json!(job_id);
    reply
}
