//! `lpm signin URL` — an agent found a site signed out in the project's agent
//! browser: the running app signs it back in with a login the user saved, once
//! they allow it (or with no prompt when they said always), or asks them to sign
//! in themselves, and this waits for the outcome. The agent never sees a
//! password; it hears only whether it's signed in.

use crate::config::Ctx;
use crate::control;
use crate::error::{resolve_status_target, RunError};
use crate::util::print_json;
use serde_json::{json, Value};

pub fn run(
    ctx: &Ctx,
    url: &str,
    reason: Option<&str>,
    project: Option<&str>,
    as_json: bool,
) -> Result<(), RunError> {
    let project = resolve_status_target(ctx, project)?;
    let request = json!({ "url": url, "reason": reason.unwrap_or_default(), "project": project });
    let reply = control::agent_request(ctx, "agent_signin", request, |progress| {
        if as_json {
            return;
        }
        match progress {
            "waiting" => {
                eprintln!("Waiting for the user to answer in lpm, on this computer or their phone…")
            }
            "waiting_mac" => {
                eprintln!("Asking lpm on the Mac that drives this server. The user may answer there or on their phone…")
            }
            "filling" => eprintln!("lpm is signing in with the user's saved login…"),
            "code" => eprintln!("The site asked for a sign-in code. Waiting for the user to type it…"),
            "approving" => eprintln!("The site waits for the user to approve the sign-in, on their phone or with a security key…"),
            "signing_in" => eprintln!("The user is signing in. Waiting for them to finish…"),
            _ => {}
        }
    })?;
    control::agent_ok(&reply, "lpm couldn't ask the user to sign in")?;
    if as_json {
        print_json(&reply);
    }
    let site = reply["site"].as_str().unwrap_or("the site");
    let Some(why) = refusal(&reply, site) else {
        if !as_json {
            println!("Signed in to {site}. Reload the page and carry on.");
        }
        return Ok(());
    };
    Err(RunError::Internal(why))
}

/// Why the agent isn't signed in, None when it is.
fn refusal(reply: &Value, site: &str) -> Option<String> {
    match reply["result"].as_str() {
        Some("signed_in") => None,
        Some("denied") if reply["never"] == true => Some(format!(
            "the user set {site} to Never for this project's agents. Don't try again: tell them what you needed it for"
        )),
        Some("denied") => Some(format!(
            "the user didn't sign in to {site}. Don't ask again: tell them what you needed it for"
        )),
        _ => Some(format!("nobody answered the sign-in for {site} in time")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tells_a_site_set_to_never_from_one_denied_this_time() {
        let why = |reply: Value| refusal(&reply, "billing.stripe.com");
        assert_eq!(why(json!({ "result": "signed_in" })), None);
        let denied = why(json!({ "result": "denied", "never": false })).unwrap();
        assert!(denied.starts_with("the user didn't sign in to billing.stripe.com"));
        assert_eq!(why(json!({ "result": "denied" })).unwrap(), denied);
        let never = why(json!({ "result": "denied", "never": true })).unwrap();
        assert!(never.contains("set billing.stripe.com to Never"));
        assert!(why(json!({ "result": "timeout" }))
            .unwrap()
            .starts_with("nobody answered"));
    }
}
