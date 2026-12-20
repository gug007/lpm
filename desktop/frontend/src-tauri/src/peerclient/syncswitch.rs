//! The config-sync switch two paired computers share.
//!
//! Each side keeps its own `autoSync` for the other, and either one alone keeps
//! both in step, so turning it off on one computer has to turn it off on the
//! other. A machine says where its switch stands when the two connect and when
//! someone flips it, and the later choice wins.
//!
//! Synced config runs commands (automations, actions), so a computer can turn
//! the switch on here only when it is signed in to this one, which already lets
//! it run things here. One this computer merely opens can only turn it off.
//!
//! It is meant to be on, but the first sync with a computer waits for a yes: it
//! replaces config and copies signing keys and the Telegram bot's token, so the
//! person here sees what would change before it runs (FirstSyncPrompt.tsx).
use super::{autosync_engine, emit_state_changed, is_linux_host, PeerClientHub, PeerConn};
use crate::peer::{self, PeerConfig, PeerDevice, PeerEntry, PeerHub};
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::sync::atomic::Ordering;
use tauri::{Manager, State};

/// Whether to ask about sync with this computer: the two never synced and
/// nobody has chosen on either of them. A server is never asked about.
pub(super) fn offered(entry: &PeerEntry) -> bool {
    !entry.auto_sync && entry.auto_sync_at == 0 && entry.last_sync_at == 0 && !is_linux_host(entry)
}

/// A machine paired again keeps what was chosen for it `before`.
pub(super) fn carry_over(entry: &mut PeerEntry, before: &PeerEntry) {
    entry.auto_sync = before.auto_sync;
    entry.auto_sync_at = before.auto_sync_at;
    entry.last_sync_at = before.last_sync_at;
}

fn choose(entry: &mut PeerEntry, on: bool, at: i64) {
    entry.auto_sync = on;
    entry.auto_sync_at = at;
}

/// How the other machine reached this one to say where its switch stands.
#[derive(Clone, Copy, PartialEq)]
enum Side {
    /// Signed in here with a token this computer gave it.
    Device,
    /// Opened from here.
    Host,
}

/// Take the other machine's choice when it is the later one. A time still to
/// come counts as `now`, or no later choice made here could win over it.
fn adopt(entry: &mut PeerEntry, v: &Value, from: Side, now: i64) -> bool {
    let (Some(on), Some(at)) = (v["on"].as_bool(), v["at"].as_i64()) else {
        return false;
    };
    let at = at.min(now);
    if at <= entry.auto_sync_at || (on && !entry.auto_sync && from == Side::Host) {
        return false;
    }
    choose(entry, on, at);
    true
}

/// Where the switch stands here; none until someone chose.
fn stance(entry: &PeerEntry) -> Option<Value> {
    (entry.auto_sync_at > 0).then(|| json!({ "on": entry.auto_sync, "at": entry.auto_sync_at }))
}

fn frame(entry: &PeerEntry) -> Option<String> {
    let mut v = stance(entry)?;
    v["t"] = json!("autoSync");
    Some(v.to_string())
}

/// Whether the computer this one opens and the one that opens it are the same.
fn same_machine(peer: &PeerEntry, device: &PeerDevice) -> bool {
    !peer.host_id.is_empty() && peer.host_id == device.host_id
}

/// This machine's own entry for the computer that signed in as `device_id`,
/// when it opens that one too.
fn peer_of_device<'a>(cfg: &'a PeerConfig, device_id: &str) -> Option<&'a PeerEntry> {
    let device = cfg.host.devices.iter().find(|d| d.id == device_id)?;
    cfg.peers.iter().find(|p| same_machine(p, device))
}

/// The host's switch for a computer signing in, sent in its `ready`.
pub(crate) fn for_device(app: &AppHandle, device_id: &str) -> Option<Value> {
    let hub = app.state::<PeerClientHub>();
    let cfg = hub.inner.config.lock().unwrap();
    peer_of_device(&cfg, device_id).and_then(stance)
}

