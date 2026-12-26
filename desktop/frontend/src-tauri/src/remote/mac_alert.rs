//! A notification about this Mac rather than one of its projects: the weekly
//! recap, a limit reminder, Keep awake about to let go.
use super::{
    alert_recipients, on_screen_devices, push_collapse_id, scoped_devices, send_alerts, PushDevice,
    RemoteHub,
};
use crate::remotestore::load_config;
use serde_json::json;
use std::sync::atomic::Ordering;

/// The payload of one the phone has no page for: it shows `title` and `body` as
/// given, and a tap opens the Mac's own page.
pub(super) fn words(server_id: &str, key: &str, title: &str, body: &str, ts: i64) -> String {
    json!({
        "serverId": server_id,
        "target": "keepAwake",
        "title": title,
        "body": body,
        "ts": ts,
        "key": key,
    })
    .to_string()
}

/// Sends the payload `build` makes from the server id and the time to every
/// phone that `wants` it and isn't showing the app right now. Sending one with
/// the same `key` again replaces it.
pub(super) fn send(
    hub: &RemoteHub,
    key: &str,
    wants: impl Fn(&PushDevice) -> bool,
    build: impl FnOnce(&str, i64) -> String,
) {
    send_in(hub, "", key, wants, build);
}

/// The same, about an agent in `project`: its next push replaces this one.
pub(super) fn send_in(
    hub: &RemoteHub,
    project: &str,
    key: &str,
    wants: impl Fn(&PushDevice) -> bool,
    build: impl FnOnce(&str, i64) -> String,
) {
    if !hub.inner.enabled.load(Ordering::Relaxed) || !hub.inner.running.load(Ordering::Relaxed) {
        return;
    }
    let connected = on_screen_devices(hub);
    let cfg = load_config();
    let server_id = cfg.flavor_server_id();
    let recipients: Vec<PushDevice> = alert_recipients(&scoped_devices(&cfg), &connected)
        .into_iter()
        .filter(|device| wants(device))
        .collect();
    if recipients.is_empty() {
        return;
    }
    let plaintext = build(&server_id, crate::status::now_millis());
    let collapse_id = push_collapse_id(&server_id, project, key);
    send_alerts(
        hub,
        cfg.effective_relay(),
        recipients,
        plaintext,
        collapse_id,
        (!project.is_empty()).then(|| (project.to_string(), key.to_string())),
    );
}

/// The same, to every phone that isn't showing the app right now.
pub(crate) fn send_all(hub: &RemoteHub, key: &str, build: impl FnOnce(&str, i64) -> String) {
    send(hub, key, |_| true, build);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_phone_shows_the_words_it_is_given() {
        let (title, body) = ("Freed 2 GB on Studio", "lpm cleaned up.");
        let sent: serde_json::Value =
            serde_json::from_str(&words("srv", "disk", title, body, 7)).unwrap();
        assert_eq!(sent["serverId"], "srv");
        assert_eq!(sent["target"], "keepAwake");
        assert_eq!(sent["title"], title);
        assert_eq!(sent["body"], body);
        assert_eq!(sent["key"], "disk");
        assert_eq!(sent["ts"], 7);
    }
}
