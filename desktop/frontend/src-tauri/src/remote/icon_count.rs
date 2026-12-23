//! The number on a phone's app icon: how many agents here wait on the user. A
//! phone that shows it (`count` in its registration's `notify`) gets it sealed in
//! every agent alert and withdrawal, counted as each is sent, so its icon is right
//! while its app is closed. It covers what the phone lists and hears about: a
//! project set to Off there isn't in it, nor the global Terminals, nor an approval
//! still held back for Codex's reviewer.
use super::{
    codex_auto_review_enabled, is_codex_waiting, make_push_device, notify_levels, scoped_devices,
    withdraw::Key, PushDevice, RemoteHub, CODEX_WAITING_PUSH_GRACE,
};
use crate::remotestore::load_config;
use crate::rt::AppHandle;
use crate::status::{now_millis, StatusEntry, StatusStore, STATUS_WAITING};
use serde_json::{json, Value};
use std::collections::HashSet;
use std::sync::{Arc, OnceLock};
use tauri::Manager;

/// This computer keeps the count on a phone's icon current.
pub(super) const FEATURE: &str = "iconCount";

#[derive(Default)]
pub(super) struct IconCount {
    app: OnceLock<AppHandle>,
}

/// How many agents wait, and when they were counted: pushes can arrive out of
/// order, and the phone keeps the number counted last.
#[derive(Debug, Clone, Copy, PartialEq)]
pub(super) struct Count {
    pub(super) waiting: usize,
    pub(super) at: i64,
}

impl Count {
    pub(super) fn none() -> Self {
        Count {
            waiting: 0,
            at: now_millis(),
        }
    }

    pub(super) fn write(&self, payload: &mut Value) {
        payload["waiting"] = json!(self.waiting);
        payload["waitingAt"] = json!(self.at);
    }
}

pub(super) fn install(hub: &RemoteHub, app: &AppHandle) {
    let _ = hub.inner.icon_count.app.set(app.clone());
}

/// The count to send `dev` now; None for a phone that doesn't show one.
pub(super) fn of(hub: &RemoteHub, dev: &PushDevice) -> Option<Count> {
    if !dev.counts() {
        return None;
    }
    // Held before it's counted, so an agent that stops waiting in between either
    // isn't counted or has its end told to this phone.
    hub.inner.withdrawals.counted(&dev.id, &heard(hub, dev)?.keys);
    count(hub, dev)
}

fn count(hub: &RemoteHub, dev: &PushDevice) -> Option<Count> {
    let at = now_millis();
    Some(Count {
        waiting: heard(hub, dev)?.tabs,
        at,
    })
}

/// The count for the linked phone that just registered as `device_id`, which its
/// link already has told of each agent that stops waiting.
pub(super) fn registered(hub: &RemoteHub, device_id: &str) -> Option<Count> {
    let device = {
        let cfg = hub.inner.config.lock().unwrap();
        cfg.devices.iter().find(|d| d.id == device_id)?.clone()
    };
    let dev = make_push_device(&device).filter(PushDevice::counts)?;
    count(hub, &dev)
}

/// The phones whose icon counts an agent here.
pub(super) fn shown_on(hub: &RemoteHub) -> Vec<String> {
    scoped_devices(&load_config())
        .iter()
        .filter(|d| !d.apns_token.is_empty())
        .filter_map(make_push_device)
        .filter(|dev| dev.counts() && heard(hub, dev).is_some_and(|h| h.tabs > 0))
        .map(|dev| dev.id)
        .collect()
}

#[derive(Debug, Default, PartialEq)]
struct Heard {
    keys: Vec<Key>,
    tabs: usize,
}

fn heard(hub: &RemoteHub, dev: &PushDevice) -> Option<Heard> {
    let app = hub.inner.icon_count.app.get()?;
    let entries = app.try_state::<Arc<StatusStore>>()?.agent_entries();
    Some(waiting(
        &entries,
        &dev.projects,
        now_millis(),
        codex_auto_review_enabled,
    ))
}

/// The agents waiting on the user, a tab at a time as the lists show them.
fn waiting(
    entries: &[(String, StatusEntry)],
    projects: &notify_levels::ProjectLevels,
    now: i64,
    auto_reviewed: impl FnOnce() -> bool,
) -> Heard {
    let recent = |e: &StatusEntry| {
        is_codex_waiting(&e.key, &e.value)
            && now - e.timestamp < CODEX_WAITING_PUSH_GRACE.as_millis() as i64
    };
    let waits: Vec<_> = entries
        .iter()
        .filter(|(_, e)| e.value == STATUS_WAITING && !e.revived)
        .filter(|(project, _)| project != crate::config::RESERVED_PROJECT_NAME)
        .filter(|(project, _)| notify_levels::allows(projects, project, true))
        .collect();
    let held = waits.iter().any(|(_, e)| recent(e)) && auto_reviewed();
    let mut tabs = HashSet::new();
    let mut keys = Vec::new();
    for (project, e) in waits.into_iter().filter(|(_, e)| !(held && recent(e))) {
        tabs.insert((project, &e.pane_id));
        keys.push((project.clone(), e.key.clone()));
    }
    let tabs = tabs.len();
    Heard { keys, tabs }
}

#[cfg(test)]
#[path = "icon_count_tests.rs"]
mod tests;
