//! A phone duplicates a project, as the desktop's dialog does. The copies are made
//! here one at a time, a `duplicateProgress` frame for each, and then filed under a
//! sidebar folder if it asked for one; none of that needs the main window. A run
//! task (action/command + prompt) does (copy_tasks.rs), and without it the reply
//! carries a `warning`.
//!
//! A copy can take minutes, its setup script more, so this runs off the read loop:
//! a phone whose pings go unanswered hangs up.
use super::group_copies_into_folder;
use crate::copy_tasks::CopyTasks;
use crate::projects_crud::{self, Copied, CopyFailure, CopyMarks};
use crate::rt::AppHandle;
use crate::sys::MACHINE;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;
use tauri::Emitter;

/// `duplicate` may carry `prompts`, one for each copy.
pub(super) const PROMPTS_FEATURE: &str = "copyPrompts";

pub(super) fn handle(app: &AppHandle, out: &SyncSender<String>, v: &Value) {
    let (app, out, v) = (app.clone(), out.clone(), v.clone());
    std::thread::spawn(move || {
        let _ = out.try_send(run(&app, &out, &v).to_string());
    });
}

fn run(app: &AppHandle, out: &SyncSender<String>, v: &Value) -> Value {
    let name = text(v, "name");
    let mut tasks = CopyTasks::new(app, false);
    let (created, behind, err) = make(app, out, v, name, &mut tasks);
    let left = err.as_ref().map_or(0, |e| left(v, created.len(), e));
    let err = err.map(CopyFailure::said);
    if created.is_empty() {
        let error = err.unwrap_or_else(|| "Couldn't duplicate the project.".into());
        return answer(v, json!({ "ok": false, "error": error }), left);
    }
    let folder = text(v, "groupName").trim();
    if !folder.is_empty() {
        let _ = group_copies_into_folder(name, folder, &created);
        let _ = app.emit("projects-changed", ());
        let _ = app.emit("sidebar-changed", ());
    }
    let mut warnings: Vec<String> = crate::copy_scripts::setup_held_note(name)
        .into_iter()
        .chain(crate::copy_pull::summary(&behind))
        .collect();
    if !tasks.finish() {
        warnings.push(format!(
            "Copies created, but open the lpm app on your {MACHINE} to run the task on them."
        ));
    } else {
        warnings.extend(tasks.unused_prompt(name));
    }
    if let Some(e) = err {
        warnings.push(format!("Stopped after {} — {}", created.len(), e));
    }
    let mut reply = json!({ "ok": true, "name": created[0], "names": created });
    if !warnings.is_empty() {
        reply["warning"] = json!(warnings.join("\n"));
    }
    answer(v, reply, left)
}

/// `left` is how many of the copies asked for, from the end, aren't there: what the
/// phone offers to make again.
fn answer(v: &Value, mut reply: Value, left: usize) -> Value {
    reply["t"] = json!("duplicate");
    if let Some(id) = v.get("reqId") {
        reply["reqId"] = id.clone();
    }
    if left > 0 {
        reply["left"] = json!(left);
    }
    reply
}

fn left(v: &Value, created: usize, stopped: &CopyFailure) -> usize {
    count(v).saturating_sub(created + usize::from(stopped.made.is_some()))
}

fn count(v: &Value) -> usize {
    let asked = v.get("count").and_then(Value::as_u64).unwrap_or(1);
    asked.clamp(1, 50) as usize
}

/// The copies made, up to the first that failed, those of them Pull latest left
/// behind with the reason, and why that first one failed.
fn make(
    app: &AppHandle,
    out: &SyncSender<String>,
    v: &Value,
    name: &str,
    tasks: &mut CopyTasks,
) -> (Vec<String>, Vec<(String, String)>, Option<CopyFailure>) {
    let flag = |key: &str| v.get(key).and_then(Value::as_bool).unwrap_or(false);
    let (labels, abouts) = (strings(v, "labels"), strings(v, "abouts"));
    let total = count(v);
    let mut created: Vec<String> = Vec::new();
    let mut behind: Vec<(String, String)> = Vec::new();
    for i in 0..total {
        let marks = CopyMarks {
            label: labels.get(i).map(String::as_str),
            about: abouts.get(i).map(String::as_str),
        };
        let reinstall_deps = flag("reinstallDeps");
        let made = if flag("worktree") {
            let from = Some(text(v, "from"));
            projects_crud::duplicate_worktree_one(
                app,
                name,
                marks,
                reinstall_deps,
                None,
                None,
                from,
            )
            .map(|name| Copied { name, behind: None })
        } else {
            projects_crud::duplicate_one(
                app,
                name,
                marks,
                flag("excludeUncommitted"),
                reinstall_deps,
                flag("pullLatest"),
                None,
            )
        };
        let Copied { name: copy, behind: why } = match made {
            Ok(copy) => copy,
            Err(e) => return (created, behind, Some(e)),
        };
        created.push(copy.clone());
        tasks.copied(&copy, task(v, i));
        behind.extend(why.map(|why| (copy.clone(), why)));
        let progress = json!({ "t": "duplicateProgress", "done": created.len(), "total": total, "name": copy });
        let _ = out.try_send(progress.to_string());
    }
    (created, behind, None)
}

