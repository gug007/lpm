//! `lpm focus [tab] [-p project] [--no-raise] [--json]` — put a terminal tab on
//! screen through the running app, as the phone's Show on <computer> does. The
//! app says what it showed or why it didn't; this puts that into words and an
//! exit code.

use crate::config::{self, Ctx};
use crate::control;
use crate::error::{resolve_status_target, RunError};
use crate::statussock::hex_encode;
use crate::tabreply::{self, Tab};
use crate::util::print_json;
use serde::Deserialize;
use serde_json::json;

pub struct Args<'a> {
    pub tab: Option<&'a str>,
    pub project: Option<&'a str>,
    pub no_raise: bool,
    pub json: bool,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Reply {
    ok: bool,
    result: String,
    name: String,
    project: String,
    tabs: Vec<Tab>,
}

pub fn run(ctx: &Ctx, args: &Args) -> Result<(), RunError> {
    control::require_app(ctx)?;
    let wanted = args.tab.map(str::trim).unwrap_or_default();
    // A tab's id says which project it is in, so it can be shown from anywhere.
    let project = match resolve_status_target(ctx, args.project) {
        Err(e) if args.project.is_some() => return Err(e),
        found => found.unwrap_or_default(),
    };
    let request = json!({
        "tab": wanted,
        "project": project,
        "named": args.project.is_some(),
        "noRaise": args.no_raise,
    });
    let line = format!(
        "reveal_terminal --request-hex={}",
        hex_encode(&request.to_string())
    );
    let reply = control::parse_json(&control::send_within(ctx, &line, control::SSH_REPLY)?)?;
    let said: Reply = serde_json::from_value(reply.clone()).unwrap_or_default();
    if said.ok {
        if args.json {
            print_json(&reply);
        } else {
            let verb = if args.no_raise {
                "switched to"
            } else {
                "showed"
            };
            println!(
                "{verb} {:?} in {}",
                said.name,
                config::status_group_label(&said.project)
            );
        }
        return Ok(());
    }
    let error = refusal(&said, wanted, args.project.is_some().then_some(&project));
    if args.json {
        print_json(&tabreply::with_error(reply, error.message()));
    }
    Err(error)
}

/// Why no tab was shown: always a tab that can't be told (exit 2).
fn refusal(said: &Reply, wanted: &str, named: Option<&String>) -> RunError {
    match (said.result.as_str(), named) {
        ("noAgent", Some(project)) => RunError::NotFound(format!(
            "no agent with live status in {} — name the tab to show",
            config::status_group_label(project)
        )),
        ("noAgent", None) => RunError::NotFound(
            "no agent with live status in any project — name the tab to show".into(),
        ),
        (result, _) => tabreply::unknown_tab(
            result,
            wanted,
            config::status_group_label(&said.project),
            &said.tabs,
            "show",
        ),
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
    fn says_why_no_tab_was_shown() {
        let none = refusal(
            &said(json!({ "ok": false, "result": "noProject" })),
            "lpm-9",
            None,
        );
        assert!(none.message().contains("no open tab has the id \"lpm-9\""));
        let two = said(
            json!({ "ok": false, "result": "ambiguous", "project": "api",
            "tabs": [{ "tab": "api-1", "name": "Docs" }, { "tab": "api-2", "name": "Docs" }] }),
        );
        let msg = refusal(&two, "Docs", None).message().to_string();
        assert!(
            msg.contains("show one by its id")
                && msg.contains("api-1  Docs")
                && msg.contains("api-2  Docs")
        );
        let gone = said(json!({ "ok": false, "result": "notFound", "project": "api",
            "tabs": [{ "tab": "api-1", "name": "Shell" }] }));
        assert!(refusal(&gone, "Docs", None).message().contains("open in"));
    }

    #[test]
    fn says_when_no_agent_needs_you() {
        let idle = said(json!({ "ok": false, "result": "noAgent" }));
        assert!(refusal(&idle, "", None)
            .message()
            .contains("in any project"));
        let api = "api".to_string();
        assert!(refusal(&idle, "", Some(&api)).message().contains("in api"));
    }
}
