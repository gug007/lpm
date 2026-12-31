//! A mail account on this Mac stopped listening (mail_stopped.rs), on the phones
//! that want to know of automations that fail.
use super::{mac_alert, RemoteHub};
use crate::rt::AppHandle;
use tauri::Manager;

pub(crate) fn push_mail_stopped(app: &AppHandle, id: &str, title: &str, body: &str) {
    let Some(hub) = app.try_state::<RemoteHub>() else {
        return;
    };
    let key = format!("mail:{id}");
    mac_alert::send(
        hub.inner(),
        &key,
        |device| device.push_automation_error,
        |server_id, ts| mac_alert::words(server_id, &key, title, body, ts).to_string(),
    );
}
