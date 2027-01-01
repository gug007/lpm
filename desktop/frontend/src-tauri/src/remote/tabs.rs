//! Keeps every remote view of a project's tabs in step with the desktop: phones
//! hear the list again whenever it changes, and a project the desktop hasn't
//! shown since it started has its saved tabs restored when a phone or a paired
//! Mac asks for them, instead of reading as a project with no terminals.
use super::{broadcast, has_clients, project_terminals, RemoteHub, TERMINALS_CHANGED_EVENT};
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};
use tauri::{Emitter, Listener, Manager};

/// Asks the main window to restore a project's saved tabs without putting it on
/// screen.
pub const RESTORE_EVENT: &str = "remote-restore-project";

/// How long a phone's first look at an unopened project waits for its tabs to
/// come back, so it doesn't flash "No Terminals" first.
const RESTORE_WAIT: Duration = Duration::from_secs(6);
const RESTORE_POLL: Duration = Duration::from_millis(100);

pub(super) fn install(hub: &RemoteHub, app: &AppHandle) {
    let h = hub.clone();
    let a = app.clone();
    app.listen(TERMINALS_CHANGED_EVENT, move |e| {
        let project = serde_json::from_str::<String>(e.payload()).unwrap_or_default();
        // A Mac lists another Mac's project under a marked name only it knows.
        if !project.is_empty() && crate::gitbring::unmark(&project) == project {
            tell_phones(&a, &h, &project);
        }
    });
}

fn tell_phones(app: &AppHandle, hub: &RemoteHub, project: &str) {
    let quitting = hub.inner.quitting.load(std::sync::atomic::Ordering::SeqCst);
    // Mid-restore the list is empty on purpose; the reply waiting on the
    // restore carries the real one.
    if quitting || !has_clients(hub) || awaiting_restore(hub, project) {
        return;
    }
    broadcast(hub, terminals_frame(app, hub, project));
}

/// How long a command runs before phones are told, so a quick `ls` is told once, done.
const COMMAND_SETTLE: Duration = Duration::from_millis(700);

/// A command started or ended in one of the project's tabs, for its row on a phone.
pub(crate) fn command_changed(app: &AppHandle, project: &str) {
    static SETTLING: LazyLock<Mutex<HashSet<String>>> = LazyLock::new(Mutex::default);
    let phones = app
        .try_state::<RemoteHub>()
        .is_some_and(|hub| has_clients(&hub));
    if !phones || !SETTLING.lock().unwrap().insert(project.to_string()) {
        return;
    }
    let (app, project) = (app.clone(), project.to_string());
    std::thread::spawn(move || {
        std::thread::sleep(COMMAND_SETTLE);
        SETTLING.lock().unwrap().remove(&project);
        tell_phones(&app, &app.state::<RemoteHub>(), &project);
    });
}

pub(super) fn terminals_frame(app: &AppHandle, hub: &RemoteHub, project: &str) -> Value {
    json!({ "t": "terminals", "project": project, "terminals": project_terminals(app, hub, project) })
}

/// Puts on each agent's status what its tab is called, for a phone listing a
/// project whose terminals it hasn't fetched.
pub(crate) fn name_agent_tabs(project: &mut Value, name_of: impl Fn(&str) -> Option<String>) {
    for list in ["statusEntries", "seenEntries"] {
        if let Some(entries) = project.get_mut(list).and_then(Value::as_array_mut) {
            name_tabs(entries, &name_of);
        }
    }
}

pub(crate) fn name_tabs(entries: &mut [Value], name_of: impl Fn(&str) -> Option<String>) {
    for entry in entries {
        let pane = entry.get("paneID").and_then(Value::as_str);
        if let Some(name) = pane.and_then(&name_of) {
            entry["tab"] = json!(name);
        }
    }
}

/// Adds the conversation each terminal's tab runs, as the desktop reported it,
/// for a paired Mac. One that opened the project after the agent started never
/// heard it say, and without it the tab there is a plain terminal: no model
/// picker, nothing to resume or fork.
pub(super) fn with_agent_sessions(hub: &RemoteHub, terminals: &mut [Value]) {
    let sessions = hub.inner.agent_sessions.lock().unwrap();
    for t in terminals {
        let Some(session) = t["id"].as_str().and_then(|id| sessions.get(id)) else {
            continue;
        };
        let session = json!({ "provider": session.provider, "sessionId": session.session_id });
        if let Some(m) = t.as_object_mut() {
            m.insert("agentSession".into(), session);
        }
    }
}