/// A computer that opens this one says where its switch stands.
pub(crate) fn take_from_device(app: &AppHandle, device_id: &str, v: &Value) {
    let hub = app.state::<PeerClientHub>();
    let slug = {
        let cfg = hub.inner.config.lock().unwrap();
        peer_of_device(&cfg, device_id).map(|p| p.slug.clone())
    };
    if let Some(slug) = slug {
        take(&hub, &slug, v, Side::Device);
    }
}

/// The computer this one opens as `slug` says where its switch stands.
pub(super) fn take_from_host(hub: &PeerClientHub, slug: &str, v: &Value) {
    take(hub, slug, v, Side::Host);
}

fn take(hub: &PeerClientHub, slug: &str, v: &Value, from: Side) {
    let on = {
        let mut cfg = hub.inner.config.lock().unwrap();
        let Some(entry) = cfg.peers.iter_mut().find(|p| p.slug == slug) else {
            return;
        };
        if !adopt(entry, v, from, crate::status::now_millis()) {
            return;
        }
        let on = entry.auto_sync;
        let snapshot = cfg.clone();
        drop(cfg);
        let _ = peer::save_config(&snapshot);
        on
    };
    changed(hub, slug, on);
}

fn changed(hub: &PeerClientHub, slug: &str, on: bool) {
    if on {
        if let Some(engine) = autosync_engine(hub.app().as_ref()) {
            engine.notify_auto_enabled(slug);
        }
    }
    emit_state_changed(hub);
}

/// Whether the machine behind `conn` syncs its own edits with this one: the two
/// share the switch, it is on, and that machine is connected here to do it.
pub(super) fn sends_its_own_changes(app: &AppHandle, conn: &PeerConn) -> bool {
    if !conn.shares_sync_switch.load(Ordering::Relaxed) {
        return false;
    }
    let entry = app.state::<PeerClientHub>().peer_entry(&conn.slug);
    entry.is_some_and(|p| {
        p.auto_sync
            && p.auto_sync_at > 0
            && !p.host_id.is_empty()
            && peer::paired_devices(app)
                .iter()
                .any(|(host_id, _, connected)| *connected && *host_id == p.host_id)
    })
}

/// Tell the machine `slug` where the switch stands here, over whichever of the
/// two connections is up.
pub(super) fn announce(hub: &PeerClientHub, slug: &str) {
    let (frame, device) = {
        let cfg = hub.inner.config.lock().unwrap();
        let Some(entry) = cfg.peers.iter().find(|p| p.slug == slug) else {
            return;
        };
        let Some(frame) = frame(entry) else { return };
        let device = cfg.host.devices.iter().find(|d| same_machine(entry, d));
        (frame, device.map(|d| d.id.clone()))
    };
    if let (Some(app), Some(device)) = (hub.app(), device) {
        app.state::<PeerHub>().send_to_device(&device, &frame);
    }
    hub.send_to(slug, frame);
}

