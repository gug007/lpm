//! `lpm when-done <tab> <prompt>` — queue a prompt for the tab this runs in,
//! sent once another tab's agent finishes its turn. The running app keeps it in
//! Send later, so the agent asking can end its turn instead of waiting in it.

use crate::config::{self, Ctx};
use crate::control;
use crate::error::{resolve_status_target, RunError};
use crate::statussock::hex_encode;
use crate::tabreply::{self, Tab};
use crate::util::print_json;
use serde::Deserialize;
use serde_json::json;

pub struct Args<'a> {
    pub tab: &'a str,
    pub prompt: &'a str,
    pub project: Option<&'a str>,
    pub json: bool,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Reply {
    ok: bool,
    result: String,
    name: String,
    project: String,
    error: String,
    tabs: Vec<Tab>,
}

pub fn run(ctx: &Ctx, args: &Args) -> Result<(), RunError> {
    let tab = args.tab.trim();
    let prompt = args.prompt.trim();
    if tab.is_empty() || prompt.is_empty() {
        return Err(RunError::NotFound(
            "usage: lpm when-done <tab> <prompt> — the tab's id, as `lpm status` prints it, or its name in the tab strip"
                .into(),
        ));
    }
    let pane = std::env::var("LPM_PANE_ID").unwrap_or_default();
    if pane.is_empty() {
        return Err(RunError::NotFound(NOT_IN_TAB.into()));
    }
    control::require_app(ctx)?;
    let project = match args.project {
        Some(name) => resolve_status_target(ctx, Some(name))?,
        None => std::env::var("LPM_PROJECT_NAME").unwrap_or_default(),
    };
    let request = json!({
        "tab": tab,
        "project": project,
        "named": args.project.is_some(),
        "pane": pane,
        "text": prompt,
    });
    let line = format!("when_done --request-hex={}", hex_encode(&request.to_string()));
    let reply = control::parse_json(&control::send_within(ctx, &line, control::SSH_REPLY)?)?;
    let said: Reply = serde_json::from_value(reply.clone()).unwrap_or_default();
    if said.ok {
        if args.json {
            print_json(&reply);
        } else {
            println!("{}", done_text(&said));
        }
        return Ok(());
    }
    let error = refusal(&said, tab, &project);
    if args.json {
        print_json(&tabreply::with_error(reply, error.message()));
    }
    Err(error)
}

const NOT_IN_TAB: &str = "`lpm when-done` queues the prompt for the tab it's run from, and this isn't an lpm tab";

fn done_text(said: &Reply) -> String {
    match said.result.as_str() {
        "idle" => format!(
            "{:?} isn't working on anything, so there's nothing to wait for: go ahead now",
            said.name
        ),
        _ => format!(
            "queued: lpm sends you the prompt once {:?} finishes its turn. End your turn now; don't wait for it",
            said.name
        ),
    }
}

/// Why nothing was queued. A tab that can't be told is a usage error (exit 2),
/// as for every command that takes a name; one lpm won't wait on is exit 1.
fn refusal(said: &Reply, wanted: &str, project: &str) -> RunError {
    let place = config::status_group_label(if said.project.is_empty() {
        project
    } else {
        &said.project
    });
    match said.result.as_str() {
        "own" => RunError::Internal(format!(
            "{:?} is the tab you're in; lpm can't send you a prompt when your own turn ends this way",
            said.name
        )),
        "noAgent" => RunError::Internal(format!(
            "no agent runs in {:?}, so there's no turn to wait for",
            said.name
        )),
        "notInTab" => RunError::NotFound(NOT_IN_TAB.into()),
        "empty" => RunError::NotFound("the prompt is empty".into()),
        "failed" => RunError::Internal(format!("not queued: {}", said.error)),
        result => tabreply::unknown_tab(result, wanted, place, &said.tabs, "name"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    fn said(reply: Value) -> Reply {
        serde_json::from_value(reply).unwrap()
    }

    #[test]
    fn a_queued_prompt_tells_the_agent_to_end_its_turn() {
        let text = done_text(&said(json!({ "ok": true, "result": "queued", "name": "builder" })));
        assert!(text.contains("\"builder\" finishes its turn"));
        assert!(text.contains("End your turn now"));
    }

    #[test]
    fn an_idle_tab_means_doing_it_now() {
        let text = done_text(&said(json!({ "ok": true, "result": "idle", "name": "builder" })));
        assert!(text.contains("go ahead now"));
    }

    #[test]
    fn an_unknown_tab_lists_the_open_ones_as_a_usage_error() {
        let reply = said(json!({
            "ok": false,
            "result": "notFound",
            "project": "lpm",
            "tabs": [{ "tab": "lpm-1", "name": "builder" }],
        }));
        let error = refusal(&reply, "buidler", "lpm");
        assert_eq!(error.code(), 2);
        assert!(error.message().contains("lpm-1  builder"));
    }

    #[test]
    fn a_tab_without_an_agent_is_refused() {
        let reply = said(json!({ "ok": false, "result": "noAgent", "name": "zsh" }));
        assert_eq!(refusal(&reply, "zsh", "lpm").code(), 1);
    }
}
