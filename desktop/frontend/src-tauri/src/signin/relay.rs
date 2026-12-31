// A paired server's `lpm signin`, answered on this Mac (the server's half is
// relay_host.rs). It runs as a sign-in of this Mac's own: the card here and on
// the phone, Touch ID, Always and the activity log, with the server project's
// logins kept on this Mac. Only the fill happens on the server: this Mac sends
// it the one login, makes or asks for a code when the site wants one, and asks
// the person to approve the sign-in when the site waits for that.
use super::approval::{self, Request, ASKING};
use super::flow::{End, Flow};
use super::relay_host::{CODE_CMD, COMMIT_CMD, END_CMD, FILL_CMD};
use crate::logins::fill::{self, Stop};
use crate::logins::{self, Code, Login, Secret};
use crate::peerclient::PeerClientHub;
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::mpsc::{sync_channel, SyncSender};
use std::sync::{Mutex, MutexGuard, OnceLock};
use std::time::{Duration, Instant};
use tauri::Manager;
use zeroize::Zeroizing;

/// A fill and its codes, on the server.
const FILL_WAIT: Duration = Duration::from_secs(3 * 60);
/// Past the server's own wait for an approval, so its reason comes first.
const APPROVE_WAIT: Duration = Duration::from_secs(6 * 60);
const TICK: Duration = Duration::from_secs(1);

/// Where a relayed request came from.
#[derive(Clone)]
pub(super) struct Remote {
    pub app: AppHandle,
    pub slug: String,
    pub id: String,
    /// It asks before it signs an agent in for good, so Cancel here is final.
    pub commits: bool,
}

/// The fills waiting on the server, by request.
fn fills() -> MutexGuard<'static, HashMap<String, SyncSender<Value>>> {
    static FILLS: OnceLock<Mutex<HashMap<String, SyncSender<Value>>>> = OnceLock::new();
    FILLS
        .get_or_init(Default::default)
        .lock()
        .unwrap_or_else(|e| e.into_inner())
}

/// An event a paired computer sent about one of its requests. Called on the
/// connection's read loop, so it never waits.
pub(crate) fn from_host(app: &AppHandle, slug: &str, payload: &Value) {
    let id = payload["id"].as_str().unwrap_or_default().to_string();
    match payload["kind"].as_str().unwrap_or_default() {
        "ask" => {
            let (app, slug, payload) = (app.clone(), slug.to_string(), payload.clone());
            std::thread::spawn(move || answer(&app, &slug, &payload));
        }
        "code" | "approve" | "commit" | "filled" => {
            if let Some(fill) = fills().get(&id) {
                let _ = fill.try_send(payload.clone());
            }
        }
        "done" => {
            if let Some(fill) = fills().get(&id) {
                let _ = fill.try_send(payload.clone());
            }
            approval::end(app, &id);
        }
        _ => {}
    }
}

fn answer(app: &AppHandle, slug: &str, ask: &Value) {
    let text = |k: &str| ask[k].as_str().unwrap_or_default().to_string();
    let Some(hub) = app.try_state::<PeerClientHub>() else {
        return;
    };
    let machine = hub.peer_alias(slug);
    let project = text("project");
    let owner = Some(text("owner"))
        .filter(|o| !o.is_empty())
        .unwrap_or(project.clone());
    let key = crate::projectnotify::peer_name(slug, &owner);
    let site = text("site");
    let id = text("id");
    let end = |end: End| {
        let args = json!({ "id": id, "result": end.word(), "never": end == End::Never });
        let _ = hub.invoke_blocking(slug, END_CMD, args);
    };
    if logins::never::holds(&key, &site) {
        return end(End::Never);
    }
    let choices = logins::choices::choices(&key, &site);
    let note = if choices.all.is_empty() {
        format!(
            "lpm keeps no login for {site} for {project} on {machine}. Add one under the project's \
             Browser & Sign-ins on this Mac, then ask the agent to try again."
        )
    } else {
        String::new()
    };
    let req = Request {
        id: id.clone(),
        agent: text("agent"),
        project,
        site,
        address: super::address::shown(&text("url")),
        url: text("url"),
        reason: text("reason"),
        browser: crate::agentbrowser::mode_name(ask["browser"] == "my-chrome"),
        stage: ASKING,
        note,
        machine,
        can_never: true,
        ..Request::default()
    }
    .offering(&choices);
    let remote = Remote {
        app: app.clone(),
        slug: slug.to_string(),
        id: id.clone(),
        commits: ask["commits"] == true,
    };
    let mut quiet = std::io::sink();
    end(Flow::new(app, req, choices, &mut quiet)
        .relayed(remote, key)
        .run());
}

