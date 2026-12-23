//! The phone's Last turn review: the files the last turn changed, and their
//! diffs between the copies lpm saved before and after it.
use crate::gitbringapply::is_object_id;
use crate::last_turn::LastTurn;
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;

/// The phone may send `gitTurnFiles` and `gitTurnDiffs`.
pub const FEATURE: &str = "gitLastTurn";

pub(super) fn handle(app: &AppHandle, out: &SyncSender<String>, t: &str, v: &Value) {
    let (app, out) = (app.clone(), out.clone());
    let (verb, v) = (t.to_string(), v.clone());
    std::thread::spawn(move || {
        let project = v["project"].as_str().unwrap_or_default().to_string();
        let reply = crate::config::project_root(&project).and_then(|(root, _)| {
            if verb == "gitTurnFiles" {
                return Ok(files_reply(
                    &project,
                    crate::last_turn::git_last_turn(app, root)?,
                ));
            }
            diffs_reply(&project, &root, &v)
        });
        let reply = reply.unwrap_or_else(|e| super::git_result_reply(&verb, &project, Err(e)));
        let _ = out.try_send(reply.to_string());
    });
}

fn files_reply(project: &str, turn: Option<LastTurn>) -> Value {
    json!({ "t": "gitTurnFiles", "project": project, "ok": true, "turn": turn })
}

fn diffs_reply(project: &str, root: &str, v: &Value) -> Result<Value, String> {
    let copy = |side: &str| {
        v[side]
            .as_str()
            .filter(|name| is_object_id(name))
            .ok_or("Ask for the last turn again.")
    };
    let range = format!("{}..{}", copy("base")?, copy("head")?);
    let paths = super::review::strings(&v["paths"]);
    let files: Vec<Value> = crate::git::git_diffs_range(root, &range, &paths)
        .iter()
        .map(super::diff_entry)
        .collect();
    Ok(json!({
        "t": "gitTurnDiffs", "project": project, "ok": true,
        "base": v["base"], "head": v["head"], "files": files,
    }))
}

#[cfg(test)]
#[path = "last_turn_tests.rs"]
mod tests;
