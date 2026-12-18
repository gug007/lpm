//! `lpm signin` requests on the phone (signin/approval.rs): the list waiting on
//! the person, kept in step on every phone as it changes, the answer from the
//! phone, and a notification when one arrives while the phone is away. A tap on
//! it opens the app, which shows the request.
use super::{broadcast, has_clients, mac_alert, RemoteHub};
use crate::rt::AppHandle;
use crate::signin::approval::{self, From, Request};
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;
use tauri::{Listener, Manager};

/// The phone may send `signinRequests` and `answerSignin`.
pub(super) const FEATURE: &str = "signinApproval";
/// The phone may send `stopSignins`.
pub(super) const STOP_FEATURE: &str = "signinStop";

pub(super) fn frame() -> Value {
    json!({ "t": "signinRequests", "requests": approval::signin_requests() })
}

/// `answerSignin`: off the read loop. A phone asks for Face ID itself before it
/// allows an "Ask with Touch ID" login.
pub(super) fn answer(app: &AppHandle, out: &SyncSender<String>, v: &Value) {
    let field = |k: &str| {
        v.get(k)
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string()
    };
    let (id, decision) = (field("id"), field("decision"));
    let always = v.get("always").and_then(Value::as_bool).unwrap_or(false);
    let code = v.get("code").and_then(Value::as_str).map(str::to_string);
    let (app, out) = (app.clone(), out.clone());
    std::thread::spawn(move || {
        let mut reply = json!({ "t": "answerSignin", "id": id, "ok": true });
        if let Err(e) = approval::answer(&app, &id, &decision, always, code, From::Phone) {
            reply["ok"] = json!(false);
            reply["error"] = json!(e);
        }
        let _ = out.try_send(reply.to_string());
    });
}

/// `stopSignins`: "Stop everything" from the phone's Mac menu, off the read loop
/// since closing every agent browser takes a few seconds.
pub(super) fn stop(app: &AppHandle, out: &SyncSender<String>) {
    let (app, out) = (app.clone(), out.clone());
    std::thread::spawn(move || {
        let changed = crate::logins::commands::stop_everything(&app);
        let reply = json!({ "t": "stopSignins", "ok": true, "changed": changed });
        let _ = out.try_send(reply.to_string());
    });
}

/// Every phone with the app open hears each change to the list.
pub(super) fn install(hub: &RemoteHub, app: &AppHandle) {
    let h = hub.clone();
    app.listen(approval::REQUEST_EVENT, move |_| {
        if has_clients(&h) {
            broadcast(&h, frame());
        }
    });
}

/// The notification for a request that just arrived, to every phone that shows
/// these and isn't showing the app right now.
pub(crate) fn push_signin_request(app: &AppHandle, req: &Request) {
    let (title, body) = approval::notice_words(req);
    push(app, req, &key(req), &title, &body);
}

/// A request's notification, and separate ones when the site asks for a code
/// or waits for the person to approve the sign-in.
fn key(req: &Request) -> String {
    match req.stage {
        approval::CODE => format!("signin:{}:code", req.id),
        approval::APPROVING => format!("signin:{}:approve", req.id),
        _ => format!("signin:{}", req.id),
    }
}

/// lpm signed an agent in with an Always login: told to every phone away from
/// the app that shows sign-in requests.
pub(crate) fn push_signin_done(app: &AppHandle, req: &Request, title: &str, body: &str) {
    push(app, req, &format!("signin:{}:done", req.id), title, body);
}

fn push(app: &AppHandle, req: &Request, key: &str, title: &str, body: &str) {
    let Some(hub) = app.try_state::<RemoteHub>() else {
        return;
    };
    mac_alert::send(
        hub.inner(),
        key,
        |device| device.wants_signin_in(&req.project),
        |server_id, ts| alert_payload(server_id, &req.project, key, title, body, ts),
    );
}

fn alert_payload(
    server_id: &str,
    project: &str,
    key: &str,
    title: &str,
    body: &str,
    ts: i64,
) -> String {
    json!({
        "serverId": server_id,
        "target": "signin",
        "project": project,
        "title": title,
        "body": body,
        "ts": ts,
        "key": key,
    })
    .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_alert_names_the_site_and_opens_the_request() {
        let req = Request {
            id: "s1".into(),
            agent: "Codex".into(),
            project: "storefront".into(),
            site: "console.acme.dev".into(),
            url: "https://console.acme.dev".into(),
            reason: "Publish the 2.4 release notes".into(),
            browser: "lpm",
            stage: approval::ASKING,
            ..Request::default()
        };
        let (title, body) = approval::notice_words(&req);
        let payload: Value = serde_json::from_str(&alert_payload(
            "srv",
            &req.project,
            &key(&req),
            &title,
            &body,
            5,
        ))
        .unwrap();
        assert_eq!(payload["target"], "signin");
        assert_eq!(payload["serverId"], "srv");
        assert_eq!(payload["project"], "storefront");
        assert_eq!(payload["title"], "Sign-in needed · console.acme.dev");
        assert_eq!(
            payload["body"],
            "Codex in storefront: “Publish the 2.4 release notes”"
        );
        assert_eq!(payload["key"], "signin:s1");
    }
}
