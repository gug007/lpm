//! What this machine has that a phone's sentence is matched against: its
//! projects, the agents its window offers, open agent tabs and saved to-dos.
use super::{TalkAction, TalkAgent, TalkCan, TalkProject, TalkTab, TalkTodo};
use crate::gitbringrun::string_of;
use crate::rt::AppHandle;
use serde::Deserialize;
use serde_json::Value;
use tauri::Manager;

fn names_of(p: &Value, key: &str) -> Vec<Value> {
    p.get(key)
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default()
}

/// The agents the window reported, with the models and levels each offers.
pub(crate) fn offered_agents() -> Vec<TalkAgent> {
    crate::remote_agents::reported_agents()
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|a| TalkAgent::deserialize(a).ok())
        .filter(|a| !a.id.is_empty())
        .map(|mut a| {
            if a.label.is_empty() {
                a.label = a.id.clone();
            }
            a
        })
        .collect()
}

/// This machine's own projects, with their services and actions: what a
/// phone's sentence is matched against.
pub(crate) fn local_projects(app: &AppHandle) -> Vec<TalkProject> {
    let svc = app.state::<crate::services::ServiceState>();
    crate::config::list_projects(&svc.snapshot())
        .unwrap_or_default()
        .iter()
        .map(|p| TalkProject {
            name: string_of(p, "name"),
            label: string_of(p, "label"),
            parent: string_of(p, "parentName"),
            services: names_of(p, "allServices")
                .iter()
                .map(|s| string_of(s, "name"))
                .filter(|n| !n.is_empty())
                .collect(),
            actions: names_of(p, "actions")
                .iter()
                .map(|a| TalkAction {
                    name: string_of(a, "name"),
                    label: string_of(a, "label"),
                    cmd: string_of(a, "cmd"),
                    page: string_of(a, "type") == "app",
                })
                .filter(|a| !a.name.is_empty())
                .collect(),
        })
        .filter(|p| !p.name.is_empty())
        .collect()
}

/// The saved to-dos a sentence may ask to run (the ones waiting to be done),
/// when the asker can run them.
pub(crate) fn saved_todos(app: &AppHandle, can: TalkCan) -> Vec<TalkTodo> {
    if !can.todo {
        return Vec::new();
    }
    app.state::<crate::todos::TodoStore>()
        .waiting()
        .into_iter()
        .map(|t| TalkTodo {
            id: t.id,
            project: t.project,
            text: t.text,
        })
        .collect()
}

/// The open agent tabs of `projects`, as this machine's window last reported
/// them, each with the terminal it runs in.
pub(crate) fn open_tabs(app: &AppHandle, projects: &[TalkProject]) -> Vec<TalkTab> {
    let hub = app.state::<crate::remote::RemoteHub>();
    projects
        .iter()
        .flat_map(|p| {
            crate::remote::project_terminals(app, &hub, &p.name)
                .into_iter()
                .filter_map(|t| {
                    Some(TalkTab {
                        agent: t["cli"].as_str().filter(|c| !c.is_empty())?.to_string(),
                        key: t["tabKey"].as_str().filter(|k| !k.is_empty())?.to_string(),
                        label: t["label"].as_str().unwrap_or_default().to_string(),
                        terminal: t["id"].as_str().unwrap_or_default().to_string(),
                        project: p.name.clone(),
                    })
                })
                .collect::<Vec<_>>()
        })
        .collect()
}
