//! The model and level `lpm run`, `lpm duplicate` and `lpm worktree` start an agent
//! on (`--model`, `--effort`): flags of that tab's command alone, which the window
//! adds (src/agentLaunchModel.ts). It also knows which agent an action starts, so
//! it is asked whether they fit before anything is made or run.
use crate::rt::AppHandle;
use crate::{tab_requests, windowready};
use serde_json::{json, Value};
use std::collections::HashMap;

/// Where a task names them (`SpawnTask` in src/types.ts), and its reply too: an
/// lpm too old for them leaves it out.
const KEY: &str = "launchModel";

/// Puts what `options` ask for on `task`, or says why it can't start on that.
pub(crate) fn put(
    app: &AppHandle,
    project: &str,
    task: &mut Value,
    options: &HashMap<String, String>,
) -> Result<(), String> {
    let Some(pick) = asked(options) else {
        return Ok(());
    };
    task[KEY] = pick;
    if !windowready::wait(app, windowready::RELOAD) {
        return Err("open the lpm app to start an agent on a model or effort".into());
    }
    let said = tab_requests::check_task(app, project, task)
        .ok_or("lpm's window didn't answer, so nothing was started; try again")?;
    match said["error"].as_str() {
        Some(why) => Err(why.to_string()),
        None => Ok(()),
    }
}

fn asked(options: &HashMap<String, String>) -> Option<Value> {
    let half = |key: &str| options.get(key).map_or("", |v| v.trim());
    let (model, effort) = (half("model"), half("effort"));
    (!model.is_empty() || !effort.is_empty()).then(|| json!({ "model": model, "effort": effort }))
}

/// Tells the CLI that `task`'s pick was understood.
pub(crate) fn note(reply: &mut Value, task: &Value) {
    if let Some(pick) = task.get(KEY) {
        reply[KEY] = pick.clone();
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
        assert_eq!(asked(&options(&[("prompt", "Go"), ("model", " ")])), None);
        assert_eq!(
            asked(&options(&[("effort", "high")])),
            Some(json!({ "model": "", "effort": "high" }))
        );
    }

    #[test]
    fn the_reply_says_it_was_understood() {
        let mut reply = json!({ "ok": true });
        note(&mut reply, &json!({ "kind": "command" }));
        assert_eq!(reply, json!({ "ok": true }));
        note(&mut reply, &json!({ KEY: { "model": "opus", "effort": "" } }));
        assert_eq!(reply[KEY]["model"], "opus");
    }
}
