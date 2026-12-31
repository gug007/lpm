// A paired Mac's `lpm signin` requests, shown on the Mac driving it as well:
// listed after this computer's own, on its card and on its phone, and answered
// back to that Mac, whose lpm signs its agent in with the logins it keeps. Allow
// on a Touch ID login asks for Touch ID here, as a phone asks for Face ID.
use super::approval::{
    self, Choice, From, LoginCard, Request, APPROVING, ASKING, CODE, FILLING, SIGNING_IN,
};
use crate::logins::{Code, Rule};
use crate::peerclient::PeerClientHub;
use crate::rt::AppHandle;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, OnceLock};
use std::time::Duration;
use tauri::{Emitter, Manager};

pub(crate) const LIST_CMD: &str = "signin_list";
pub(crate) const ANSWER_CMD: &str = "signin_answer_peer";
const LIST_WAIT: Duration = Duration::from_secs(10);

#[derive(Default)]
struct Listed {
    /// The latest read asked for: an older one that answers late is dropped.
    asked: u64,
    requests: Vec<Request>,
}

fn peers() -> MutexGuard<'static, HashMap<String, Listed>> {
    static PEERS: OnceLock<Mutex<HashMap<String, Listed>>> = OnceLock::new();
    PEERS
        .get_or_init(Default::default)
        .lock()
        .unwrap_or_else(|e| e.into_inner())
}

/// `own`, then the paired Macs' requests it doesn't already have (a server
/// asks every Mac it's paired with, by the same id).
pub(super) fn merged(mut own: Vec<Request>) -> Vec<Request> {
    let peers = peers();
    let mut slugs: Vec<&String> = peers.keys().collect();
    slugs.sort();
    for slug in slugs {
        for req in &peers[slug].requests {
            if !own.iter().any(|r| r.id == req.id) {
                own.push(req.clone());
            }
        }
    }
    own
}

fn owner(id: &str) -> Option<(String, Request)> {
    peers().iter().find_map(|(slug, listed)| {
        let req = listed.requests.iter().find(|r| r.id == id)?;
        Some((slug.clone(), req.clone()))
    })
}

/// Read `slug`'s requests again: it said they changed, or it just connected.
pub(crate) fn refresh(app: &AppHandle, slug: &str) {
    let asked = {
        let mut peers = peers();
        let listed = peers.entry(slug.to_string()).or_default();
        listed.asked += 1;
        listed.asked
    };
    let (app, slug) = (app.clone(), slug.to_string());
    std::thread::spawn(move || {
        let Some(hub) = app.try_state::<PeerClientHub>() else {
            return;
        };
        let machine = hub.peer_alias(&slug);
        let requests = hub
            .invoke_within(&slug, LIST_CMD, json!({}), LIST_WAIT)
            .ok()
            .and_then(|v| serde_json::from_value::<Vec<Wire>>(v).ok())
            .unwrap_or_default()
            .into_iter()
            .map(|w| w.into_request(&machine))
            .collect();
        settle(&app, &slug, asked, requests);
    });
}

/// `slug` went away: its requests leave the list until it's back.
pub(crate) fn gone(app: &AppHandle, slug: &str) {
    let had = peers()
        .remove(slug)
        .is_some_and(|listed| !listed.requests.is_empty());
    if had {
        let _ = app.emit(approval::REQUEST_EVENT, ());
    }
}

fn settle(app: &AppHandle, slug: &str, asked: u64, requests: Vec<Request>) {
    let news: Vec<Request> = {
        let mut peers = peers();
        let Some(listed) = peers.get_mut(slug).filter(|l| l.asked == asked) else {
            return;
        };
        if listed.requests == requests {
            return;
        }
        let news = requests
            .iter()
            .filter(|r| {
                let before = listed.requests.iter().find(|b| b.id == r.id);
                let needs_them = r.stage == CODE || r.stage == APPROVING;
                match before {
                    None => r.stage == ASKING || needs_them,
                    Some(b) => {
                        needs_them && (b.stage, b.refused_codes) != (r.stage, r.refused_codes)
                    }
                }
            })
            .cloned()
            .collect();
        listed.requests = requests;
        news
    };
    let _ = app.emit(approval::REQUEST_EVENT, ());
    for req in &news {
        approval::tell_person(app, req);
    }
}

