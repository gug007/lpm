//! Undoing an agent's turn from a phone, as the desktop's "Undo this turn"
//! does (agent_checkpoint_restore.rs): the turns a tab can undo, what undoing
//! one would do, the undo, and its Undo, and the same for one file of a turn
//! (agent_checkpoint_file.rs). Git runs off the read loop.
use crate::agent_checkpoint_file as files;
use crate::agent_checkpoint_restore as checkpoints;
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;

/// The phone may send `undoTurns`, `undoTurnPlan`, `undoTurn` and `undoTurnRedo`.
pub(super) const FEATURE: &str = "undoTurn";
/// The phone may send `undoFilePlan` and `undoFile`.
pub(super) const FILE_FEATURE: &str = "undoFile";

pub(super) fn handle(app: &AppHandle, out: &SyncSender<String>, t: &str, v: &Value) {
    let field = |k: &str| {
        v.get(k)
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string()
    };
    let terminal = field("terminalId");
    let checkpoint = field("checkpoint");
    let (undo, path) = (field("undo"), field("path"));
    let whole = v.get("whole").and_then(Value::as_bool).unwrap_or(false);
    let since = v.get("since").and_then(Value::as_bool).unwrap_or(false);
    let paths: Vec<String> = v
        .get("paths")
        .and_then(Value::as_array)
        .map(|list| {
            list.iter()
                .filter_map(Value::as_str)
                .map(String::from)
                .collect()
        })
        .unwrap_or_default();
    let req_id = v.get("reqId").cloned().unwrap_or(Value::Null);
    let (app, out, t) = (app.clone(), out.clone(), t.to_string());
    std::thread::spawn(move || {
        let mut reply = match t.as_str() {
            "undoTurns" => json!({ "ok": true, "turns": checkpoints::list(&app, &terminal) }),
            "undoTurnPlan" => {
                let plan = if since {
                    checkpoints::rewind_plan(&checkpoint, &paths)
                } else {
                    checkpoints::plan(&checkpoint, &paths)
                };
                answer(plan.map(|p| json!({ "plan": p })))
            }
            "undoFilePlan" => answer(files::plan(&checkpoint, &path).map(|p| json!({ "plan": p }))),
            "undoFile" => answer(
                files::restore(&app, &terminal, &checkpoint, &path)
                    .map(|done| json!({ "undo": done.undo })),
            ),
            "undoTurn" => answer(
                checkpoints::restore(&app, &terminal, &checkpoint, whole)
                    .map(|done| json!({ "undo": done.undo })),
            ),
            _ => answer(checkpoints::restore(&app, &terminal, &undo, true).map(|_| json!({}))),
        };
        reply["t"] = json!(t);
        if !req_id.is_null() {
            reply["reqId"] = req_id;
        }
        let _ = out.try_send(reply.to_string());
    });
}

fn answer(result: Result<Value, String>) -> Value {
    match result {
        Ok(mut done) => {
            done["ok"] = json!(true);
            done
        }
        Err(e) => {
            let conflict = e == checkpoints::CHANGED_SINCE;
            let mut failed = json!({ "ok": false, "error": e });
            if conflict {
                failed["conflict"] = json!(true);
            }
            failed
        }
    }
}
