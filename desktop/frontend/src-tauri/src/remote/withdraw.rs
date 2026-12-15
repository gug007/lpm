// Taking back what phones were told about an agent once that's over: its
// notification, widget row and reminders, with one silent push. Only phones
// that may hold something about it are told. One that was pushed about it is
// told at once, as a silent push sent any later could arrive after a newer
// alert about the same key and take it back. One that only linked up while it
// was there may hold just what its open app made of it, so that waits a moment
// for others to end and goes in one push per phone.
use super::{
    make_push_device, post_push, push_fit, relay_body, relay_client, scoped_devices, seal_push,
    PushDevice, RemoteHub,
};
use crate::remotestore::{load_config, Device};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::{mpsc, Mutex};
use std::time::Duration;

/// How long a linked phone's withdrawals gather before they go.
const GATHER: Duration = Duration::from_secs(2);

/// A status key of a project.
pub(super) type Key = (String, String);

/// Withdrawals per phone.
type Due = HashMap<String, Vec<Key>>;

#[derive(Default)]
pub(super) struct Withdrawals {
    state: Mutex<State>,
}

#[derive(Default)]
struct State {
    /// Projects whose statuses this Mac has looked at since it started.
    seen: HashSet<String>,
    /// For each key, the phones that may hold something about it.
    holders: HashMap<Key, Holders>,
    /// The linked phones' withdrawals gathering.
    pending: Due,
    gathering: bool,
}

#[derive(Default)]
struct Holders {
    /// It was there before this Mac started, so any phone may have been pushed about it.
    everyone: bool,
    pushed: HashSet<String>,
    linked: HashSet<String>,
}

/// What a key ending comes to.
#[derive(Debug, Default, PartialEq)]
pub(super) struct Ended {
    /// To send now: each pushed phone's withdrawals, with what was gathering for it.
    now: Due,
    /// The gathering has just begun, so it needs its timer.
    gather: bool,
}

fn add(due: &mut Due, device: &str, key: &Key) {
    let keys = due.entry(device.to_string()).or_default();
    if !keys.contains(key) {
        keys.push(key.clone());
    }
}

impl Withdrawals {
    /// `keys` of `project` began or changed, while `connected` phones were linked.
    pub(super) fn appeared(&self, project: &str, keys: &[String], connected: &HashSet<String>) {
        let mut st = self.state.lock().unwrap();
        let first = st.seen.insert(project.to_string());
        for key in keys {
            let held = st
                .holders
                .entry((project.to_string(), key.clone()))
                .or_insert_with(|| Holders {
                    everyone: first,
                    ..Default::default()
                });
            held.linked.extend(connected.iter().cloned());
        }
    }

    /// A phone linked up while these keys were there: it may show them.
    pub(super) fn connected(&self, device: &str) {
        let mut st = self.state.lock().unwrap();
        for held in st.holders.values_mut() {
            held.linked.insert(device.to_string());
        }
    }

    /// An alert about `key` of `project` is about to go to `device`. It replaces
    /// what the phone shows about that key, so a withdrawal of it gathering for
    /// the phone is dropped: sent now, it could arrive after the alert.
    pub(super) fn alerted(&self, project: &str, key: &str, device: &str) {
        let mut st = self.state.lock().unwrap();
        let key = (project.to_string(), key.to_string());
        if let Some(pending) = st.pending.get_mut(device) {
            pending.retain(|k| *k != key);
            if pending.is_empty() {
                st.pending.remove(device);
            }
        }
        st.holders.entry(key).or_default().pushed.insert(device.to_string());
    }

    /// `keys` of `project` are over: each phone that may hold one is to be told,
    /// `everyone` being every phone this Mac pushes to.
    fn ended(&self, project: &str, keys: &[String], everyone: &[String]) -> Ended {
        let mut st = self.state.lock().unwrap();
        let mut now = Due::new();
        let mut later = Due::new();
        for key in keys {
            let key = (project.to_string(), key.clone());
            let held = st.holders.remove(&key).unwrap_or(Holders {
                everyone: true,
                ..Default::default()
            });
            let pushed: HashSet<&String> = if held.everyone {
                everyone.iter().collect()
            } else {
                held.pushed.iter().collect()
            };
            for device in &pushed {
                add(&mut now, device, &key);
            }
            for device in held.linked.iter().filter(|d| !pushed.contains(d)) {
                add(&mut later, device, &key);
            }
        }
        let devices: Vec<String> = now.keys().cloned().collect();
        for device in devices {
            for key in st.pending.remove(&device).unwrap_or_default() {
                add(&mut now, &device, &key);
            }
        }
        for (device, keys) in later {
            let into = if now.contains_key(&device) { &mut now } else { &mut st.pending };
            for key in &keys {
                add(into, &device, key);
            }
        }
        let gather = !st.pending.is_empty() && !st.gathering;
        st.gathering |= gather;
        Ended { now, gather }
    }

