//! The phone's side of the check: it asks before a Start it was tapped for, and
//! has the fixes it picks done here, where the project is.
use super::fix_start_item;
use crate::rt::AppHandle;
use crate::sys::MACHINE;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;
use tauri::{Emitter, Manager};

pub fn handle(app: &AppHandle, out: &SyncSender<String>, verb: &str, v: &Value) {
    let field = |key: &str| {
        let text = v.get(key).and_then(Value::as_str);
        text.unwrap_or_default().to_string()
    };
    let (project, profile, id) = (field("project"), field("profile"), field("id"));
    let service = field("service");
    let (app, out, verb) = (app.clone(), out.clone(), verb.to_string());
    std::thread::spawn(move || {
        let mut reply = json!({ "t": verb, "project": project, "profile": profile });
        if verb == "startFix" {
            reply["id"] = json!(id);
            match fix(&app, &project, &profile, &id) {
                Ok(open) => {
                    reply["ok"] = json!(true);
                    reply["open"] = json!(open);
                }
                Err(error) => {
                    reply["ok"] = json!(false);
                    reply["error"] = json!(error);
                }
            }
        }
        reply["items"] = if service.is_empty() {
            json!(super::ports::check(&app, &project, &profile))
        } else {
            reply["service"] = json!(service);
            json!(super::ports::check_service(&app, &project, &service))
        };
        let _ = out.try_send(reply.to_string());
    });
}

/// Does it, or has the main window run it in a tab. What it leaves to open.
fn fix(app: &AppHandle, project: &str, profile: &str, id: &str) -> Result<Option<String>, String> {
    if !id.starts_with("env:") && app.get_window("main").is_none() {
        return Err(format!("Open the lpm app on your {MACHINE} to run this."));
    }
    let fix = fix_start_item(app.clone(), project.into(), profile.into(), id.into())?;
    if let Some(command) = fix.command {
        let task = json!({ "kind": "command", "command": command, "cwd": fix.cwd });
        app.emit(
            "remote-run-task",
            json!({ "project": project, "task": task }),
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(fix.open)
}
