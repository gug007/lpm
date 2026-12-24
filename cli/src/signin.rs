//! `lpm signin URL` — an agent found a site signed out in the project's agent
//! browser: the running app signs it back in with a login the user saved, once
//! they allow it (or with no prompt when they said always), or asks them to sign
//! in themselves, and this waits for the outcome. The agent never sees a
//! password; it hears only whether it's signed in.

use crate::config::Ctx;
use crate::control;
use crate::error::{resolve_status_target, RunError};
use crate::util::print_json;
use serde_json::json;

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
    match reply["result"].as_str() {
        Some("signed_in") => {
            if !as_json {
                println!("Signed in to {site}. Reload the page and carry on.");
            }
            Ok(())
        }
        Some("denied") => Err(RunError::Internal(format!(
            "the user didn't sign in to {site}. Don't ask again: tell them what you needed it for"
        ))),
        _ => Err(RunError::Internal(format!(
            "nobody answered the sign-in for {site} in time"
        ))),
    }
}
