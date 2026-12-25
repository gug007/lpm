// `lpm signin`: an agent that found a site signed out asks lpm to sign it back
// in, and waits. With a saved login (logins/) lpm types it in itself, with no
// card when the login says Always; otherwise the person sees a card here and on
// their phone with the site and the agent's reason, and allows it, signs in
// themselves, or denies it. The agent hears only the outcome.
mod address;
pub(crate) mod approval;
mod by_hand;
mod flow;
pub(crate) mod missed;
mod notice;
pub(crate) mod offer;
pub(crate) mod peers;
pub(crate) mod relay;
pub(crate) mod relay_host;
mod request;

use crate::refusal::Refusal;
use crate::rt::AppHandle;
use approval::{LoginCard, Request, ASKING};
use relay_host::{CODE_CMD, COMMIT_CMD, END_CMD, FILL_CMD};
use serde::Deserialize;
use serde_json::{json, Value};
use std::io::Write;

#[derive(Deserialize)]
struct Ask {
    url: String,
    #[serde(default)]
    reason: String,
    #[serde(default)]
    project: String,
    #[serde(default)]
    pane: String,
}

const REASON_LIMIT: usize = 300;

/// `agent_signin --request-hex=<JSON>`: `PROGRESS` lines as it goes (waiting,
/// filling, code, signing_in), then one JSON line whose `result` is
/// "signed_in", "denied" or "timeout".
pub fn cmd_agent_signin(
    args: &[String],
    app: &AppHandle,
    peer: Option<u32>,
    w: &mut impl Write,
) -> std::io::Result<()> {
    let reply = run(args, app, peer, w).unwrap_or_else(|e| e.reply());
    writeln!(w, "{reply}")
}

fn run(
    args: &[String],
    app: &AppHandle,
    peer: Option<u32>,
    w: &mut impl Write,
) -> Result<Value, Refusal> {
    let (_, options) = crate::socketsrv::parse_options(args);
    let ask: Ask = options
        .get("request")
        .and_then(|r| serde_json::from_str(r).ok())
        .ok_or("usage: agent_signin --request-hex=<JSON>")?;
    let project = ask.project.trim().to_string();
    if project.is_empty() {
        return Err(Refusal::usage(
            "run this in a project's terminal, or name the project with --project",
        ));
    }
    let info = crate::config::spawn_info(&project)
        .map_err(|_| Refusal::usage(format!("no project named {project}")))?;
    if info.is_remote {
        return Err(
            "an SSH project's agents have no agent browser on this computer to sign in to".into(),
        );
    }
    let server = crate::sys::headless() || !crate::agentbrowser::can_show();
    if server && !crate::peer::paired_connected(app) {
        return Err(
            "nobody can answer here: this computer has no screen, and no Mac that \
             drives it is connected to lpm"
                .into(),
        );
    }
    let url = crate::agentbrowser::web_address(&ask.url).map_err(Refusal::usage)?;
    let site = site_of(&url);
    let who = crate::agentapprove::caller(app, peer, &ask.pane);
    let found = crate::logins::find(&project, &site);
    let req = Request {
        id: uuid::Uuid::new_v4().to_string(),
        agent: who.agent,
        project: project.clone(),
        site: site.clone(),
        address: address::shown(&url),
        url,
        reason: ask.reason.trim().chars().take(REASON_LIMIT).collect(),
        browser: crate::agentbrowser::kind(&project),
        stage: ASKING,
        login: found.as_ref().map(|f| LoginCard::of(f, &site)),
        ..Request::default()
    };
    if server {
        let owner = crate::session_memory_scope::memory_owner(&project);
        let word = relay_host::ask_macs(app, &req, &owner, w);
        return Ok(json!({ "ok": true, "result": word, "site": site, "project": project }));
    }
    let end = flow::Flow::new(app, req, found, w).run();
    Ok(json!({ "ok": true, "result": end.word(), "site": site, "project": project }))
}

/// What a paired computer asks of this one's sign-ins: a Mac listing or
/// answering its requests, or filling one of a server's.
pub(crate) fn serve_peer(
    app: &AppHandle,
    device: &str,
    cmd: &str,
    args: &Value,
) -> Option<Result<Value, String>> {
    match cmd {
        peers::LIST_CMD | peers::ANSWER_CMD => Some(peers::serve(app, cmd, args)),
        FILL_CMD | CODE_CMD | COMMIT_CMD | END_CMD => {
            Some(relay_host::serve(app, device, cmd, args))
        }
        _ => None,
    }
}

/// A `PROGRESS` line for the CLI.
fn progress(w: &mut impl Write, what: &str) {
    let _ = writeln!(w, "PROGRESS {what}");
    let _ = w.flush();
}

/// A quiet word that lpm signed an agent in with an Always login, here and on
/// the phone, so a sign-in with no card is never unseen.
fn tell_signed_in(app: &AppHandle, req: &Request) {
    let title = format!("Signed {} in to {}", approval::who(req), req.site);
    let project = if req.machine.is_empty() {
        crate::config::project_display_name(&req.project)
    } else {
        req.project.clone()
    };
    let body = format!("No prompt · {project}'s login is set to Always");
    if !crate::statusnotify::window_attended(app) {
        crate::statusnotify::notify(app, &title, &body);
    }
    crate::remote::push_signin_done(app, req, &title, &body);
}

/// "console.acme.dev" from "https://console.acme.dev/login?next=/".
pub(crate) fn site_of(url: &str) -> String {
    let rest = url.split_once("://").map_or(url, |(_, rest)| rest);
    let host = rest.split(['/', '?', '#']).next().unwrap_or(rest);
    let host = host.rsplit_once('@').map_or(host, |(_, host)| host);
    host.to_ascii_lowercase()
}

#[cfg(test)]
mod tests {
    use super::site_of;

    #[test]
    fn names_the_site_by_its_host() {
        assert_eq!(
            site_of("https://Console.acme.dev/login?next=/x"),
            "console.acme.dev"
        );
        assert_eq!(site_of("http://localhost:3000"), "localhost:3000");
        assert_eq!(site_of("https://user@github.com#top"), "github.com");
    }
}
