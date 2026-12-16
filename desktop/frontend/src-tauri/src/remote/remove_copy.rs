//! A phone deletes a copy. Its cleanup script can take minutes, so this runs off
//! the read loop, and what went wrong in it comes back as a `warning`.
use serde_json::json;
use std::sync::mpsc::SyncSender;
use tauri::AppHandle;

pub(super) fn handle(app: &AppHandle, out: &SyncSender<String>, name: String) {
    let (app, out) = (app.clone(), out.clone());
    std::thread::spawn(move || {
        let reply = match crate::projects_crud::remove_project_noted(app, name) {
            Ok(None) => json!({ "t": "remove", "ok": true }),
            Ok(Some(warning)) => json!({ "t": "remove", "ok": true, "warning": warning }),
            Err(error) => json!({ "t": "remove", "ok": false, "error": error }),
        };
        let _ = out.try_send(reply.to_string());
    });
}
