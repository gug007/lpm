//! A mail account on this Mac stopped listening (mail_stopped.rs), on the phones
//! that want to know of automations that fail.
use super::{mac_alert, RemoteHub};
use crate::rt::AppHandle;
use serde_json::json;
use tauri::Manager;

fn payload(server_id: &str, key: &str, title: &str, body: &str, ts: i64) -> String {
    json!({
        "serverId": server_id,
        // Phones have no page for mail accounts. This shows `title` and `body` as
        // given, and a tap opens the Mac's own page.
        "target": "keepAwake",
        "title": title,
        "body": body,
        "ts": ts,
        "key": key,
    })
    .to_string()
}

pub(crate) fn push_mail_stopped(app: &AppHandle, id: &str, title: &str, body: &str) {
    let Some(hub) = app.try_state::<RemoteHub>() else {
        return;
    };
    let key = format!("mail:{id}");
    mac_alert::send(
        hub.inner(),
        &key,
        |device| device.push_automation_error,
        |server_id, ts| payload(server_id, &key, title, body, ts),
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_phone_shows_the_words_it_is_given() {
        let sent: serde_json::Value = serde_json::from_str(&payload(
            "srv",
            "mail:a",
            "Support on Studio stopped listening for mail",
            "Gmail no longer accepts its app password.",
            7,
        ))
        .unwrap();
        assert_eq!(sent["target"], "keepAwake");
        assert_eq!(
            sent["title"],
            "Support on Studio stopped listening for mail"
        );
        assert_eq!(sent["key"], "mail:a");
    }
}
