//! `lpm send <tab> <text> [-p project] [--now] [--json]` — hand a prompt to an
//! open agent tab through the running app, as the phone's queuePrompt does. It
//! goes out at once, or when the agent's turn ends; `--now` doesn't wait. The
//! app says where it went or why it didn't; this puts that into words and an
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
    pub tab: &'a str,
    pub text: &'a str,
    pub project: Option<&'a str>,
    pub now: bool,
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
    control::require_app(ctx)?;
    let wanted = args.tab.trim();
    // A tab's id says which project it is in, so it can be reached from anywhere.
    let project = match resolve_status_target(ctx, args.project) {
        Err(e) if args.project.is_some() => return Err(e),
        found => found.unwrap_or_default(),
    };
    let request = json!({
        "tab": wanted,
        "project": project,
        "named": args.project.is_some(),
        "text": args.text,
        "now": args.now,
    });
    let line = format!(
        "send_prompt --request-hex={}",
        hex_encode(&request.to_string())
    );
    let reply = control::parse_json(&control::send_within(ctx, &line, control::SSH_REPLY)?)?;
    let said: Reply = serde_json::from_value(reply.clone()).unwrap_or_default();
    if said.ok {
        if args.json {
            print_json(&reply);
        } else {
            println!(
                "sent to {:?} in {} ({})",
                said.name,
                config::status_group_label(&said.project),
                when(&said)
            );
        }
        return Ok(());
    }
    let error = refusal(&said, wanted);
    if args.json {
        print_json(&tabreply::with_error(reply, error.message()));
    }
    Err(error)
}

fn when(said: &Reply) -> &'static str {
    match said.result.as_str() {
        "sent" => "it goes in now, or once the agent has started or answered you",
        _ => "it goes in when the agent is free",
    }
}

/// Why the prompt wasn't sent: blank text or a tab that can't be told (exit 2),
/// or the app wouldn't hold it (exit 1).
fn refusal(said: &Reply, wanted: &str) -> RunError {
    match said.result.as_str() {
        "blank" => RunError::NotFound("there's nothing to send".into()),
        "notAgent" => RunError::NotFound(format!(
            "{:?} runs no agent — send only goes to an agent's tab",
            said.name
        )),
        "refused" => RunError::Internal(said.error.clone()),
        result => tabreply::unknown_tab(
            result,
            wanted,
            config::status_group_label(&said.project),
            &said.tabs,
            "send to",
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
    fn says_whether_it_went_in_now_or_waits() {
        assert_eq!(
            when(&said(json!({ "ok": true, "result": "sent" }))),
            "it goes in now, or once the agent has started or answered you"
        );
        assert_eq!(
            when(&said(json!({ "ok": true, "result": "queued" }))),
            "it goes in when the agent is free"
        );
    }

    #[test]
    fn says_why_the_prompt_was_not_sent() {
        let blank = refusal(&said(json!({ "ok": false, "result": "blank" })), "t1");
        assert!(blank.message().contains("nothing to send"));
        let shell = said(json!({ "ok": false, "result": "notAgent", "tab": "t2", "name": "pi" }));
        assert!(refusal(&shell, "pi")
            .message()
            .contains("\"pi\" runs no agent"));
        let other = said(json!({ "ok": false, "result": "refused", "error": "Another lpm sends" }));
        assert_eq!(refusal(&other, "t1").message(), "Another lpm sends");
    }

    #[test]
    fn a_refusal_the_app_sends_as_an_error_line_fails_with_its_words() {
        for line in [
            "ERROR: An automation run can't send prompts to agent tabs (lpm send or lpm when-done)",
            "ERROR: open the lpm app on your Mac to send to a tab",
        ] {
            let err = control::app_reply(line.into()).unwrap_err();
            assert_eq!(err.message(), line.trim_start_matches("ERROR: "));
        }
    }

    #[test]
    fn names_the_tabs_when_it_cant_tell_which() {
        let two = said(
            json!({ "ok": false, "result": "ambiguous", "project": "api",
            "tabs": [{ "tab": "api-1", "name": "Docs" }, { "tab": "api-2", "name": "Docs" }] }),
        );
        let msg = refusal(&two, "Docs").message().to_string();
        assert!(msg.contains("send to one by its id") && msg.contains("api-1  Docs"));
        let none = said(json!({ "ok": false, "result": "noProject" }));
        assert!(refusal(&none, "lpm-9")
            .message()
            .contains("no open tab has the id"));
    }
}
