//! A phone starts an agent on one of the repository's issues: in a new worktree
//! on the issue's own branch, as the desktop's New worktree dialog starts one
//! From issue…, or in the project itself. Making the worktree can take a while,
//! so it answers on a worker through the out-queue.
use super::RemoteHub;
use crate::issue_branch::{label_for, name_for, IssueStart};
use crate::projects_crud::CopyMarks;
use crate::remote_agents::{launch_request, new_terminal_request, text};
use crate::rt::AppHandle;
use crate::sys::MACHINE;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;
use tauri::Manager;

/// The phone may send `startFromIssue`.
pub const FEATURE: &str = "startFromIssue";

pub(super) fn handle(hub: &RemoteHub, app: &AppHandle, out: &SyncSender<String>, v: &Value) {
    let (hub, app, out, v) = (hub.clone(), app.clone(), out.clone(), v.clone());
    std::thread::spawn(move || {
        let started = start(&app, &v).map(|(project, tab)| {
            super::queue_run_action(&hub, &app, tab);
            project
        });
        let _ = out.try_send(reply(&v, started).to_string());
    });
}

/// The project the agent starts in, and the tab the main window opens there.
fn start(app: &AppHandle, v: &Value) -> Result<(String, Value), String> {
    let project = text(v, "project");
    let number = v["number"]
        .as_u64()
        .filter(|n| *n > 0)
        .ok_or("Pick an issue to start on.")?;
    if launch_request(v).is_none() {
        return Err("Pick an agent to start.".into());
    }
    if app.get_window("main").is_none() {
        return Err(format!(
            "Open the lpm app on your {MACHINE} to start an agent."
        ));
    }
    let target = if text(v, "where") == "here" {
        crate::config::project_root(&project)?;
        project
    } else {
        let title = text(v, "title");
        let issue = issue_start(number, &title, v["closeIssue"].as_bool() != Some(false));
        let label = label_for(number, &title);
        let url = text(v, "url");
        let marks = CopyMarks {
            label: Some(&label),
            about: Some(url.as_str()).filter(|url| is_web_link(url)),
        };
        crate::projects_crud::duplicate_worktree_one(
            app,
            &project,
            marks,
            reinstall_deps(),
            None,
            Some(&issue),
            Some(&text(v, "from")),
        )?
    };
    let tab = new_terminal_request(&target, v);
    Ok((target, tab))
}

/// The issue's own branch, linked to the issue so its pull request closes it,
/// or only named for it when the issue is to stay open.
fn issue_start(number: u64, title: &str, closes: bool) -> IssueStart {
    if closes {
        IssueStart::closing(number, title)
    } else {
        IssueStart::on_branch(name_for(number, title))
    }
}

fn is_web_link(url: &str) -> bool {
    url.starts_with("https://") || url.starts_with("http://")
}

/// As the desktop's New worktree dialog last left it.
fn reinstall_deps() -> bool {
    crate::config::load_settings()
        .get("duplicateReinstallDeps")
        .and_then(Value::as_bool)
        .unwrap_or(false)
}

fn reply(v: &Value, started: Result<String, String>) -> Value {
    let mut reply = match started {
        Ok(project) => json!({ "ok": true, "project": project }),
        Err(error) => json!({ "ok": false, "error": error }),
    };
    reply["t"] = json!("startFromIssue");
    reply["number"] = json!(v["number"].as_u64().unwrap_or(0));
    if let Some(req) = v.get("reqId").filter(|r| !r.is_null()) {
        reply["reqId"] = req.clone();
    }
    reply
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_closing_start_links_the_issue_and_an_open_one_only_names_the_branch() {
        let closes = issue_start(431, "Payout retries give up too early", true);
        assert_eq!(closes.closes, Some(431));

        let stays = issue_start(431, "Payout retries give up too early", false);
        assert_eq!(stays.closes, None);
        assert_eq!(stays.branch, "431-payout-retries-give-up-too-early");
        assert_eq!(closes.branch, stays.branch);
    }

    #[test]
    fn a_reply_names_the_request_it_answers() {
        let asked = json!({ "number": 431, "reqId": "a" });
        let ok = reply(&asked, Ok("storefront-x1".into()));
        assert_eq!(ok["t"], "startFromIssue");
        assert_eq!(ok["ok"], true);
        assert_eq!(ok["project"], "storefront-x1");
        assert_eq!(ok["number"], 431);
        assert_eq!(ok["reqId"], "a");

        let failed = reply(&json!({ "number": 431 }), Err("No such project".into()));
        assert_eq!(failed["ok"], false);
        assert_eq!(failed["error"], "No such project");
        assert!(failed.get("reqId").is_none());
    }
}
