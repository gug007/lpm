//! To-dos (todos.rs) on the phone: the list kept in step on every phone as it
//! changes, and writing, ticking, ordering and running them from there. A run
//! hands the main window the plan Talk's Run would, so it starts the same way.
use super::{broadcast, has_clients, RemoteHub};
use crate::sys::MACHINE;
use crate::talkplan::{TalkCan, TalkKind, TalkPlan};
use crate::todos::{TodoStore, CHANGED_EVENT};
use crate::todos_model::{TodoChange, TodoStatus, GONE};
use serde_json::{json, Value};
use tauri::{AppHandle, Listener, Manager};

/// The phone may send `todos`, `todoAdd`, `todoUpdate`, `todoMove`,
/// `todoRemove` and `todoRun`.
pub(super) const FEATURE: &str = "todos";

/// `todoAdd` and `todoUpdate` take `nextOn`, the day a to-do waits for.
pub(super) const NEXT_ON_FEATURE: &str = "todosNextOn";

fn frame(snapshot: &Value) -> Value {
    json!({ "t": "todos", "rev": snapshot["rev"], "items": snapshot["items"] })
}

/// A phone changes a to-do's words, its project, its day, or whether it's
/// done; how a run stands is the Mac's to say.
fn change_of(v: &Value) -> Result<TodoChange, String> {
    let text = |k: &str| v.get(k).and_then(Value::as_str).map(str::to_string);
    let status = match v.get("status").and_then(Value::as_str) {
        None => None,
        Some("todo") => Some(TodoStatus::Todo),
        Some("done") => Some(TodoStatus::Done),
        Some(_) => return Err("A to-do can only be ticked or put back from the phone.".into()),
    };
    Ok(TodoChange {
        text: text("text"),
        project: text("project"),
        next_on: text("nextOn"),
        status,
        ..TodoChange::default()
    })
}

/// The plan Talk's Run would start for this to-do, with the agent and place
/// the phone picked. A copy made for it is named after it by the window.
fn run_plan(store: &TodoStore, v: &Value) -> Result<TalkPlan, String> {
    let field = |k: &str| {
        v.get(k)
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string()
    };
    let todo = store.find(&field("id")).ok_or(GONE)?;
    if todo.status != TodoStatus::Todo {
        return Err("That to-do has already been run.".into());
    }
    if todo.project.is_empty() {
        return Err("Pick a project for this to-do before running it.".into());
    }
    Ok(TalkPlan {
        kind: TalkKind::Agent,
        project: todo.project,
        place: crate::talkplan::place_of(&field("where")),
        agent: field("agent"),
        prompt: todo.text,
        todo: todo.id,
        ..TalkPlan::default()
    })
}

/// `v` names the to-do (`id`), the `agent` and `where` it runs.
pub(super) fn run(hub: &RemoteHub, app: &AppHandle, v: &Value) -> Result<(), String> {
    let store = app.state::<TodoStore>();
    if app.get_webview_window("main").is_none() {
        return Err(format!(
            "Open the lpm app on your {MACHINE} to run a to-do."
        ));
    }
    let plan = run_plan(&store, v)?;
    let ctx = super::talk::context(app, TalkCan::ALL);
    let plan = serde_json::to_value(&plan).map_err(|e| e.to_string())?;
    let plan = crate::talkplan::checked(&plan, &ctx, chrono::Utc::now().timestamp_millis())?;
    super::queue_run_action(hub, app, json!({ "talk": plan }));
    Ok(())
}

/// The reply to every verb: the whole list, and the error when a change was
/// refused.
pub(super) fn handle(hub: &RemoteHub, app: &AppHandle, t: &str, v: &Value) -> Value {
    let store = app.state::<TodoStore>();
    let field = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or_default();
    let anchor = |k: &str| v.get(k).and_then(Value::as_str).filter(|s| !s.is_empty());
    let result = match t {
        "todoAdd" => store
            .add(app, field("project"), field("text"), field("nextOn"))
            .map(drop),
        "todoUpdate" => change_of(v)
            .and_then(|c| store.update(app, field("id"), c))
            .map(drop),
        "todoMove" => store
            .move_to(app, field("id"), anchor("before"), anchor("after"))
            .map(drop),
        "todoRemove" => store.remove(app, field("id")),
        "todoRun" => run(hub, app, v),
        _ => Ok(()),
    };
    let snapshot = serde_json::to_value(store.snapshot()).unwrap_or_default();
    let mut reply = frame(&snapshot);
    reply["ok"] = json!(result.is_ok());
    if let Err(error) = result {
        reply["error"] = json!(error);
    }
    if let Some(req) = v.get("reqId").filter(|r| !r.is_null()) {
        reply["reqId"] = req.clone();
    }
    reply
}

/// Every phone with the app open hears each change, wherever it was made.
pub(super) fn install(hub: &RemoteHub, app: &AppHandle) {
    let h = hub.clone();
    app.listen(CHANGED_EVENT, move |e| {
        if !has_clients(&h) {
            return;
        }
        if let Ok(snapshot) = serde_json::from_str::<Value>(e.payload()) {
            broadcast(&h, frame(&snapshot));
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_list_frame_carries_its_rev_and_items() {
        let f = frame(&json!({ "rev": 4, "items": [{ "id": "a" }] }));
        assert_eq!(
            f,
            json!({ "t": "todos", "rev": 4, "items": [{ "id": "a" }] })
        );
    }

    #[test]
    fn a_phone_ticks_or_puts_back_but_never_sets_a_run() {
        let c = change_of(&json!({ "status": "done", "text": "New words" })).unwrap();
        assert_eq!(c.status, Some(TodoStatus::Done));
        assert_eq!(c.text.as_deref(), Some("New words"));
        assert!(c.tab.is_none() && c.agent.is_none() && c.next_on.is_none());
        let c = change_of(&json!({ "nextOn": "2026-12-29" })).unwrap();
        assert_eq!(c.next_on.as_deref(), Some("2026-12-29"));
        assert!(change_of(&json!({ "status": "running" })).is_err());
    }
}
