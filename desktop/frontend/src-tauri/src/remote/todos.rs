//! To-dos (todos.rs) on the phone: the list kept in step on every phone as it
//! changes, and writing, ticking, ordering and running them from there. A run
//! hands the main window the plan Talk's Run would, so it starts the same way.
use super::{broadcast, has_clients, todo_note, RemoteHub};
use crate::rt::AppHandle;
use crate::sys::MACHINE;
use crate::talkplan::{TalkCan, TalkKind, TalkPlan};
use crate::todos::{TodoStore, CHANGED_EVENT};
use crate::todos_model::{Todo, TodoChange, TodoStatus, GONE};
use serde_json::{json, Value};
use tauri::{Listener, Manager};

/// The phone may send `todos`, `todoAdd`, `todoUpdate`, `todoMove`,
/// `todoRemove` and `todoRun`.
pub(super) const FEATURE: &str = "todos";

/// `todoAdd` and `todoUpdate` take `nextOn`, the day a to-do waits for.
pub(super) const NEXT_ON_FEATURE: &str = "todosNextOn";

/// `todoRun` takes `tab`: the phone sent the to-do to that tab's agent itself.
pub(super) const RUN_IN_TAB_FEATURE: &str = "todoRunInTab";

/// `todoRun` takes `where: "tab"` with `tab`: the Mac puts the to-do in that
/// open tab's prompt box, to be read and sent there, or with `send` hands it
/// to the tab's agent.
pub(super) const RUN_OPEN_TAB_FEATURE: &str = "todoRunOpenTab";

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
fn field(v: &Value, k: &str) -> String {
    v.get(k)
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string()
}

/// The to-do `v` names, while it waits in a project to be run.
fn waiting(store: &TodoStore, v: &Value) -> Result<Todo, String> {
    let todo = store.find(&field(v, "id")).ok_or(GONE)?;
    if todo.status != TodoStatus::Todo {
        return Err("That to-do has already been run.".into());
    }
    if todo.project.is_empty() {
        return Err("Pick a project for this to-do before running it.".into());
    }
    Ok(todo)
}

/// A to-do the phone sent to the agent of tab `tab` itself: it shows Running
/// on that tab until the agent finishes, as one run from a desktop chat does. One
/// that waited in that tab's prompt box keeps its place, which can be a tab of
/// another project.
fn run_here(todo: &Todo, agent: &str, tab: &str) -> TodoChange {
    let waited = todo.tab.rsplit_once('|').is_some_and(|(_, id)| id == tab);
    let at = match waited {
        true => todo.tab.clone(),
        false => format!("{}|{tab}", todo.project),
    };
    TodoChange {
        status: Some(TodoStatus::Running),
        agent: Some(agent.to_string()),
        tab: Some(at),
        ..TodoChange::default()
    }
}

/// The id of the tab of `project` running an agent that `want` names among its
/// `terminals`: by its id, else by its name as the tab strip shows it, exactly
/// before ignoring case, as `lpm send` finds one. A name several tabs share is
/// refused with their ids.
fn agent_tab(terminals: &[Value], want: &str, project: &str) -> Result<String, String> {
    let agents: Vec<(String, String)> = terminals
        .iter()
        .filter(|t| !field(t, "cli").is_empty() && t.get("agentEnded") != Some(&json!(true)))
        .map(|t| (field(t, "id"), field(t, "label")))
        .collect();
    let name = want.trim();
    let named = |same: &dyn Fn(&str) -> bool| -> Vec<&(String, String)> {
        agents.iter().filter(|(_, label)| same(label)).collect()
    };
    let mut found: Vec<_> = agents.iter().filter(|(id, _)| id == name).collect();
    if found.is_empty() {
        found = named(&|label| label == name);
    }
    if found.is_empty() {
        found = named(&|label| label.to_lowercase() == name.to_lowercase());
    }
    match found[..] {
        [(id, _)] => Ok(id.clone()),
        [] => Err(format!(
            "No agent tab called \"{want}\" is open in {project}."
        )),
        _ => {
            let tabs: Vec<String> = found
                .iter()
                .map(|(id, label)| format!("  {id}  {label}"))
                .collect();
            Err(format!(
                "\"{want}\" is ambiguous — name one by its id:\n{}",
                tabs.join("\n")
            ))
        }
    }
}

/// What the main window is asked to do with a to-do for an open tab: put it
/// in the tab's prompt box, where sending it runs it, or send it there now.
fn open_tab_request(todo: &Todo, tab: &str, send: bool) -> Value {
    json!({ "todoTab": { "id": todo.id, "project": todo.project, "tab": tab, "send": send } })
}

fn main_window(app: &AppHandle) -> Result<(), String> {
    match app.get_window("main") {
        Some(_) => Ok(()),
        None => Err(format!(
            "Open the lpm app on your {MACHINE} to run a to-do."
        )),
    }
}

