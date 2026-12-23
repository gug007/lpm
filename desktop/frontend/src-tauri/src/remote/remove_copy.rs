//! A phone deletes a copy, or several at once (`names`). A cleanup script can take
//! minutes, so this runs off the read loop, and what went wrong in it comes back
//! as a `warning`.
use crate::projects_crud::{remove_project_noted, remove_projects};
use crate::rt::AppHandle;
use crate::tell_when::{self, Closing};
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;
use std::sync::Mutex;

static GOING: Mutex<Vec<String>> = Mutex::new(Vec::new());

pub(super) fn handle(app: &AppHandle, out: &SyncSender<String>, device: &str, v: &Value) {
    let (app, out, device) = (app.clone(), out.clone(), device.to_string());
    let name = v["name"].as_str().unwrap_or_default().to_string();
    let several: Option<Vec<String>> = v
        .get("names")
        .and_then(|names| serde_json::from_value(names.clone()).ok());
    let names = several.clone().unwrap_or_else(|| vec![name.clone()]);
    going(|all| all.extend(names.iter().cloned()));
    std::thread::spawn(move || {
        // Its tabs close as it goes, or once the window hears that it's gone.
        let closes = || {
            for name in &names {
                tell_when::closes(&device, Closing::Project(name.clone()));
            }
        };
        closes();
        let reply = match several {
            Some(names) => several_reply(remove_projects(app, names)),
            None => one_reply(remove_project_noted(app, name)),
        };
        closes();
        going(|all| all.retain(|n| !names.contains(n)));
        let _ = out.try_send(reply.to_string());
    });
}

/// Asked to go by a phone, and still here.
pub(super) fn is_going(name: &str) -> bool {
    going(|all| all.iter().any(|n| n == name))
}

fn going<R>(with: impl FnOnce(&mut Vec<String>) -> R) -> R {
    with(&mut GOING.lock().unwrap_or_else(|e| e.into_inner()))
}

fn one_reply(removed: Result<Option<String>, String>) -> Value {
    match removed {
        Ok(None) => json!({ "t": "remove", "ok": true }),
        Ok(Some(warning)) => json!({ "t": "remove", "ok": true, "warning": warning }),
        Err(error) => json!({ "t": "remove", "ok": false, "error": error }),
    }
}

/// `removed` names the ones still here.
fn several_reply(removed: Result<Vec<String>, String>) -> Value {
    one_reply(removed.and_then(|failed| {
        if failed.is_empty() {
            Ok(None)
        } else {
            Err(format!("Failed to remove: {}", failed.join(", ")))
        }
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_copies_that_stayed_are_named() {
        assert_eq!(several_reply(Ok(vec![]))["ok"], true);
        let stayed = several_reply(Ok(vec!["shop-2".into(), "shop-3".into()]));
        assert_eq!(stayed["ok"], false);
        assert_eq!(stayed["error"], "Failed to remove: shop-2, shop-3");
    }
}
