//! A tab passed between the computer and a phone: the phone's Show on <computer>
//! (`revealTerminal`) brings lpm forward with the tab selected, and the desktop
//! tab menu's Open on <phone> opens the tab on that phone — at once when the app
//! is on its screen, else through a notification whose tap opens it.
use super::{
    make_push_device, on_screen_devices, push_collapse_id, scoped_devices, send_alerts, RemoteHub,
};
use crate::remotepresence::display_name;
use crate::remotestore::{load_config, Device};
use crate::rt::AppHandle;
use crate::sys::MACHINE;
use serde_json::{json, Value};
use std::sync::atomic::Ordering;
use tauri::{Emitter, Manager, State};

/// The phone may send `revealTerminal`. Only a computer with a screen offers it.
pub(super) const FEATURE: &str = "revealTab";

/// Whether this computer has a window to bring forward.
pub(super) fn available() -> bool {
    !crate::sys::headless()
}

/// `revealTerminal`: bring the main window forward on the project and tab.
pub(super) fn reveal(app: &AppHandle, v: &Value) -> Value {
    let field = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or_default();
    let (project, id) = (field("project"), field("id"));
    if app.get_window("main").is_none() {
        return json!({ "t": "revealTerminal", "ok": false, "project": project,
            "error": format!("Open the lpm app on your {MACHINE} to see this tab there.") });
    }
    crate::lifecycle::show_main(app);
    if !project.is_empty() && !id.is_empty() {
        let _ = app.emit(
            "remote-reveal-terminal",
            json!({ "project": project, "id": id }),
        );
    }
    json!({ "t": "revealTerminal", "ok": true })
}

/// The frame that opens the tab on a phone showing the app.
fn open_frame(project: &str, id: &str) -> Value {
    json!({ "t": "openTab", "project": project, "id": id })
}

/// The sealed notification whose tap opens the tab, worded on the computer as
/// the other notices about it are.
fn push_payload(
    server_id: &str,
    project: &str,
    project_label: &str,
    id: &str,
    tab: &str,
    from: &str,
    ts: i64,
) -> String {
    json!({
        "serverId": server_id,
        "target": "openTab",
        "project": project,
        "projectLabel": project_label,
        "terminalId": id,
        "terminal": tab,
        "title": project_label,
        "body": format!("Tap to open “{tab}”, sent from {from}."),
        "ts": ts,
        "key": push_key(id),
    })
    .to_string()
}

fn push_key(id: &str) -> String {
    format!("openTab:{id}")
}

/// Whether the phone can be reached at all: its app is on screen, or it gave
/// this computer somewhere to send a notification.
fn reachable(device: &Device, on_screen: bool) -> bool {
    on_screen || (!device.apns_token.is_empty() && make_push_device(device).is_some())
}

/// The phones paired here that a tab can be opened on, as the Phone screen names them.
#[tauri::command(async)]
pub fn remote_tab_phones(hub: State<'_, RemoteHub>) -> Vec<Value> {
    if !hub.inner.enabled.load(Ordering::Relaxed) {
        return Vec::new();
    }
    let on_screen = on_screen_devices(&hub);
    scoped_devices(&load_config())
        .iter()
        .filter(|d| reachable(d, on_screen.contains(&d.id)))
        .map(|d| json!({ "id": d.id, "name": display_name(d) }))
        .collect()
}

/// Open a tab on one phone: straight away while it shows the app, else as a
/// notification. Sent whatever the phone's alert settings, since someone asked.
#[tauri::command(async)]
pub fn remote_open_on_phone(
    app: AppHandle,
    hub: State<'_, RemoteHub>,
    project: String,
    terminal_id: String,
    device: String,
) -> Result<(), String> {
    let cfg = load_config();
    let phone = scoped_devices(&cfg)
        .into_iter()
        .find(|d| d.id == device)
        .ok_or_else(|| "That phone isn't paired anymore.".to_string())?;
    if on_screen_devices(&hub).contains(&device)
        && send_to_device(&hub, &device, &open_frame(&project, &terminal_id))
    {
        return Ok(());
    }
    let running =
        hub.inner.enabled.load(Ordering::Relaxed) && hub.inner.running.load(Ordering::Relaxed);
    let push = make_push_device(&phone)
        .filter(|_| running && !phone.apns_token.is_empty())
        .ok_or_else(|| {
            format!(
                "{} isn't set up for notifications from this {MACHINE}.",
                display_name(&phone)
            )
        })?;
    let tab = super::terminal_label(&app, &terminal_id).unwrap_or_else(|| "this tab".into());
    let label = crate::config::project_display_name(&project);
    let server_id = cfg.flavor_server_id();
    let plaintext = push_payload(
        &server_id,
        &project,
        &label,
        &terminal_id,
        &tab,
        &super::server_name(),
        crate::status::now_millis(),
    );
    let collapse_id = push_collapse_id(&server_id, &project, &push_key(&terminal_id));
    send_alerts(
        &hub,
        cfg.effective_relay(),
        vec![push],
        plaintext,
        collapse_id,
        None,
    );
    Ok(())
}

/// Send a frame on the phone's live connections. False when it has none.
pub(super) fn send_to_device(hub: &RemoteHub, device: &str, frame: &Value) -> bool {
    let text = frame.to_string();
    let clients = hub.inner.clients.lock().unwrap();
    let mut sent = false;
    for c in clients.values().filter(|c| c.device_id == device) {
        sent |= c.tx.try_send(text.clone()).is_ok();
    }
    sent
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_push_opens_the_tab_it_names() {
        let v: Value = serde_json::from_str(&push_payload(
            "srv",
            "web",
            "Web",
            "lpm-3",
            "Claude",
            "MacBook Pro",
            9,
        ))
        .unwrap();
        assert_eq!(v["target"], "openTab");
        assert_eq!(v["serverId"], "srv");
        assert_eq!(v["project"], "web");
        assert_eq!(v["terminalId"], "lpm-3");
        assert_eq!(v["terminal"], "Claude");
        assert_eq!(v["title"], "Web");
        assert_eq!(v["body"], "Tap to open “Claude”, sent from MacBook Pro.");
        assert_eq!(v["key"], "openTab:lpm-3");
    }

    #[test]
    fn the_frame_names_the_project_and_tab() {
        assert_eq!(
            open_frame("web", "lpm-3"),
            json!({ "t": "openTab", "project": "web", "id": "lpm-3" })
        );
    }

    #[test]
    fn a_phone_needs_the_app_open_or_a_working_push_key() {
        let mut phone = Device {
            id: "d1".into(),
            ..Default::default()
        };
        assert!(reachable(&phone, true));
        assert!(!reachable(&phone, false));
        phone.apns_token = "abc".into();
        assert!(!reachable(&phone, false));
        phone.push_key =
            base64::Engine::encode(&base64::engine::general_purpose::STANDARD, [7u8; 32]);
        assert!(reachable(&phone, false));
    }
}