/// Records the agent a reported tab runs, and forgets one that exited back to
/// the shell: a prompt sent for it would go to the shell.
pub(super) fn note_agent(clis: &mut HashMap<String, String>, id: &str, item: &Value) {
    match item.get("cli").and_then(Value::as_str).unwrap_or("") {
        "" => clis.remove(id),
        cli => clis.insert(id.to_string(), cli.to_string()),
    };
}

/// Records the project action each reported tab was opened by.
pub(super) fn note_actions(hub: &RemoteHub, labels: &[Value]) {
    let mut actions = hub.inner.tab_actions.lock().unwrap();
    for item in labels {
        let text = |key: &str| item.get(key).and_then(Value::as_str).unwrap_or("");
        match (text("id"), text("action")) {
            ("", _) => continue,
            (id, "") => actions.remove(id),
            (id, action) => actions.insert(id.to_string(), action.to_string()),
        };
    }
}

/// Records the tab list the frontend just reported and says whether anything a
/// remote shows — which tabs, their order, names, agents and whether they quit, actions, pins, icons,
/// menu, a close that waits for an agent, a move to another Claude account or where forks split
/// off — changed.
pub(super) fn note_tree(
    hub: &RemoteHub,
    project: &str,
    ids: Vec<String>,
    labels: &[Value],
) -> bool {
    let sig: Vec<Value> = labels
        .iter()
        .filter(|item| {
            item.get("id")
                .and_then(Value::as_str)
                .is_some_and(|id| !id.is_empty())
        })
        .map(|item| {
            json!([
                item.get("id"),
                item.get("label"),
                item.get("cli"),
                item.get("agentEnded"),
                item.get("action"),
                item.get("pinned"),
                item.get("emoji"),
                item.get("canFork"),
                item.get("canForkCopy"),
                item.get("canContinueIn"),
                item.get("canTitle"),
                item.get("closesWhenDone"),
                item.get("canSwitchAccount"),
                item.get("switchingTo"),
                item.get("switchedFrom"),
                item.get("forks"),
                item.get("fork")
            ])
        })
        .collect();
    let sig = Value::Array(sig).to_string();
    hub.inner
        .tree_ids
        .lock()
        .unwrap()
        .insert(project.to_string(), ids);
    hub.inner
        .tree_sigs
        .lock()
        .unwrap()
        .insert(project.to_string(), sig.clone())
        != Some(sig)
}

/// Starts restoring `project`'s saved tabs when the desktop hasn't reported any
/// this run, once per project, and says whether it did — the caller then knows
/// the list it would answer with is about to change. Only the main window
/// restores tabs, so without one nothing is asked.
pub(crate) fn wake(app: &AppHandle, hub: &RemoteHub, project: &str) -> bool {
    if project.is_empty()
        || crate::gitbring::unmark(project) != project
        || app.get_window("main").is_none()
    {
        return false;
    }
    let shown = hub.inner.tree_ids.lock().unwrap().contains_key(project);
    if shown || hub.inner.woken.lock().unwrap().contains(project) {
        return false;
    }
    if !has_saved_tabs(&crate::commands_real::load_terminals(), project) {
        return false;
    }
    hub.inner.woken.lock().unwrap().insert(project.to_string())
        && app.emit(RESTORE_EVENT, project).is_ok()
}

/// The project's saved tabs are coming back for a remote and the desktop hasn't
/// reported them yet. Its live terminals then are the restore's own, some of
/// them about to be replaced, so none of them is listed until it reports.
pub(super) fn restoring(hub: &RemoteHub, project: &str) -> bool {
    hub.inner.woken.lock().unwrap().contains(project)
}

/// Projects a remote asked about that the main window hasn't restored yet. It
/// takes them when it mounts: a wake-up sent before its listener was up (a phone
/// reconnecting the moment lpm starts) is otherwise lost.
#[tauri::command]
pub fn remote_take_restore_requests(hub: tauri::State<'_, RemoteHub>) -> Vec<String> {
    let woken = hub.inner.woken.lock().unwrap().clone();
    let shown = hub.inner.tree_ids.lock().unwrap();
    woken
        .into_iter()
        .filter(|p| !shown.contains_key(p))
        .collect()
}

