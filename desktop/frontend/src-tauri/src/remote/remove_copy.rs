//! A phone deletes a copy. Its cleanup script can take minutes, so this runs off
//! the read loop, and what went wrong in it comes back as a `warning`.
use crate::rt::AppHandle;
use crate::tell_when::{self, Closing};
use serde_json::json;
use std::sync::mpsc::SyncSender;

pub(super) fn handle(app: &AppHandle, out: &SyncSender<String>, device: &str, name: String) {
    let (app, out, device) = (app.clone(), out.clone(), device.to_string());
    std::thread::spawn(move || {
        // Its tabs close as it goes, or once the window hears that it's gone.
        let closes = || tell_when::closes(&device, Closing::Project(name.clone()));
        closes();
        let reply = match crate::projects_crud::remove_project_noted(app, name.clone()) {
            Ok(None) => json!({ "t": "remove", "ok": true }),
            Ok(Some(warning)) => json!({ "t": "remove", "ok": true, "warning": warning }),
            Err(error) => json!({ "t": "remove", "ok": false, "error": error }),
        };
        closes();
        let _ = out.try_send(reply.to_string());
    });
}
