//! `lpm focus`: puts one terminal tab on screen, as the phone's Show on
//! <computer> does (remote/open_tab.rs). The window that owns the tabs finds it
//! by id or by its name in the strip (revealRequest.ts) and says which window
//! holds it; the main window comes forward after, unless asked not to. With no
//! tab named, it is the agent that needs you most.
//!
//!   reveal_terminal --request-hex=JSON  → {ok, result, tab, name, window | tabs}
//!
//! Local socket only: not in socketsrv's remote_allowed list.
use crate::pty::PtyState;
use crate::status::{StatusEntry, StatusStore, STATUS_ERROR, STATUS_WAITING};
use crate::sys::MACHINE;
use serde::Deserialize;
use serde_json::json;
use tauri::{AppHandle, Manager};

const EVENT: &str = "reveal-tab-request";

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
struct Ask {
    /// A tab's id or its name.
    tab: String,
    project: String,
    /// `project` was asked for, rather than inferred.
    named: bool,
    no_raise: bool,
}

pub fn cmd_reveal_terminal(args: &[String], store: &StatusStore, app: &AppHandle) -> String {
    let (_, options) = crate::socketsrv::parse_options(args);
    let Some(ask) = options
        .get("request")
        .and_then(|r| serde_json::from_str::<Ask>(r).ok())
    else {
        return "ERROR: usage: reveal_terminal --request-hex=<JSON>".into();
    };
    if crate::sys::headless() || app.get_webview_window("main").is_none() {
        return format!("ERROR: open the lpm app on your {MACHINE} to show a tab");
    }
    let (wanted, project, named) = match ask.tab.trim() {
        "" => match neediest(
            store.agent_entries(),
            ask.named.then_some(ask.project.as_str()),
        ) {
            Some((project, pane)) => (pane, project, false),
            None => return json!({ "ok": false, "result": "noAgent" }).to_string(),
        },
        tab => (tab.to_string(), ask.project.clone(), ask.named),
    };
    let ptys = app.state::<PtyState>();
    let Some((project, tab, live)) = crate::tab_requests::tab_target(
        &wanted,
        store.current_pane(&wanted),
        &project,
        named,
        |id| crate::pty::project_of(&ptys, id),
    ) else {
        return json!({ "ok": false, "result": "noProject" }).to_string();
    };
    let request = json!({ "project": project, "tab": tab, "live": live, "raise": !ask.no_raise });
    match crate::tab_requests::ask(app, EVENT, request) {
        Some(mut answer) if answer.is_object() => {
            let shown = answer["ok"] == json!(true);
            if shown && !ask.no_raise && answer["window"] == json!("main") {
                crate::lifecycle::show_main(app);
            }
            answer["project"] = json!(project);
            answer.to_string()
        }
        _ => "ERROR: lpm's window didn't answer".into(),
    }
}

/// The agent that needs you most, in `within` or anywhere: the one waiting
/// longest, then the one in error longest, then the latest to report.
fn neediest(entries: Vec<(String, StatusEntry)>, within: Option<&str>) -> Option<(String, String)> {
    entries
        .into_iter()
        .filter(|(project, _)| within.is_none_or(|p| p == project))
        .min_by_key(|(_, e)| match e.value.as_str() {
            STATUS_WAITING => (0, e.timestamp),
            STATUS_ERROR => (1, e.timestamp),
            _ => (2, -e.timestamp),
        })
        .map(|(project, e)| (project, e.pane_id))
}

#[cfg(test)]
mod tests {
    use super::neediest;
    use crate::status::StatusEntry;

    fn at(project: &str, value: &str, pane: &str, timestamp: i64) -> (String, StatusEntry) {
        let entry = StatusEntry {
            value: value.into(),
            pane_id: pane.into(),
            timestamp,
            ..Default::default()
        };
        (project.into(), entry)
    }

    fn picked(project: &str, pane: &str) -> Option<(String, String)> {
        Some((project.into(), pane.into()))
    }

    #[test]
    fn the_agent_waiting_longest_comes_first() {
        let entries = vec![
            at("api", "Running", "a", 50),
            at("api", "Waiting", "b", 30),
            at("web", "Waiting", "c", 10),
            at("web", "Error", "d", 1),
        ];
        assert_eq!(neediest(entries, None), picked("web", "c"));
    }

    #[test]
    fn then_an_error_then_the_latest_report() {
        let error = vec![at("api", "Running", "a", 50), at("api", "Error", "d", 1)];
        assert_eq!(neediest(error, None), picked("api", "d"));
        let latest = vec![at("api", "Running", "a", 50), at("api", "Done", "b", 70)];
        assert_eq!(neediest(latest, None), picked("api", "b"));
    }

    #[test]
    fn a_project_asked_for_is_the_only_one_searched() {
        let entries = vec![at("api", "Running", "a", 5), at("web", "Waiting", "b", 9)];
        assert_eq!(neediest(entries.clone(), Some("api")), picked("api", "a"));
        assert_eq!(neediest(entries, Some("docs")), None);
    }
}