fn text<'a>(v: &'a Value, key: &str) -> &'a str {
    v.get(key).and_then(Value::as_str).unwrap_or_default()
}

fn strings(v: &Value, key: &str) -> Vec<String> {
    let list = v.get(key).and_then(Value::as_array).into_iter().flatten();
    list.map(|x| x.as_str().unwrap_or_default().to_string())
        .collect()
}

/// What copy `i` runs: with its own of `prompts` if there are any, else with the
/// one for all. The phone says a prompt goes only to an AI agent, so nothing else is
/// typed it.
fn task(v: &Value, i: usize) -> Option<Value> {
    let prompt = match v.get("prompts") {
        Some(own) => own[i].as_str().unwrap_or_default(),
        None => text(v, "prompt"),
    };
    let prompt = Some(prompt).filter(|p| !p.trim().is_empty());
    let mut task = match text(v, "runMode") {
        "action" => json!({ "kind": "action", "actionName": text(v, "action") }),
        "command" => json!({ "kind": "command", "command": text(v, "command") }),
        _ => return None,
    };
    task["prompt"] = json!(prompt);
    task["agentOnly"] = json!(true);
    Some(task)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_task_is_only_what_the_phone_asked_to_run() {
        assert_eq!(
            task(&json!({ "runMode": "none", "command": "npm test" }), 0),
            None
        );
        assert_eq!(
            task(
                &json!({ "runMode": "action", "action": "fix", "prompt": " " }),
                0
            ),
            Some(
                json!({ "kind": "action", "actionName": "fix", "prompt": null, "agentOnly": true })
            )
        );
        assert_eq!(
            task(
                &json!({ "runMode": "command", "command": "claude", "prompt": "Fix it" }),
                0
            ),
            Some(
                json!({ "kind": "command", "command": "claude", "prompt": "Fix it", "agentOnly": true })
            )
        );
    }

    #[test]
    fn each_copy_runs_with_its_own_prompt_and_never_another_s() {
        let asked = json!({ "runMode": "command", "command": "claude", "prompts": ["Fix it", ""] });
        let prompt = |i: usize| task(&asked, i).unwrap()["prompt"].clone();
        assert_eq!(prompt(0), json!("Fix it"));
        assert_eq!(prompt(1), Value::Null);
        assert_eq!(prompt(2), Value::Null);
    }

    #[test]
    fn a_stop_says_how_many_copies_are_left_to_make() {
        let asked = json!({ "count": 5, "reqId": "d1" });
        let stopped = |made: Option<&str>| CopyFailure {
            made: made.map(str::to_string),
            message: "No space left on device".into(),
        };
        assert_eq!(left(&asked, 2, &stopped(None)), 3);
        assert_eq!(left(&asked, 2, &stopped(Some("web-3"))), 2);
        assert_eq!(left(&json!({}), 0, &stopped(Some("web-1"))), 0);
        assert_eq!(
            answer(&asked, json!({ "ok": false, "error": "No" }), 3),
            json!({ "t": "duplicate", "reqId": "d1", "ok": false, "error": "No", "left": 3 })
        );
        assert_eq!(
            answer(&json!({}), json!({ "ok": true }), 0),
            json!({ "t": "duplicate", "ok": true })
        );
    }

    #[test]
    fn a_copy_without_a_label_keeps_its_place_in_the_list() {
        assert_eq!(
            strings(&json!({ "labels": ["a", null, "c"] }), "labels"),
            ["a", "", "c"]
        );
        assert!(strings(&json!({}), "labels").is_empty());
    }
}
