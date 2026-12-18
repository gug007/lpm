//! Sharing a tab from the phone (tabshare/phones.rs): the tabs shared on this
//! machine, kept in step on every phone as they change, the phone's changes to
//! them, and a notification when someone asks to join or to type while the
//! phone is away. A tap on it opens the app, which shows who is asking.
use super::{broadcast, has_clients, mac_alert, RemoteHub};
use crate::remotestore::load_config;
use crate::rt::AppHandle;
use crate::tabshare::{self, Knock};
use serde_json::{json, Value};
use std::sync::atomic::Ordering;
use std::sync::mpsc::SyncSender;
use tauri::{Listener, Manager};

/// The phone may send `tabShares`, `shareTab` and `shareEdit`.
pub(super) const FEATURE: &str = "tabShare";

pub(super) fn frame(app: &AppHandle) -> Value {
    json!({ "t": "tabShares", "shares": tabshare::phone_listing(app) })
}

/// `shareTab` and `shareEdit`, off the read loop: starting a share reads the
/// machine's addresses for the invite.
pub(super) fn handle(app: &AppHandle, out: &SyncSender<String>, t: &str, v: &Value) {
    let (app, out, t, v) = (app.clone(), out.clone(), t.to_string(), v.clone());
    std::thread::spawn(move || {
        let answer = if t == "shareTab" {
            tabshare::share_tab(&app, &v)
        } else {
            tabshare::share_edit(&app, &v)
        };
        let mut reply = match answer {
            Ok(shares) => json!({ "t": t, "ok": true, "shares": shares }),
            Err(error) => json!({ "t": t, "ok": false, "error": error }),
        };
        if let Some(id) = v.get("id").filter(|_| t == "shareTab") {
            reply["id"] = id.clone();
        }
        let _ = out.try_send(reply.to_string());
    });
}

/// Every phone with the app open hears each change to the shares, and who is
/// typing in one.
pub(super) fn install(hub: &RemoteHub, app: &AppHandle) {
    let (h, a) = (hub.clone(), app.clone());
    app.listen(tabshare::CHANGED_EVENT, move |_| {
        if has_clients(&h) {
            broadcast(&h, frame(&a));
        }
    });
    let h = hub.clone();
    app.listen(tabshare::TYPED_EVENT, move |e| {
        if !has_clients(&h) {
            return;
        }
        if let Ok(mut typed) = serde_json::from_str::<Value>(e.payload()) {
            typed["t"] = json!("shareTyped");
            broadcast(&h, typed);
        }
    });
}

/// Whether a phone can let people in: one has the app open now, or would hear
/// about someone asking from a notification.
pub(crate) fn phones_answer(app: &AppHandle) -> bool {
    let Some(hub) = app.try_state::<RemoteHub>() else {
        return false;
    };
    if has_clients(hub.inner()) {
        return true;
    }
    let inner = &hub.inner().inner;
    if !inner.enabled.load(Ordering::Relaxed) || !inner.running.load(Ordering::Relaxed) {
        return false;
    }
    load_config()
        .devices
        .iter()
        .any(|d| d.push_share && d.push_waiting && !d.apns_token.is_empty())
}

/// Someone asks to join a shared tab, or to type in one: told to every phone
/// that shows these and isn't showing the app right now.
pub(crate) fn push_knock(app: &AppHandle, knock: &Knock) {
    let Some(hub) = app.try_state::<RemoteHub>() else {
        return;
    };
    mac_alert::send(
        hub.inner(),
        &knock.key,
        |device| device.wants_share(),
        |server_id, ts| alert_payload(server_id, knock, ts),
    );
}

fn alert_payload(server_id: &str, knock: &Knock, ts: i64) -> String {
    json!({
        "serverId": server_id,
        "target": "share",
        "title": knock.title,
        "body": knock.body,
        "ts": ts,
        "key": knock.key,
    })
    .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_alert_says_who_asks_and_opens_the_app() {
        let knock = Knock {
            key: "share:w1".into(),
            title: "Sam wants to join claude".into(),
            body: "From a browser · storefront. They see 🦊 🌵 🎈 🚲".into(),
        };
        let payload: Value = serde_json::from_str(&alert_payload("srv", &knock, 5)).unwrap();
        assert_eq!(payload["target"], "share");
        assert_eq!(payload["serverId"], "srv");
        assert_eq!(payload["title"], "Sam wants to join claude");
        assert_eq!(payload["key"], "share:w1");
        assert_eq!(payload["ts"], 5);
    }
}
