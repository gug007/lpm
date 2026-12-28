//! What a phone does with a copy beside its services: reads and stops what sets it
//! up (copy_setup.rs), and merges its commits into its original (copy_merge.rs).
use super::{broadcast, git_result_reply, has_clients, RemoteHub};
use crate::copy_merge::Merged;
use crate::ignoredhost::str_arg;
use crate::rt::AppHandle;
use crate::{copy_merge, copy_setup};
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;
use tauri::Listener;

/// `projects` tell a copy's `setup`; `copySetupOutput` and `stopCopySetup`.
pub(super) const SETUP_FEATURE: &str = "copySetup";
/// `copyMerge` and `copyMergeInto`.
pub(super) const MERGE_FEATURE: &str = "copyMerge";

/// Off the read loop: a merge runs the project's hooks.
pub(super) fn handle(out: &SyncSender<String>, t: &str, v: &Value) {
    let (out, t) = (out.clone(), t.to_string());
    let project = str_arg(v, "project").to_string();
    std::thread::spawn(move || {
        let _ = out.try_send(answer(&t, &project).to_string());
    });
}

fn answer(t: &str, project: &str) -> Value {
    let name = project.to_string();
    let with = |key: &str, value: Value| {
        let mut reply = git_result_reply(t, project, Ok(()));
        reply[key] = value;
        reply
    };
    match t {
        "copySetupOutput" => with("output", json!(copy_setup::copy_setup_output(name))),
        "stopCopySetup" => {
            copy_setup::stop_copy_setup(name);
            git_result_reply(t, project, Ok(()))
        }
        "copyMerge" => match copy_merge::copy_merge_preview(name) {
            Ok(merge) => with("merge", json!(merge)),
            Err(e) => git_result_reply(t, project, Err(e)),
        },
        _ => {
            let conflicts = || "The merge stopped at conflicts.".to_string();
            match copy_merge::copy_merge_into_original(name) {
                Ok(Merged::Conflicts) => {
                    let mut reply = git_result_reply(t, project, Err(conflicts()));
                    reply["conflicts"] = json!(true);
                    reply
                }
                merged => git_result_reply(t, project, merged.map(|_| ())),
            }
        }
    }
}

/// Tells phones that a setup printed more than was read of it.
pub(super) fn install(hub: &RemoteHub, app: &AppHandle) {
    let hub = hub.clone();
    app.listen(copy_setup::OUTPUT_EVENT, move |e| {
        if !has_clients(&hub) {
            return;
        }
        let said: Value = serde_json::from_str(e.payload()).unwrap_or(Value::Null);
        if let Some(project) = said["name"].as_str() {
            broadcast(&hub, json!({ "t": "copySetupMore", "project": project }));
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_setup_that_is_over_has_no_output() {
        let reply = answer("copySetupOutput", "nobody-sets-this-up");
        assert_eq!(
            (&reply["ok"], &reply["output"]),
            (&json!(true), &Value::Null)
        );
        assert_eq!(answer("stopCopySetup", "nobody-sets-this-up")["ok"], true);
    }
}
