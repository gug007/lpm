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
    let mut reply = control::parse_json(&control::send_within(ctx, &line, control::SSH_REPLY)?)?;
    let said: Reply = serde_json::from_value(reply.clone()).unwrap_or_default();
    if said.ok {
        let warning = not_now(&said, args.now);
        if args.json {
            if let Some(warning) = warning {
                reply["warning"] = json!(warning);
            }
            print_json(&reply);
            return Ok(());
        }
        let when = if said.result == "sent" {
            "it goes in now, or once the agent has started or answered you"
        } else {
            "it goes in when the agent is free"
        };
        println!(
            "sent to {:?} in {} ({when})",
            said.name,
            config::status_group_label(&said.project)
        );
        if let Some(warning) = warning {
            eprintln!("lpm: {warning}");
        }
        return Ok(());
    }
    let error = refusal(&said, wanted);
    if args.json {
        print_json(&tabreply::with_error(reply, error.message()));
    }
    Err(error)
}

/// An app from before `--now` skips what it doesn't know and queues the prompt.
/// It is held all the same, so this warns: a retry would send it twice.
fn not_now(said: &Reply, now: bool) -> Option<&'static str> {
    (now && said.result != "sent").then_some(
        "the running lpm app doesn't support --now, so the prompt is queued and waits for the agent; don't send it again — restart the app with a newer build",
    )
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
    fn warns_when_an_older_app_queued_a_prompt_meant_for_now() {
        let sent = said(json!({ "ok": true, "result": "sent" }));
        let queued = said(json!({ "ok": true, "result": "queued" }));
        assert!(not_now(&queued, true).unwrap().contains("newer build"));
        assert_eq!(not_now(&sent, true), None);
        assert_eq!(not_now(&queued, false), None);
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
