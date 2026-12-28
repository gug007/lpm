//! A phone deletes a copy, or several at once (`names`). A cleanup script can take
//! minutes, so this runs off the read loop, and what went wrong in it comes back
//! as a `warning`. Phones aren't sent a copy that is going, so it leaves their
//! lists at once, and one that couldn't be deleted comes back with the error.
//! `keepBranch` leaves the branch of a worktree deleted alone in its original.
use crate::config::project_display_name;
use crate::projects_crud::{remove_project_noted, remove_several};
use crate::rt::AppHandle;
use crate::tell_when::{self, Closing};
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;
use std::sync::Mutex;
use tauri::Emitter;

static GOING: Mutex<Vec<String>> = Mutex::new(Vec::new());

pub(super) fn handle(app: &AppHandle, out: &SyncSender<String>, device: &str, v: &Value) {
    let (app, out, device) = (app.clone(), out.clone(), device.to_string());
    let name = v["name"].as_str().unwrap_or_default().to_string();
    let keeps_branch = v["keepBranch"] == true;
    let several: Option<Vec<String>> = v
        .get("names")
        .and_then(|names| serde_json::from_value(names.clone()).ok());
    let names = several.clone().unwrap_or_else(|| vec![name.clone()]);
    going(|all| all.extend(names.iter().cloned()));
    let _ = app.emit("projects-changed", ());
    std::thread::spawn(move || {
        // Its tabs close as it goes, or once the window hears that it's gone.
        let closes = || {
            for name in &names {
                tell_when::closes(&device, Closing::Project(name.clone()));
            }
        };
        closes();
        let reply = match several {
            Some(names) => several_reply(remove_several(&app, names)),
            None => one_reply(remove_project_noted(app.clone(), name, keeps_branch)),
        };
        closes();
        going(|all| all.retain(|n| !names.contains(n)));
        if reply["ok"] != true {
            let _ = app.emit("projects-changed", ());
        }
        let _ = out.try_send(reply.to_string());
    });
}

/// Asked to go by a phone, and still here.
pub(super) fn is_going(name: &str) -> bool {
    going(|all| all.iter().any(|n| n == name))
}

/// `projects` as phones are sent them: without the ones going.
pub(super) fn without_going(mut projects: Vec<Value>) -> Vec<Value> {
    going(|all| {
        projects.retain(|p| !all.iter().any(|n| p["name"].as_str() == Some(n)));
    });
    projects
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

/// `failed` has the ones still here, each with why.
fn several_reply(failed: Vec<(String, String)>) -> Value {
    if failed.is_empty() {
        return one_reply(Ok(None));
    }
    let stayed = failed
        .iter()
        .map(|(name, why)| format!("{}: {why}", project_display_name(name)));
    one_reply(Err(format!(
        "Failed to remove {}",
        stayed.collect::<Vec<_>>().join("\n\n")
    )))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_copy_that_is_going_is_left_out() {
        let listed = || {
            vec![
                json!({ "name": "going-shop" }),
                json!({ "name": "going-shop-2" }),
            ]
        };
        going(|all| all.push("going-shop-2".into()));
        assert_eq!(without_going(listed()), [json!({ "name": "going-shop" })]);
        going(|all| all.retain(|n| n != "going-shop-2"));
        assert_eq!(without_going(listed()), listed());
    }

    #[test]
    fn the_copies_that_stayed_are_named_with_why() {
        assert_eq!(several_reply(vec![])["ok"], true);
        let stayed = several_reply(vec![
            ("shop-2".into(), "It's locked.".into()),
            ("shop-3".into(), "It's in use.".into()),
        ]);
        assert_eq!(stayed["ok"], false);
        assert_eq!(
            stayed["error"],
            "Failed to remove shop-2: It's locked.\n\nshop-3: It's in use."
        );
    }
}
