//! Phone-side Codex accounts: what the project menu's "Codex Account" submenu
//! needs, and setting a project's choice from it. Reading them opens each
//! account's login, so both answer through the out-queue.
use crate::codex_choice::set_codex_account;
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;

/// In `features` when this Mac answers `codexAccounts` and `setCodexAccount`.
pub(crate) const FEATURE: &str = "codexAccounts";

pub fn handle(app: &AppHandle, out: &SyncSender<String>, t: &str, v: &Value) {
    let app = app.clone();
    let out = out.clone();
    let t = t.to_string();
    let v = v.clone();
    std::thread::spawn(move || {
        let reply = if t == "codexAccounts" {
            json!({ "t": t, "ok": true, "accounts": crate::codex_accounts::logins() })
        } else {
            set_reply(app, &v)
        };
        let _ = out.try_send(reply.to_string());
    });
}

fn set_reply(app: AppHandle, v: &Value) -> Value {
    let project = v["project"].as_str().unwrap_or_default().to_string();
    let account = v["account"].as_str().map(str::to_string);
    match set_codex_account(app, project.clone(), account) {
        Ok(()) => json!({ "t": "setCodexAccount", "project": project, "ok": true }),
        Err(e) => json!({ "t": "setCodexAccount", "project": project, "ok": false, "error": e }),
    }
}