/// Have the server type `login` in, making or asking for a code when its site
/// wants one. `stop` ends the wait for it.
pub(super) fn fill(
    remote: &Remote,
    login: &Login,
    secret: &Secret,
    person: &mut dyn fill::Person,
    stop: &Stop,
) -> Result<(), fill::Failure> {
    let hub = remote
        .app
        .try_state::<PeerClientHub>()
        .ok_or_else(|| fill::Failure::Reason("this Mac isn't connected to it".into()))?;
    if !hub.is_pinned(&remote.slug) {
        return Err(fill::Failure::Reason(
            "the link to that computer isn't verified as encrypted yet, so lpm won't send it a password".into(),
        ));
    }
    let (tx, rx) = sync_channel(4);
    let wake = tx.clone();
    let _stops = stop.closes(Box::new(move || {
        let _ = wake.try_send(json!({ "kind": "cancelled" }));
    }));
    fills().insert(remote.id.clone(), tx);
    let send = |cmd: &str, args: Value| {
        hub.invoke_blocking(&remote.slug, cmd, args)
            .map(|_| ())
            .map_err(fill::Failure::Reason)
    };
    let mut ask_server = || -> Result<(), fill::Failure> {
        send(
            FILL_CMD,
            json!({
                "id": remote.id,
                "site": login.site,
                "username": login.username,
                "password": secret.password,
                "keyed": login.code == Code::Key && secret.totp.is_some(),
                "another": person.another_account(),
                "commits": true,
            }),
        )?;
        let (mut since, mut approving) = (Instant::now(), false);
        loop {
            let Ok(event) = rx.recv_timeout(TICK) else {
                if approving {
                    person.still_waiting()?;
                }
                let limit = if approving { APPROVE_WAIT } else { FILL_WAIT };
                if since.elapsed() > limit {
                    return Err(fill::Failure::Reason("the server stopped answering".into()));
                }
                continue;
            };
            (since, approving) = (Instant::now(), false);
            match event["kind"].as_str().unwrap_or_default() {
                "approve" => {
                    person.approve()?;
                    approving = true;
                }
                "commit" => {
                    person.commit()?;
                    send(COMMIT_CMD, json!({ "id": remote.id }))?;
                }
                "code" => {
                    let refused = event["refused"].as_u64().unwrap_or(0) as usize;
                    let code = match (login.code, &secret.totp) {
                        (Code::Key, Some(totp)) => totp.now().ok().map(Zeroizing::new),
                        _ => match person.code(&login.site, refused) {
                            fill::CodeAnswer::Code(code) => Some(code),
                            _ => None,
                        },
                    };
                    send(
                        CODE_CMD,
                        json!({ "id": remote.id, "code": code.as_deref() }),
                    )?;
                }
                "filled" if event["ok"] == true => return Ok(()),
                "filled" if event["wrongPassword"].is_string() => {
                    let site = event["wrongPassword"].as_str().unwrap_or_default();
                    return Err(fill::Failure::WrongPassword(site.to_string()));
                }
                "filled" if event["gone"] != true => {
                    let why = event["reason"]
                        .as_str()
                        .unwrap_or("the server couldn't type it");
                    return Err(fill::Failure::Reason(why.to_string()));
                }
                _ => return Err(fill::Failure::Gone),
            }
        }
    };
    let result = ask_server();
    fills().remove(&remote.id);
    result
}
