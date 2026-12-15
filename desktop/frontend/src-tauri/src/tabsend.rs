//! `lpm send`: hands a prompt to an open agent tab through the phone's own
//! queuePrompt path (remote/queued.rs). The window that owns the tabs finds it
//! by id or by its name in the strip (sendRequest.ts); the prompt then waits in
//! Send later and goes out at once, or when the agent's turn ends.
//!
//!   send_prompt --request-hex=JSON  → {ok, result, tab, name, project, id | tabs}
//!
//! Local socket only: not in socketsrv's remote_allowed list.
use crate::pty::PtyState;
use crate::rt::AppHandle;
use crate::send_later_model::{NewPrompt, ScheduledPrompt};
use crate::status::StatusStore;
use serde::Deserialize;
use serde_json::{json, Value};
use tauri::Manager;

const EVENT: &str = "send-tab-request";

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
struct Ask {
    /// A tab's id or its name.
    tab: String,
    project: String,
    /// `project` was asked for, rather than inferred.
    named: bool,
    text: String,
    /// Send now instead of waiting for the agent to be free.
    now: bool,
}

pub fn cmd_send_prompt(args: &[String], store: &StatusStore, app: &AppHandle) -> String {
    let (_, options) = crate::socketsrv::parse_options(args);
    let Some(ask) = options
        .get("request")
        .and_then(|r| serde_json::from_str::<Ask>(r).ok())
    else {
        return "ERROR: usage: send_prompt --request-hex=<JSON>".into();
    };
    if ask.text.trim().is_empty() {
        return json!({ "ok": false, "result": "blank" }).to_string();
    }
    if let Some(error) = crate::tab_requests::no_window(app, "send to a tab") {
        return error;
    }
    let wanted = ask.tab.trim();
    let ptys = app.state::<PtyState>();
    let Some((project, tab, live)) = crate::tab_requests::tab_target(
        wanted,
        store.current_pane(wanted),
        &ask.project,
        ask.named,
        |id| crate::pty::project_of(&ptys, id),
    ) else {
        return json!({ "ok": false, "result": "noProject" }).to_string();
    };
    let request = json!({ "project": project, "tab": tab, "live": live });
    let Some(mut answer) = crate::tab_requests::ask(app, EVENT, request).filter(Value::is_object)
    else {
        return "ERROR: lpm's window didn't answer".into();
    };
    answer["project"] = json!(project);
    if answer["result"] == json!("found") {
        let held = crate::remote::queued::hold(app, prompt(&project, &answer, &ask.text));
        answer = sent(answer, held.map(|item| went_in(app, item, ask.now)));
    }
    answer.to_string()
}

/// The prompt for the tab the window found, queued as the phone queues one.
fn prompt(project: &str, found: &Value, text: &str) -> NewPrompt {
    let field = |k: &str| found[k].as_str().unwrap_or_default().to_string();
    crate::remote::queued::done_prompt(project, field("key"), field("name"), field("agent"), text)
}

/// With `--now` the held prompt is sent at once; without, it waits its turn.
fn went_in(app: &AppHandle, item: ScheduledPrompt, now: bool) -> (&'static str, String) {
    let result = match now {
        true => crate::remote::queued::send_now(app, &item),
        false => "queued",
    };
    (result, item.id)
}

fn sent(mut answer: Value, held: Result<(&str, String), String>) -> Value {
    if let Some(map) = answer.as_object_mut() {
        map.remove("key");
        map.remove("agent");
    }
    match held {
        Ok((result, id)) => {
            answer["result"] = json!(result);
            answer["id"] = json!(id);
        }
        Err(error) => {
            answer["ok"] = json!(false);
            answer["result"] = json!("refused");
            answer["error"] = json!(error);
        }
    }
    answer
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::send_later_model::KIND_DONE;

    fn found() -> Value {
        json!({ "ok": true, "result": "found", "tab": "t2", "name": "Builder",
            "key": "k-2", "agent": "claude", "project": "api" })
    }

    #[test]
    fn the_prompt_goes_to_the_tabs_lasting_key_as_a_done_prompt() {
        let p = prompt("api", &found(), "run the tests");
        assert_eq!(
            (
                p.project_name.as_str(),
                p.history_key.as_str(),
                p.terminal_label.as_str()
            ),
            ("api", "k-2", "Builder")
        );
        assert_eq!((p.agent.as_str(), p.kind.as_str()), ("claude", KIND_DONE));
        assert_eq!(p.text, "run the tests");
    }

    #[test]
    fn says_whether_the_prompt_was_queued() {
        let ok = sent(found(), Ok(("queued", "p-1".into())));
        assert_eq!(
            (ok["result"].as_str(), ok["id"].as_str()),
            (Some("queued"), Some("p-1"))
        );
        assert!(ok.get("key").is_none() && ok.get("agent").is_none());
        let no = sent(found(), Err("another lpm sends".into()));
        assert_eq!(no["ok"], json!(false));
        assert_eq!(no["result"], json!("refused"));
        assert_eq!(no["error"], json!("another lpm sends"));
    }

    #[test]
    fn now_says_where_the_held_prompt_went() {
        let ok = sent(found(), Ok(("sent", "p-1".into())));
        assert_eq!(
            (ok["result"].as_str(), ok["id"].as_str()),
            (Some("sent"), Some("p-1"))
        );
    }

    #[test]
    fn an_ask_without_now_waits_for_the_agent() {
        let ask: Ask = serde_json::from_str(r#"{"tab":"t2","text":"hi"}"#).unwrap();
        assert!(!ask.now);
        let ask: Ask = serde_json::from_str(r#"{"tab":"t2","text":"hi","now":true}"#).unwrap();
        assert!(ask.now);
    }
}