    fn take(&self, ending: bool) -> Due {
        let mut st = self.state.lock().unwrap();
        if ending {
            st.gathering = false;
        }
        std::mem::take(&mut st.pending)
    }
}

/// Withdraw `keys` of `project` from the phones that may hold them, `scoped`
/// being every phone this Mac pushes to.
pub(super) fn vanished(hub: &RemoteHub, project: &str, keys: &[String], scoped: &[Device]) {
    let everyone: Vec<String> = scoped.iter().map(|d| d.id.clone()).collect();
    let Ended { now, gather } = hub.inner.withdrawals.ended(project, keys, &everyone);
    if !now.is_empty() {
        let hub = hub.clone();
        std::thread::spawn(move || send(&hub, now));
    }
    if gather {
        let hub = hub.clone();
        std::thread::spawn(move || {
            std::thread::sleep(GATHER);
            send(&hub, hub.inner.withdrawals.take(true));
        });
    }
}

/// Lpm is quitting, the Mac going to sleep or the phone server turning off: send
/// what's gathering, waiting at most `wait` for it.
pub(super) fn send_now(hub: &RemoteHub, wait: Duration) {
    let pending = hub.inner.withdrawals.take(false);
    if pending.is_empty() {
        return;
    }
    let (done, sent) = mpsc::channel();
    let hub = hub.clone();
    std::thread::spawn(move || {
        send(&hub, pending);
        let _ = done.send(());
    });
    let _ = sent.recv_timeout(wait);
}

/// Sent whatever the phone server is doing now: each was due while it ran.
fn send(hub: &RemoteHub, pending: Due) {
    if pending.is_empty() {
        return;
    }
    let cfg = load_config();
    let pushes = plan(&pending, &scoped_devices(&cfg), &cfg.flavor_server_id());
    if pushes.is_empty() {
        return;
    }
    let Some(client) = relay_client() else {
        return;
    };
    let relay = cfg.effective_relay();
    for (dev, payloads) in pushes {
        for plaintext in payloads {
            let Some(blob) = seal_push(&dev.key, plaintext.as_bytes()) else {
                continue;
            };
            if post_push(client, &relay, hub, &dev.id, relay_body(&dev, blob, None, true)) {
                break;
            }
        }
    }
}

/// The pushes to send: each phone with something pending, a token and a key,
/// with its withdrawals in as few pushes as fit. A phone showing the app is told
/// too: the app may show another Mac, and the widget holds every Mac's rows.
fn plan(
    pending: &Due,
    devices: &[Device],
    server_id: &str,
) -> Vec<(PushDevice, Vec<String>)> {
    devices
        .iter()
        .filter(|d| !d.apns_token.is_empty())
        .filter_map(|d| {
            let keys = pending.get(&d.id)?;
            Some((make_push_device(d)?, payloads(server_id, keys)))
        })
        .collect()
}

/// The sealed plaintexts that withdraw `keys`, each within what a push carries.
pub(super) fn payloads(server_id: &str, keys: &[Key]) -> Vec<String> {
    let entry = |(project, key): &Key| json!({ "project": project, "key": key });
    let payload = |clear: Vec<Value>| json!({ "serverId": server_id, "clear": clear }).to_string();
    let base = payload(Vec::new()).len();
    let mut out = Vec::new();
    let (mut batch, mut size) = (Vec::new(), base);
    for key in keys {
        let entry = entry(key);
        let len = entry.to_string().len() + 1;
        if !batch.is_empty() && size + len > push_fit::PLAINTEXT_BYTES {
            out.push(payload(std::mem::take(&mut batch)));
            size = base;
        }
        size += len;
        batch.push(entry);
    }
    if !batch.is_empty() {
        out.push(payload(batch));
    }
    out
}

#[cfg(test)]
#[path = "withdraw_tests.rs"]
mod tests;