fn run_in_open_tab(
    hub: &RemoteHub,
    app: &AppHandle,
    store: &TodoStore,
    v: &Value,
) -> Result<(), String> {
    let todo = waiting(store, v)?;
    main_window(app)?;
    let want = field(v, "tab");
    let terminals = super::project_terminals(app, hub, &todo.project);
    let tab = agent_tab(&terminals, &want, &todo.project)?;
    let send = v.get("send").and_then(Value::as_bool).unwrap_or(false);
    super::queue_run_action(hub, app, open_tab_request(&todo, &tab, send));
    Ok(())
}

fn run_plan(store: &TodoStore, v: &Value) -> Result<TalkPlan, String> {
    let field = |k: &str| field(v, k);
    let todo = waiting(store, v)?;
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

/// `v` names the to-do (`id`), the `agent` and `where` it runs, the open `tab`
/// to put it in (`where` "tab"), or the `tab` the phone already sent it to.
pub(super) fn run(hub: &RemoteHub, app: &AppHandle, v: &Value) -> Result<(), String> {
    let store = app.state::<TodoStore>();
    if field(v, "where") == "tab" {
        return run_in_open_tab(hub, app, &store, v);
    }
    if let Some(tab) = v
        .get("tab")
        .and_then(Value::as_str)
        .filter(|t| !t.is_empty())
    {
        let todo = waiting(&store, v)?;
        let change = run_here(&todo, &field(v, "agent"), tab);
        return store.update(app, &todo.id, change).map(drop);
    }
    main_window(app)?;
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
        "todoAdd" => todo_note::with_pictures(field("text"), v, |hash, mime| {
            todo_note::write_picture(&app.state(), field("project"), hash, mime)
        })
        .and_then(|text| store.add(app, field("project"), &text, field("nextOn")))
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

    fn open_tabs() -> Vec<Value> {
        vec![
            json!({ "id": "shop-1", "label": "Terminal", "cli": "" }),
            json!({ "id": "shop-2", "label": "Claude", "cli": "claude" }),
            json!({ "id": "shop-3", "label": "Claude", "cli": "claude" }),
            json!({ "id": "shop-4", "label": "Fix the cart", "cli": "codex" }),
            json!({ "id": "shop-5", "label": "Gemini", "cli": "gemini", "agentEnded": true }),
            json!({ "id": "shop-6", "label": "fix the cart", "cli": "claude" }),
            json!({ "id": "shop-7", "label": "Codex", "cli": "codex" }),
        ]
    }

    #[test]
    fn an_open_tab_is_found_by_its_id_or_its_name_among_agent_tabs() {
        let find = |want: &str| agent_tab(&open_tabs(), want, "shop").ok();
        assert_eq!(find("shop-3").as_deref(), Some("shop-3"));
        assert_eq!(find(" CODEX ").as_deref(), Some("shop-7"));
        assert_eq!(find("Fix the cart").as_deref(), Some("shop-4"));
        assert_eq!(find("fix the cart").as_deref(), Some("shop-6"));
        for want in ["Terminal", "shop-1", "shop-5", "gemini", ""] {
            assert_eq!(
                agent_tab(&open_tabs(), want, "shop"),
                Err(format!("No agent tab called \"{want}\" is open in shop."))
            );
        }
    }

    #[test]
    fn a_name_several_tabs_share_is_refused_with_their_ids() {
        assert_eq!(
            agent_tab(&open_tabs(), "claude", "shop"),
            Err(
                "\"claude\" is ambiguous — name one by its id:\n  shop-2  Claude\n  shop-3  Claude"
                    .into()
            )
        );
        assert!(agent_tab(&open_tabs(), "FIX THE CART", "shop").is_err());
    }

    #[test]
    fn a_to_do_for_an_open_tab_waits_there_unless_asked_to_send() {
        let todo = crate::todos_model::new_todo("a".into(), "shop", "Fix the cart", 1).unwrap();
        assert_eq!(
            open_tab_request(&todo, "shop-3", false),
            json!({ "todoTab": { "id": "a", "project": "shop", "tab": "shop-3", "send": false } })
        );
    }

    #[test]
    fn a_run_in_a_tab_marks_it_running_on_that_tab() {
        let todo = crate::todos_model::new_todo("a".into(), "shop", "Fix the cart", 1).unwrap();
        let c = run_here(&todo, "claude", "shop-3");
        assert_eq!(c.status, Some(TodoStatus::Running));
        assert_eq!(c.agent.as_deref(), Some("claude"));
        assert_eq!(c.tab.as_deref(), Some("shop|shop-3"));
    }

    #[test]
    fn a_to_do_sent_from_the_tab_it_waited_in_runs_there() {
        let mut todo = crate::todos_model::new_todo("a".into(), "shop", "Fix the cart", 1).unwrap();
        todo.tab = "blog|blog-2".into();
        let at = |tab: &str| run_here(&todo, "claude", tab).tab;
        assert_eq!(at("blog-2").as_deref(), Some("blog|blog-2"));
        assert_eq!(at("shop-3").as_deref(), Some("shop|shop-3"));
    }
}
