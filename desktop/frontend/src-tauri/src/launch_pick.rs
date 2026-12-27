//! The model and level `lpm run`, `lpm duplicate` and `lpm worktree` start an agent
//! on (`--model`, `--effort`): flags of that tab's command alone, which the window
//! adds (src/agentLaunchModel.ts). It also knows which agent an action starts, so
//! it is asked whether they fit before anything is made or run.
use crate::rt::AppHandle;
use crate::{tab_requests, windowready};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::time::Duration;
use tauri::Manager;

const EVENT: &str = "refused-pick-request";
const WAIT: Duration = Duration::from_secs(5);
/// Where a task names them (`SpawnTask` in src/types.ts), and its reply too: an
/// lpm too old for them leaves it out.
const KEY: &str = "launchModel";

/// Puts what `options` ask for on `task`.
pub(crate) fn put(task: &mut Value, options: &HashMap<String, String>) {
    let half = |key: &str| options.get(key).map_or("", |v| v.trim());
    let (model, effort) = (half("model"), half("effort"));
    if task.is_object() && !(model.is_empty() && effort.is_empty()) {
        task[KEY] = json!({ "model": model, "effort": effort });
    }
}

/// Why `task` can't start on what it asks for. None for one that asks for nothing.
pub(crate) fn refusal(app: &AppHandle, project: &str, task: &Value) -> Option<String> {
    task.get(KEY)?;
    if app.get_window("main").is_none() || !windowready::wait(app, windowready::RELOAD) {
        return Some("open the lpm app to start an agent on a model or effort".into());
    }
    let asked = json!({ "project": project, "task": task });
    match tab_requests::ask_within(app, EVENT, asked, WAIT) {
        Some(said) => said["error"].as_str().map(str::to_string),
        None => Some("lpm's window didn't answer, so nothing was started; try again".into()),
    }
}

/// Tells the CLI that `task`'s pick was understood, and when it may not have been
/// used: a tab already open is only sent the prompt while its agent runs.
pub(crate) fn note(reply: &mut Value, task: &Value) {
    let Some(pick) = task.get(KEY) else {
        return;
    };
    reply[KEY] = pick.clone();
    if reply["reused"] == true {
        let kept =
            "The tab was already open, and an agent running in it keeps its own model and effort.";
        let warning = match reply["warning"].as_str() {
            Some(other) => format!("{other}\n{kept}"),
            None => kept.to_string(),
        };
        reply["warning"] = json!(warning);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn options(pairs: &[(&str, &str)]) -> HashMap<String, String> {
        pairs
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect()
    }

    #[test]
    fn a_task_names_only_what_was_asked_for() {
        let mut task = json!({ "kind": "command", "command": "claude" });
        let plain = task.clone();
        put(&mut task, &options(&[("prompt", "Go"), ("model", " ")]));
        assert_eq!(task, plain);
        put(&mut task, &options(&[("effort", "high")]));
        assert_eq!(task[KEY], json!({ "model": "", "effort": "high" }));

        let mut none = Value::Null;
        put(&mut none, &options(&[("model", "opus")]));
        assert!(none.is_null());
    }

    #[test]
    fn the_reply_says_it_was_understood_and_when_a_tab_was_already_open() {
        let task = json!({ KEY: { "model": "opus", "effort": "" } });
        let mut new = json!({ "ok": true, "reused": false });
        note(&mut new, &task);
        assert_eq!(new[KEY]["model"], "opus");
        assert!(new.get("warning").is_none());

        let mut open = json!({ "ok": true, "reused": true, "warning": "No prompt." });
        note(&mut open, &task);
        let warning = open["warning"].as_str().unwrap();
        assert!(warning.starts_with("No prompt.\nThe tab was already open"));

        let mut plain = json!({ "ok": true, "reused": true });
        note(&mut plain, &json!({ "kind": "command" }));
        assert_eq!(plain, json!({ "ok": true, "reused": true }));
    }
}