/// Send the answer to the paired Mac whose request `id` is; None when it's
/// none of theirs. A Touch ID login was confirmed here already.
pub(super) fn answer(app: &AppHandle, id: &str, choice: &Choice) -> Option<Result<(), String>> {
    let (slug, req) = owner(id)?;
    let send = || -> Result<(), String> {
        let hub = app
            .try_state::<PeerClientHub>()
            .ok_or("this Mac isn't connected to it")?;
        let secret = match &*choice.decision {
            "code" => Some("code"),
            "password" => Some("password"),
            _ => None,
        };
        if let Some(secret) = secret.filter(|_| !hub.is_pinned(&slug)) {
            return Err(format!(
                "the link to {} isn't verified as encrypted yet, so lpm won't send it a {secret}",
                req.machine
            ));
        }
        let mut args = serde_json::to_value(choice).map_err(|e| e.to_string())?;
        args["id"] = json!(id);
        hub.invoke_blocking(&slug, ANSWER_CMD, args).map(|_| ())
    };
    // A sent answer comes back as that Mac's list changing; one that didn't
    // reach it may be for a request that's gone.
    let sent = send();
    if sent.is_err() {
        refresh(app, &slug);
    }
    Some(sent)
}

/// The commands the Mac driving this one sends about its requests.
pub(crate) fn serve(app: &AppHandle, cmd: &str, args: &Value) -> Result<Value, String> {
    if cmd == LIST_CMD {
        return serde_json::to_value(approval::own_requests()).map_err(|e| e.to_string());
    }
    let choice = serde_json::from_value::<Choice>(args.clone()).map_err(|e| e.to_string())?;
    let id = args["id"].as_str().unwrap_or_default();
    approval::answer(app, id, choice, From::OtherMac)?;
    Ok(json!({ "ok": true }))
}

/// A request as the paired Mac lists it.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Wire {
    id: String,
    #[serde(default)]
    agent: String,
    #[serde(default)]
    project: String,
    #[serde(default)]
    site: String,
    #[serde(default)]
    url: String,
    #[serde(default)]
    reason: String,
    #[serde(default)]
    browser: String,
    #[serde(default)]
    stage: String,
    #[serde(default)]
    login: Option<WireLogin>,
    #[serde(default)]
    accounts: Vec<WireLogin>,
    #[serde(default)]
    can_never: bool,
    #[serde(default)]
    note: String,
    #[serde(default)]
    refused_codes: usize,
    #[serde(default)]
    can_cancel: bool,
    #[serde(default)]
    machine: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct WireLogin {
    #[serde(default)]
    id: String,
    username: String,
    rule: Rule,
    code: Code,
    #[serde(default)]
    shared: bool,
    #[serde(default)]
    owner: String,
    #[serde(default)]
    last_used: i64,
    #[serde(default)]
    can_fill: bool,
    #[serde(default)]
    wrong_password: bool,
    #[serde(default)]
    sensitive: bool,
    #[serde(default)]
    kept_on: String,
    #[serde(default)]
    via: String,
}

impl Wire {
    /// As this Mac shows it: whose agent asks, and where its login is kept.
    fn into_request(self, there: &str) -> Request {
        let own = self.machine.is_empty();
        Request {
            id: self.id,
            agent: self.agent,
            project: self.project,
            site: self.site,
            address: super::address::shown(&self.url),
            url: self.url,
            reason: self.reason,
            browser: crate::agentbrowser::mode_name(self.browser == "my-chrome"),
            stage: match self.stage.as_str() {
                "filling" => FILLING,
                "code" => CODE,
                "approving" => APPROVING,
                "signingIn" => SIGNING_IN,
                _ => ASKING,
            },
            login: self.login.map(|l| l.into_card(there)),
            accounts: self
                .accounts
                .into_iter()
                .map(|l| l.into_card(there))
                .collect(),
            note: self.note,
            refused_codes: self.refused_codes,
            can_cancel: self.can_cancel,
            can_never: self.can_never,
            machine: if own { there.to_string() } else { self.machine },
            sign_in_there: own,
            ..Request::default()
        }
    }
}

impl WireLogin {
    fn into_card(self, there: &str) -> LoginCard {
        LoginCard {
            id: self.id,
            username: self.username,
            rule: self.rule,
            code: self.code,
            shared: self.shared,
            owner: self.owner,
            last_used: self.last_used,
            can_fill: self.can_fill,
            wrong_password: self.wrong_password,
            sensitive: self.sensitive,
            kept_on: if self.kept_on.is_empty() {
                there.to_string()
            } else {
                self.kept_on
            },
            via: self.via,
        }
    }
}

#[cfg(test)]
#[path = "peers_tests.rs"]
mod tests;
