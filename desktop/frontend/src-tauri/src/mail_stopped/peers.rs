// The notices of the computers connected to this one, read when one connects
// and whenever it says its list changed.
use super::{banner, changed, Notice, Shown};
use crate::peerclient::PeerClientHub;
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::sync::{Mutex, MutexGuard};
use std::time::Duration;
use tauri::Manager;

pub(crate) const LIST_CMD: &str = "mail_stopped";
pub(crate) const CLOSE_CMD: &str = "mail_stopped_close";
const LIST_WAIT: Duration = Duration::from_secs(10);

#[derive(Default)]
struct Listed {
    /// The latest read asked for: an older one that answers late is dropped.
    asked: u64,
    machine: String,
    notices: Vec<Notice>,
}

static PEERS: Mutex<BTreeMap<String, Listed>> = Mutex::new(BTreeMap::new());

fn peers() -> MutexGuard<'static, BTreeMap<String, Listed>> {
    PEERS.lock().unwrap_or_else(|e| e.into_inner())
}

pub(super) fn shown() -> Vec<Shown> {
    peers()
        .iter()
        .flat_map(|(slug, listed)| {
            listed.notices.iter().map(|n| Shown {
                id: n.id.clone(),
                title: n.title(&listed.machine),
                text: n.text.clone(),
                slug: Some(slug.clone()),
            })
        })
        .collect()
}

/// `slug` said its list changed, with the id of an account that just stopped.
pub(crate) fn from_peer(app: &AppHandle, slug: &str, payload: &Value) {
    refresh(app, slug, payload["id"].as_str().map(str::to_string));
}

/// Read `slug`'s notices again. Only `news` gets a banner here: the rest were
/// there before this computer connected.
pub(crate) fn refresh(app: &AppHandle, slug: &str, news: Option<String>) {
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
        let read = hub
            .invoke_within(&slug, LIST_CMD, json!({}), LIST_WAIT)
            .ok()
            .and_then(|v| serde_json::from_value::<Vec<Notice>>(v).ok());
        // No answer says nothing about what is there.
        let Some(notices) = read else {
            return;
        };
        let machine = hub.peer_alias(&slug);
        let fresh = news.and_then(|id| notices.iter().find(|n| n.id == id).cloned());
        if settle(&slug, asked, &machine, notices) {
            changed(&app);
        }
        if let Some(notice) = fresh {
            banner(&app, &notice, &machine);
        }
    });
}

/// Whether what's shown of `slug` changed.
fn settle(slug: &str, asked: u64, machine: &str, notices: Vec<Notice>) -> bool {
    let mut peers = peers();
    let Some(listed) = peers.get_mut(slug).filter(|l| l.asked == asked) else {
        return false;
    };
    let differs = listed.notices != notices || (listed.machine != machine && !notices.is_empty());
    listed.machine = machine.to_string();
    listed.notices = notices;
    differs
}

/// `slug` went away, so nothing here knows whether it listens again.
pub(crate) fn gone(app: &AppHandle, slug: &str) {
    if peers().remove(slug).is_some_and(|l| !l.notices.is_empty()) {
        changed(app);
    }
}

pub(super) fn close(app: &AppHandle, slug: &str, id: &str) {
    if let Some(listed) = peers().get_mut(slug) {
        listed.notices.retain(|n| n.id != id);
    }
    changed(app);
    if let Some(hub) = app.try_state::<PeerClientHub>() {
        let _ = hub.invoke_within(slug, CLOSE_CMD, json!({ "id": id }), LIST_WAIT);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn notice(id: &str) -> Notice {
        serde_json::from_value(json!({ "id": id, "account": "Support", "text": "Why." })).unwrap()
    }

    #[test]
    fn a_connected_computers_notice_names_it_and_a_late_answer_is_dropped() {
        let slug = "mail-stopped-test";
        peers().entry(slug.into()).or_default().asked = 2;
        assert!(!settle(slug, 1, "studio", vec![notice("old")]));
        assert!(settle(slug, 2, "studio", vec![notice("a")]));
        assert!(!settle(slug, 2, "studio", vec![notice("a")]));
        let own: Vec<Shown> = shown()
            .into_iter()
            .filter(|s| s.slug.as_deref() == Some(slug))
            .collect();
        peers().remove(slug);
        assert_eq!(own.len(), 1);
        assert_eq!(own[0].title, "Support on studio stopped listening for mail");
    }
}