/// Turn unattended config sync with one machine on or off, on both of them. On
/// reconciles now if it can; the engine keeps the two in sync from then on.
#[tauri::command(async)]
pub fn peer_set_auto_sync(
    hub: State<'_, PeerClientHub>,
    slug: String,
    enabled: bool,
) -> Result<Value, String> {
    {
        let mut cfg = hub.inner.config.lock().unwrap();
        if let Some(p) = cfg.peers.iter_mut().find(|p| p.slug == slug) {
            choose(p, enabled, crate::status::now_millis());
        }
        let snapshot = cfg.clone();
        drop(cfg);
        peer::save_config(&snapshot)?;
    }
    announce(&hub, &slug);
    changed(&hub, &slug, enabled);
    Ok(hub.peers_state())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::peer::{HostConfig, PeerDevice};

    fn entry(host_id: &str) -> PeerEntry {
        PeerEntry {
            slug: "aabbccdd".into(),
            host_id: host_id.into(),
            ..Default::default()
        }
    }

    #[test]
    fn a_new_computer_is_offered_sync_and_one_paired_again_keeps_its_choice() {
        assert!(offered(&entry("studio")));

        let mut off = entry("studio");
        choose(&mut off, false, 5);
        let mut again = entry("studio");
        carry_over(&mut again, &off);
        assert!(!offered(&again) && !again.auto_sync);

        // Someone who synced by hand before there was a choice isn't asked.
        let mut by_hand = entry("studio");
        by_hand.last_sync_at = 3;
        let mut again = entry("studio");
        carry_over(&mut again, &by_hand);
        assert!(!offered(&again));

        let mut server = entry("box");
        server.platform = "linux".into();
        assert!(!offered(&server));
        server.headless = Some(false);
        assert!(offered(&server));
    }

    #[test]
    fn the_later_choice_wins_on_both_computers() {
        let mut here = entry("studio");
        let mut says = |on: bool, at: i64| {
            let took = adopt(&mut here, &json!({ "on": on, "at": at }), Side::Device, 100);
            (took, here.auto_sync, offered(&here))
        };
        assert_eq!(says(true, 10), (true, true, false));
        assert_eq!(says(false, 10), (false, true, false));
        assert_eq!(says(false, 9), (false, true, false));
        assert_eq!(says(false, 11), (true, false, false));
        assert!(!adopt(&mut here, &Value::Null, Side::Device, 100));
    }

    #[test]
    fn a_computer_opened_from_here_can_turn_sync_off_but_not_on() {
        let on = json!({ "on": true, "at": 10 });
        let mut never_chose = entry("studio");
        assert!(!adopt(&mut never_chose, &on, Side::Host, 100));
        assert!(!never_chose.auto_sync);
        assert!(offered(&never_chose), "the person here is still asked");

        let mut said_no = entry("studio");
        choose(&mut said_no, false, 5);
        assert!(!adopt(&mut said_no, &on, Side::Host, 100));
        assert!(!said_no.auto_sync);

        let mut said_yes = entry("studio");
        choose(&mut said_yes, true, 5);
        assert!(adopt(&mut said_yes, &on, Side::Host, 100));
        assert!(said_yes.auto_sync);
        let off = json!({ "on": false, "at": 11 });
        assert!(adopt(&mut said_yes, &off, Side::Host, 100));
        assert!(!said_yes.auto_sync);
    }

    #[test]
    fn a_choice_from_the_future_does_not_outlast_one_made_here() {
        let mut here = entry("studio");
        let off = json!({ "on": false, "at": i64::MAX });
        assert!(adopt(&mut here, &off, Side::Host, 100));
        assert_eq!(here.auto_sync_at, 100);
        let on = json!({ "on": true, "at": 101 });
        assert!(adopt(&mut here, &on, Side::Device, 101));
        assert!(here.auto_sync);
    }

    #[test]
    fn nothing_is_said_before_anyone_chose() {
        let mut old = entry("studio");
        old.auto_sync = true;
        assert_eq!(stance(&old), None);
        assert_eq!(frame(&old), None);
        choose(&mut old, false, 7);
        let said: Value = serde_json::from_str(&frame(&old).unwrap()).unwrap();
        assert_eq!(said, json!({ "t": "autoSync", "on": false, "at": 7 }));
    }

    #[test]
    fn a_computers_switch_is_found_by_the_machine_it_is() {
        let cfg = PeerConfig {
            host: HostConfig {
                devices: vec![
                    PeerDevice {
                        id: "d1".into(),
                        host_id: "studio".into(),
                        ..Default::default()
                    },
                    PeerDevice {
                        id: "d2".into(),
                        ..Default::default()
                    },
                ],
                ..Default::default()
            },
            peers: vec![entry(""), entry("studio")],
            ..Default::default()
        };
        let found = |id| peer_of_device(&cfg, id).map(|p| p.host_id.as_str());
        assert_eq!(found("d1"), Some("studio"));
        assert_eq!(found("d2"), None);
        assert_eq!(found("d3"), None);
    }
}
