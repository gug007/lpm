// Run after on the phone, as an action's right-click menu has it on the Mac:
// what the action can wait for right now, the waits the Mac holds
// (run_after.rs), and arming or ending one. The Mac's main window does the
// watching and the running, so a wait armed here behaves as one armed there.
use crate::run_after::{self, Wait};
use crate::status::{StatusEntry, StatusStore, STATUS_RUNNING, STATUS_WAITING};
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;
use std::sync::Arc;
use tauri::{AppHandle, Manager};

/// The phone may send `runAfterList`, `runAfterOptions`, `runAfterArm` and
/// `runAfterCancel`, and hears `runAfter` frames whenever the waits change.
pub const FEATURE: &str = "runAfter";

pub fn changed(app: &AppHandle, list: &[Wait]) {
    crate::remote::broadcast_frame(app, json!({ "t": "runAfter", "waits": list }));
}

pub fn handle(app: &AppHandle, out: &SyncSender<String>, t: &str, v: &Value) {
    let (app, out, t, v) = (app.clone(), out.clone(), t.to_string(), v.clone());
    std::thread::spawn(move || {
        let project = v["project"].as_str().unwrap_or_default().to_string();
        let action = v["action"].as_str().unwrap_or_default().to_string();
        let reply = match t.as_str() {
            "runAfterOptions" => json!({
                "t": t, "ok": true, "project": project, "action": action,
                "options": options(&app, &project, &action),
            }),
            "runAfterArm" => match serde_json::from_value::<Wait>(v.clone()) {
                Ok(wait) => result(&t, &project, run_after::arm(&app, wait)),
                Err(e) => result(&t, &project, Err(e.to_string())),
            },
            "runAfterCancel" => {
                run_after::end(&app, &project, &action);
                result(&t, &project, Ok(()))
            }
            _ => json!({ "t": "runAfter", "waits": run_after::list() }),
        };
        let _ = out.try_send(reply.to_string());
    });
}

fn result(t: &str, project: &str, r: Result<(), String>) -> Value {
    match r {
        Ok(()) => json!({ "t": t, "ok": true, "project": project }),
        Err(error) => json!({ "t": t, "ok": false, "project": project, "error": error }),
    }
}

/// What `action` in `project` can wait for, worded as the Mac's menu words it
/// (src/runAfter/options.ts): CI first, then agents at work, then other actions
/// running in the background.
fn options(app: &AppHandle, project: &str, action: &str) -> Vec<Value> {
    let mut out: Vec<Value> = ci_option(project).into_iter().collect();
    let store = app.state::<Arc<StatusStore>>();
    out.extend(agent_options(app, &store.list(project)));
    out.extend(action_options(project, action));
    out
}

fn ci_option(project: &str) -> Option<Value> {
    let (root, false) = crate::config::project_root(project).ok()? else {
        return None;
    };
    let branch = crate::label_git::read_branch(&root)?.trim().to_string();
    if branch.is_empty() {
        return None;
    }
    let checks = match crate::pull_request::branch_pull_request(root.clone()) {
        Some(pr) if pr.state == "OPEN" => pr.checks,
        _ => crate::ci_checks::branch_commit_checks(root)?.checks,
    };
    let count = |state: &str| checks.iter().filter(|c| c.state == state).count();
    let (failed, pending, passed) = (count("fail"), count("pending"), count("pass"));
    let now = match (failed, pending, passed) {
        (0, 0, 0) => return None,
        (0, 0, _) => "passed".to_string(),
        (0, n, _) => format!("{n} running"),
        (n, _, _) => format!("{n} failed"),
    };
    Some(json!({
        "on": "ciPassed",
        "target": branch,
        "label": format!("CI passes on {branch}"),
        "chip": "after CI",
        "now": now,
        "disabled": failed == 0 && pending == 0,
    }))
}

/// The short name the Mac's menus give each agent (agentStatus.ts).
fn agent_short(key: &str) -> &'static str {
    match crate::agentkind::AgentKind::of_key(key).map(|k| k.id()) {
        Some("claude") => "Claude",
        Some("codex") => "Codex",
        Some("gemini") => "Gemini",
        Some("cursor") => "Cursor",
        Some("opencode") => "OpenCode",
        Some("omp") => "omp",
        _ => "Agent",
    }
}

pub(crate) fn agent_words(short: &str, title: &str) -> (String, String) {
    let title = title.trim();
    let named = !title.is_empty() && title != short && !title.starts_with(&format!("{short} "));
    let label = if named {
        format!("{short} finishes in {title}")
    } else {
        format!("{short} finishes")
    };
    (label, format!("after {short}"))
}

fn agent_options(app: &AppHandle, entries: &[StatusEntry]) -> Vec<Value> {
    let mut seen: Vec<&str> = Vec::new();
    let mut out = Vec::new();
    for entry in entries {
        let busy = entry.value == STATUS_RUNNING || entry.value == STATUS_WAITING;
        if !busy || entry.pane_id.is_empty() || seen.contains(&entry.pane_id.as_str()) {
            continue;
        }
        seen.push(&entry.pane_id);
        let short = agent_short(&entry.key);
        let title = crate::remote::terminal_label(app, &entry.pane_id).unwrap_or_default();
        let (label, chip) = agent_words(short, &title);
        out.push(json!({
            "on": "agentFinished",
            "target": entry.pane_id,
            "label": label,
            "chip": chip,
            "now": if entry.value == STATUS_RUNNING { "working" } else { "needs you" },
        }));
    }
    out
}

/// Worded by the action's name; `action` lets the phone put the button's own
/// label in its place, as it knows the labels and this side doesn't render them.
fn action_options(project: &str, action: &str) -> Vec<Value> {
    crate::actions::list_background_runs(project)
        .into_iter()
        .filter(|run| run.running && run.label != action)
        .map(|run| {
            json!({
                "on": "actionFinished",
                "target": run.run_id,
                "action": run.label,
                "label": format!("{} finishes", run.label),
                "chip": format!("after {}", run.label),
                "now": "running",
            })
        })
        .collect()
}

#[cfg(test)]
#[path = "remote_run_after_tests.rs"]
mod tests;
