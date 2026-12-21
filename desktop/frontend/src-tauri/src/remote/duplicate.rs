//! A phone duplicates a project, as the desktop's dialog does. The copies are made
//! here one at a time, a `duplicateProgress` frame for each, and then filed under a
//! sidebar folder if it asked for one; none of that needs the main window. A run
//! task (action/command + prompt) does: Rust can't drive a terminal, so each copy's
//! is relayed to the window's spawnTasks via `remote-run-task`, and without it the
//! reply carries a `warning`.
//!
//! A copy can take minutes, its setup script more, so this runs off the read loop:
//! a phone whose pings go unanswered hangs up.
use super::group_copies_into_folder;
use crate::projects_crud::{self, Copied, CopyMarks};
use crate::rt::AppHandle;
use crate::sys::MACHINE;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;
use tauri::{Emitter, Manager};

pub(super) fn handle(app: &AppHandle, out: &SyncSender<String>, v: &Value) {
    let (app, out, v) = (app.clone(), out.clone(), v.clone());
    std::thread::spawn(move || {
        let _ = out.try_send(run(&app, &out, &v).to_string());
    });
}

fn run(app: &AppHandle, out: &SyncSender<String>, v: &Value) -> Value {
    let name = text(v, "name");
    let (created, behind, err) = make(app, out, v, name);
    if created.is_empty() {
        let error = err.unwrap_or_else(|| "Couldn't duplicate the project.".into());
        return json!({ "t": "duplicate", "ok": false, "error": error });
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
    if let Some(task) = task(v) {
        if app.get_window("main").is_some() {
            for copy in &created {
                let _ = app.emit("remote-run-task", json!({ "project": copy, "task": task }));
            }
        } else {
            warnings.push(format!(
                "Copies created, but open the lpm app on your {MACHINE} to run the task on them."
            ));
        }
    }
    if let Some(e) = err {
        warnings.push(format!("Stopped after {} — {}", created.len(), e));
    }
    let mut reply = json!({ "t": "duplicate", "ok": true, "name": created[0], "names": created });
    if !warnings.is_empty() {
        reply["warning"] = json!(warnings.join("\n"));
    }
    reply
}

/// The copies made, up to the first that failed, those of them Pull latest left
/// behind with the reason, and why that first one failed.
fn make(
    app: &AppHandle,
    out: &SyncSender<String>,
    v: &Value,
    name: &str,
) -> (Vec<String>, Vec<(String, String)>, Option<String>) {
    let flag = |key: &str| v.get(key).and_then(Value::as_bool).unwrap_or(false);
    let (labels, abouts) = (strings(v, "labels"), strings(v, "abouts"));
    let total = v.get("count").and_then(Value::as_u64).unwrap_or(1);
    let total = total.clamp(1, 50) as usize;
    let mut created: Vec<String> = Vec::new();
    let mut behind: Vec<(String, String)> = Vec::new();
    for i in 0..total {
        let marks = CopyMarks {
            label: labels.get(i).map(String::as_str),
            about: abouts.get(i).map(String::as_str),
        };
        let reinstall_deps = flag("reinstallDeps");
        let made = if flag("worktree") {
            projects_crud::duplicate_worktree_one(app, name, marks, reinstall_deps, None, None)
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
            Err(e) => return (created, behind, Some(e.said())),
        };
        created.push(copy.clone());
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

fn task(v: &Value) -> Option<Value> {
    let prompt = Some(text(v, "prompt")).filter(|p| !p.trim().is_empty());
    match text(v, "runMode") {
        "action" => {
            Some(json!({ "kind": "action", "actionName": text(v, "action"), "prompt": prompt }))
        }
        "command" => {
            Some(json!({ "kind": "command", "command": text(v, "command"), "prompt": prompt }))
        }
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_task_is_only_what_the_phone_asked_to_run() {
        assert_eq!(
            task(&json!({ "runMode": "none", "command": "npm test" })),
            None
        );
        assert_eq!(
            task(&json!({ "runMode": "action", "action": "fix", "prompt": " " })),
            Some(json!({ "kind": "action", "actionName": "fix", "prompt": null }))
        );
        assert_eq!(
            task(&json!({ "runMode": "command", "command": "claude", "prompt": "Fix it" })),
            Some(json!({ "kind": "command", "command": "claude", "prompt": "Fix it" }))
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