/// A restore `wake` started is still under way.
pub(super) fn awaiting_restore(hub: &RemoteHub, project: &str) -> bool {
    let shown = hub.inner.tree_ids.lock().unwrap().contains_key(project);
    !shown && restoring(hub, project)
}

/// Blocks until the desktop has reported `project`'s tabs, or the wait runs out.
pub(super) fn await_tree(hub: &RemoteHub, project: &str) {
    let deadline = Instant::now() + RESTORE_WAIT;
    while Instant::now() < deadline {
        if hub.inner.tree_ids.lock().unwrap().contains_key(project) {
            return;
        }
        std::thread::sleep(RESTORE_POLL);
    }
}

fn has_saved_tabs(saved: &Value, project: &str) -> bool {
    let entry = &saved["projects"][project];
    leaf_has_tabs(&entry["panes"]) || entry["terminals"].as_array().is_some_and(|t| !t.is_empty())
}

fn leaf_has_tabs(node: &Value) -> bool {
    match node["kind"].as_str() {
        Some("leaf") => node["tabs"].as_array().is_some_and(|t| !t.is_empty()),
        Some("split") => leaf_has_tabs(&node["a"]) || leaf_has_tabs(&node["b"]),
        _ => false,
    }
}

/// A tab op another Mac asks this one to run on its own tab tree — the relay a
/// phone's rename, pin or reorder takes, and a paired Mac's restart of an ended
/// terminal or move of a Claude tab to another `account` of this machine's —
/// so the host stays the one place a project's tabs are named, ordered and run.
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn terminal_tab_op(
    app: AppHandle,
    project_name: String,
    op: String,
    id: Option<String>,
    label: Option<String>,
    emoji: Option<String>,
    order: Option<Vec<String>>,
    account: Option<String>,
) -> Result<(), String> {
    if !matches!(
        op.as_str(),
        "rename" | "pin" | "reorder" | "title" | "restart" | "account" | "move"
    ) {
        return Err(format!("unknown tab op {op:?}"));
    }
    if op == "account" && account.as_deref().unwrap_or("").is_empty() {
        return Err("no Claude account given".into());
    }
    if op == "move" && label.as_deref().unwrap_or("").is_empty() {
        return Err("no project to move the tab to".into());
    }
    app.emit(
        "remote-terminal-op",
        json!({
            "project": project_name,
            "op": op,
            "id": id.unwrap_or_default(),
            "label": label.unwrap_or_default(),
            "emoji": emoji,
            "order": order.unwrap_or_default(),
            "account": account,
        }),
    )
    .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saved_tabs_found_in_any_leaf() {
        let saved = json!({ "projects": {
            "split": { "panes": { "kind": "split",
                "a": { "kind": "leaf", "tabs": [] },
                "b": { "kind": "leaf", "tabs": [{ "label": "Terminal 1" }] } } },
            "empty": { "panes": { "kind": "leaf", "tabs": [] } },
            "legacy": { "terminals": [{ "label": "old" }] },
        }});
        assert!(has_saved_tabs(&saved, "split"));
        assert!(has_saved_tabs(&saved, "legacy"));
        assert!(!has_saved_tabs(&saved, "empty"));
        assert!(!has_saved_tabs(&saved, "missing"));
    }

    #[test]
    fn listed_terminals_carry_their_agent_session() {
        let hub = RemoteHub::default();
        hub.inner.agent_sessions.lock().unwrap().insert(
            "p-1".into(),
            crate::remote_answers::AgentSession {
                provider: "claude".into(),
                session_id: "s-1".into(),
            },
        );
        let mut terminals = vec![json!({ "id": "p-1" }), json!({ "id": "p-2" })];
        with_agent_sessions(&hub, &mut terminals);
        assert_eq!(
            terminals[0]["agentSession"],
            json!({ "provider": "claude", "sessionId": "s-1" })
        );
        assert!(terminals[1].get("agentSession").is_none());
    }

    #[test]
    fn an_agent_carries_its_tabs_name_once_it_is_known() {
        let mut project = json!({
            "statusEntries": [{ "paneID": "api-1" }, { "paneID": "api-2" }, {}],
            "seenEntries": [{ "paneID": "api-1" }],
        });
        name_agent_tabs(&mut project, |pane| {
            (pane == "api-1").then(|| "Fix login".to_string())
        });
        assert_eq!(
            project,
            json!({
                "statusEntries": [{ "paneID": "api-1", "tab": "Fix login" }, { "paneID": "api-2" }, {}],
                "seenEntries": [{ "paneID": "api-1", "tab": "Fix login" }],
            })
        );
    }

    #[test]
    fn a_rename_or_pin_counts_as_a_change() {
        let hub = RemoteHub::default();
        let tab =
            |label: &str, pinned: bool| json!({ "id": "p-1", "label": label, "pinned": pinned });
        let ids = || vec!["p-1".to_string()];
        assert!(note_tree(&hub, "p", ids(), &[tab("a", false)]));
        assert!(!note_tree(&hub, "p", ids(), &[tab("a", false)]));
        assert!(note_tree(&hub, "p", ids(), &[tab("b", false)]));
        assert!(note_tree(&hub, "p", ids(), &[tab("b", true)]));
        assert!(note_tree(&hub, "p", vec![], &[]));
    }

    #[test]
    fn an_agent_started_in_or_exited_from_a_shell_counts_as_a_change() {
        let hub = RemoteHub::default();
        let tab = |cli: &str| json!({ "id": "p-1", "label": "Terminal 1", "cli": cli });
        let ids = || vec!["p-1".to_string()];
        assert!(note_tree(&hub, "p", ids(), &[tab("")]));
        assert!(note_tree(&hub, "p", ids(), &[tab("codex")]));
        assert!(!note_tree(&hub, "p", ids(), &[tab("codex")]));
        assert!(note_tree(&hub, "p", ids(), &[tab("")]));
    }

    #[test]
    fn a_tab_is_no_agents_once_its_agent_exits() {
        let mut clis = HashMap::new();
        note_agent(&mut clis, "p-1", &json!({ "cli": "codex" }));
        note_agent(&mut clis, "p-2", &json!({ "cli": "claude" }));
        assert_eq!(clis.get("p-1").map(String::as_str), Some("codex"));
        note_agent(&mut clis, "p-1", &json!({ "cli": "" }));
        assert!(!clis.contains_key("p-1"));
        assert!(clis.contains_key("p-2"));
    }

    #[test]
    fn an_agent_that_quit_or_came_back_counts_as_a_change() {
        let hub = RemoteHub::default();
        let ids = || vec!["p-1".to_string()];
        let tab = |ended: bool| json!({ "id": "p-1", "cli": "claude", "agentEnded": ended });
        assert!(note_tree(&hub, "p", ids(), &[tab(false)]));
        assert!(note_tree(&hub, "p", ids(), &[tab(true)]));
        assert!(!note_tree(&hub, "p", ids(), &[tab(true)]));
        assert!(note_tree(&hub, "p", ids(), &[tab(false)]));
    }

    #[test]
    fn a_tab_names_the_action_that_opened_it_until_it_runs_another() {
        let hub = RemoteHub::default();
        let tab = |action: &str| json!({ "id": "p-1", "label": "Review", "action": action });
        let named = || hub.inner.tab_actions.lock().unwrap().get("p-1").cloned();
        note_actions(&hub, &[tab("review"), json!({ "id": "" })]);
        assert_eq!(named().as_deref(), Some("review"));
        note_actions(&hub, &[tab("")]);
        assert_eq!(named(), None);
        let ids = || vec!["p-1".to_string()];
        assert!(note_tree(&hub, "p", ids(), &[tab("")]));
        assert!(note_tree(&hub, "p", ids(), &[tab("review")]));
    }

    #[test]
    fn a_fork_made_or_closed_counts_as_a_change() {
        let hub = RemoteHub::default();
        let ids = || vec!["p-1".to_string()];
        let plain = json!({ "id": "p-1", "label": "Claude" });
        let forked = json!({ "id": "p-1", "label": "Claude",
            "forks": [{ "id": "p-2", "kind": "into", "label": "Claude · fork", "at": 1, "tab": "p-2" }] });
        assert!(note_tree(&hub, "p", ids(), &[plain.clone()]));
        assert!(note_tree(&hub, "p", ids(), &[forked.clone()]));
        assert!(!note_tree(&hub, "p", ids(), &[forked]));
        assert!(note_tree(&hub, "p", ids(), &[plain]));
    }
}
