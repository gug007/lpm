//! `lpm focus`: puts one terminal tab on screen, as the phone's Show on
//! <computer> does (remote/open_tab.rs). The window that owns the tabs finds it
//! by id or by its name in the strip (revealRequest.ts) and says which window
//! holds it; the main window comes forward after, unless asked not to.
//!
//!   reveal_terminal --request-hex=JSON  → {ok, result, tab, name, window | tabs}
//!
//! Local socket only: not in socketsrv's remote_allowed list.
use crate::pty::PtyState;
use crate::status::StatusStore;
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
        .filter(|a| !a.tab.trim().is_empty())
    else {
        return "ERROR: usage: reveal_terminal --request-hex=<JSON>".into();
    };
    if crate::sys::headless() || app.get_webview_window("main").is_none() {
        return format!("ERROR: open the lpm app on your {MACHINE} to show a tab");
    }
    let ptys = app.state::<PtyState>();
    let Some((project, tab, live)) = target(
        &ask,
        |id| store.current_pane(id),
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

/// The project to look in, the id or name to look for, and whether it is a
/// live terminal's id. A live tab's id says where it is, so it needs no project
/// unless one was asked for.
fn target(
    ask: &Ask,
    current: impl Fn(&str) -> String,
    home: impl Fn(&str) -> Option<String>,
) -> Option<(String, String, bool)> {
    let wanted = ask.tab.trim();
    let id = current(wanted);
    match home(&id) {
        Some(project) if !ask.named || project == ask.project => Some((project, id, true)),
        _ if ask.project.is_empty() => None,
        _ => Some((ask.project.clone(), wanted.to_string(), false)),
    }
}

#[cfg(test)]
mod tests {
    use super::{target, Ask};

    fn ask(tab: &str, project: &str, named: bool) -> Ask {
        Ask {
            tab: tab.into(),
            project: project.into(),
            named,
            no_raise: false,
        }
    }

    fn home(id: &str) -> Option<String> {
        (id == "api-2").then(|| "api".to_string())
    }

    fn moved(id: &str) -> String {
        if id == "api-1" { "api-2" } else { id }.to_string()
    }

    #[test]
    fn a_live_id_is_found_wherever_it_is() {
        let got = target(&ask("api-1", "web", false), moved, home);
        assert_eq!(got, Some(("api".into(), "api-2".into(), true)));
    }

    #[test]
    fn a_named_project_must_hold_the_id() {
        let got = target(&ask("api-1", "web", true), moved, home);
        assert_eq!(got, Some(("web".into(), "api-1".into(), false)));
    }

    #[test]
    fn a_name_is_looked_for_in_the_project() {
        let got = target(&ask("Docs", "web", false), moved, home);
        assert_eq!(got, Some(("web".into(), "Docs".into(), false)));
        assert_eq!(target(&ask("Docs", "", false), moved, home), None);
    }
}
