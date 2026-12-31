//! `lpm when-done`: an agent asks for a prompt to come back to its own tab once
//! other tabs' agents finish their turns, so it can end its turn instead of
//! waiting in it. The window that owns the tabs queues it in Send later
//! (sendLater/whenDoneRequest.ts) and says what it did.
use crate::pty::PtyState;
use crate::rt::AppHandle;
use crate::status::StatusStore;
use serde::Deserialize;
use serde_json::json;
use tauri::Manager;

const EVENT: &str = "when-done-request";

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
struct Ask {
    /// The tab to wait on: its id or its name.
    tab: String,
    /// `tab` split at its commas, when it has any: several tabs to wait on.
    tabs: Vec<String>,
    /// The project to find a name in; the asking tab's own when not named.
    project: String,
    named: bool,
    /// The tab the command runs in.
    pane: String,
    text: String,
}

pub fn cmd_when_done(args: &[String], store: &StatusStore, app: &AppHandle) -> String {
    let (_, options) = crate::socketsrv::parse_options(args);
    let Some(ask) = options
        .get("request")
        .and_then(|r| serde_json::from_str::<Ask>(r).ok())
    else {
        return "ERROR: usage: when_done --request-hex=<JSON>".into();
    };
    if let Some(error) = crate::tab_requests::no_window(app, "queue prompts") {
        return error;
    }
    let own = store.current_pane(&ask.pane);
    if own.is_empty() {
        return json!({ "ok": false, "result": "notInTab" }).to_string();
    }
    let ptys = app.state::<PtyState>();
    let project = if ask.named {
        ask.project.clone()
    } else {
        crate::pty::project_of(&ptys, &own).unwrap_or(ask.project.clone())
    };
    let request = json!({
        "own": own,
        "tab": store.current_pane(ask.tab.trim()),
        "tabs": ask.tabs.iter().map(|tab| store.current_pane(tab.trim())).collect::<Vec<_>>(),
        "project": project,
        "text": ask.text,
        "starting": crate::tab_close::starting_tabs(),
    });
    match crate::tab_requests::ask(app, EVENT, request) {
        Some(answer) if answer.is_object() => answer.to_string(),
        _ => "ERROR: lpm's window didn't answer; nothing was queued".into(),
    }
}
