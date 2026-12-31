//! What automatic cleanup freed, and that this computer's disk is getting full,
//! on the phones that want to know. A tap on the second shows the card that frees
//! space from there (disk_free.rs).
use super::{mac_alert, RemoteHub};
use crate::rt::AppHandle;
use serde_json::json;
use tauri::Manager;

/// One for both, so what was freed takes the place of the disk being full.
const KEY: &str = "disk";

fn cleaned_title(machine: &str, title: &str) -> String {
    format!("{title} on {machine}")
}

fn low_title(machine: &str) -> String {
    format!("{machine} is low on disk space")
}

/// `title` and `body` as this computer's own banner has them.
pub(crate) fn push_disk_cleaned(app: &AppHandle, title: &str, body: &str) {
    let title = cleaned_title(&crate::sys::machine_name(), title);
    send(app, &title, body, false);
}

/// `body` says how much is free and what makes room there.
pub(crate) fn push_disk_low(app: &AppHandle, body: &str) {
    send(app, &low_title(&crate::sys::machine_name()), body, true);
}

/// `low` for the phones that have the card: an older one opens the Mac's page.
fn payload(server_id: &str, title: &str, body: &str, low: bool, ts: i64) -> String {
    let mut payload = mac_alert::words(server_id, KEY, title, body, ts);
    if low {
        payload["low"] = json!(true);
    }
    payload.to_string()
}

fn send(app: &AppHandle, title: &str, body: &str, low: bool) {
    let Some(hub) = app.try_state::<RemoteHub>() else {
        return;
    };
    mac_alert::send(
        hub.inner(),
        KEY,
        |device| device.push_disk,
        |server_id, ts| payload(server_id, title, body, low, ts),
    );
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    #[test]
    fn both_say_which_computer_it_is() {
        assert_eq!(
            cleaned_title("Studio", "Freed 12.4 GB"),
            "Freed 12.4 GB on Studio"
        );
        assert_eq!(low_title("Studio"), "Studio is low on disk space");
    }

    #[test]
    fn only_a_full_disk_is_marked_for_the_card() {
        let low: Value = serde_json::from_str(&payload("s", "t", "b", true, 1)).unwrap();
        assert_eq!(low["low"], true);
        assert_eq!(
            (&low["target"], &low["key"]),
            (&json!("keepAwake"), &json!(KEY))
        );
        let cleaned: Value = serde_json::from_str(&payload("s", "t", "b", false, 1)).unwrap();
        assert!(cleaned.get("low").is_none());
    }
}
