//! Agents shown live on a phone's Lock Screen: an iPhone's Live Activity, an
//! Android phone's ongoing notification. The phone starts it while it watches
//! this machine and registers it with `liveActivity`; from then on, whenever the
//! app is off screen, each burst of status changes seals a snapshot of the agents
//! at work here under the phone's push key and sends it through the push relay.
//! While agents work it goes again every few minutes even when nothing changed,
//! since the phone counts what it shows as out of date after ten without word.
//! The snapshot that finds nothing left at work ends it. An Android phone posts
//! its card from the first push; an iPhone that registered its push-to-start
//! token gets its Live Activity started from here when an agent sets to work
//! with none up, and hands back the new activity's token for the updates.
use super::{
    alerted, answer, dialog, load_config, on_screen_devices, post_relay, relay_client,
    scoped_devices, seal_push, Delivery, RemoteHub, PUSH_PLATFORM_FCM,
};
use crate::remotestore::Device;
use crate::rt::AppHandle;
use crate::status::{
    now_millis, StatusEntry, StatusStore, STATUS_DONE, STATUS_ERROR, STATUS_RUNNING, STATUS_WAITING,
};
use push::{holds, may_start, relay_body, retire, targets, Event, Hold, Route};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;
use tauri::Manager;

#[path = "live_push.rs"]
mod push;

/// The phone may send `liveActivity`.
pub(super) const FEATURE: &str = "liveActivity";
/// `liveActivity` also takes an iPhone's push-to-start token and `dismissed`,
/// and a registration without an activity token keeps the one held.
pub(super) const START_FEATURE: &str = "liveActivityStart";
/// The snapshots are kept fresh, and say when they stop being so (`staleAt`).
pub(super) const REFRESH_FEATURE: &str = "liveActivityRefresh";

/// A tool call is a Running and a Running again: one snapshot per burst.
const COALESCE: Duration = Duration::from_millis(800);
/// What the Lock Screen has room for.
const MAX_AGENTS: usize = 4;
/// A finished agent stays in the snapshot this long, so the last one done reads
/// as done rather than vanishing.
const RECENT_MS: i64 = 30 * 60 * 1000;
/// How long the final snapshot stays up once nothing is at work.
const LINGER_SECS: i64 = 15 * 60;
/// An unchanged snapshot is sent again after this long.
const REFRESH_MS: i64 = 4 * 60 * 1000;
/// A snapshot with nothing newer after it is out of date this long after it was
/// sent: two refreshes were missed.
const STALE_MS: i64 = 10 * 60 * 1000;
static PENDING: AtomicBool = AtomicBool::new(false);
static REFRESHING: AtomicBool = AtomicBool::new(false);

/// What a device was last sent, so an unchanged snapshot isn't resent until it's
/// due again.
struct Sent {
    digest: String,
    waiting: u64,
    at: i64,
}

impl Sent {
    fn says(&self, digest: &str, now: i64) -> bool {
        self.digest == digest && now - self.at < REFRESH_MS
    }
}

fn sent() -> &'static Mutex<HashMap<String, Sent>> {
    static SENT: OnceLock<Mutex<HashMap<String, Sent>>> = OnceLock::new();
    SENT.get_or_init(Default::default)
}

/// What a `liveActivity` frame asks for.
struct Registration<'a> {
    on: bool,
    /// The Live Activity's own push token.
    token: &'a str,
    /// An iPhone's push-to-start token.
    start_token: &'a str,
    env: &'a str,
    /// The Live Activity was swiped away.
    dismissed: bool,
}

/// Turn live updates on or off for this device. An iPhone names the Live
/// Activity's own push token, its push-to-start token, or both; an Android phone
/// is reached on its push token.
pub(super) fn register(hub: &RemoteHub, app: &AppHandle, device_id: &str, v: &Value) -> bool {
    let text = |key: &str| v.get(key).and_then(Value::as_str).unwrap_or_default();
    let reg = Registration {
        on: v.get("on").and_then(Value::as_bool).unwrap_or(false),
        token: text("token"),
        start_token: text("startToken"),
        env: text("env"),
        dismissed: v.get("dismissed").and_then(Value::as_bool).unwrap_or(false),
    };
    let stored = hub
        .update_config(|cfg| {
            cfg.devices
                .iter_mut()
                .find(|d| d.id == device_id)
                .is_some_and(|d| apply(d, &reg))
        })
        .unwrap_or(false);
    if stored {
        let mut holds = holds().lock().unwrap();
        // An activity just started from here already shows what it was sent.
        let started_here = reg.on
            && !reg.token.is_empty()
            && matches!(holds.get(device_id), Some(Hold::Started(_)));
        if !started_here {
            sent().lock().unwrap().remove(device_id);
        }
        if reg.on && reg.dismissed {
            holds.insert(device_id.to_string(), Hold::Dismissed);
        } else if !reg.on || !reg.token.is_empty() {
            holds.remove(device_id);
        }
        drop(holds);
        schedule(hub, app);
    }
    stored
}

fn apply(d: &mut Device, reg: &Registration) -> bool {
    if !reg.on || d.push_platform == PUSH_PLATFORM_FCM {
        d.live_token.clear();
        d.live_env.clear();
        d.live_start_token.clear();
        d.live_updates = reg.on;
        return true;
    }
    let hex = |t: &str| t.len() <= 200 && t.bytes().all(|b| b.is_ascii_hexdigit());
    let named = !reg.token.is_empty() || !reg.start_token.is_empty() || reg.dismissed;
    if !named
        || !hex(reg.token)
        || !hex(reg.start_token)
        || !matches!(reg.env, "production" | "sandbox")
    {
        return false;
    }
    if !reg.token.is_empty() || reg.dismissed {
        d.live_token = reg.token.to_string();
    }
    if !reg.start_token.is_empty() {
        d.live_start_token = reg.start_token.to_string();
    }
    d.live_env = reg.env.to_string();
    d.live_updates = true;
    true
}

/// Send fresh snapshots soon. Called on every status change and when a phone
/// leaves the screen, since from then on only these keep it current.
pub(super) fn schedule(hub: &RemoteHub, app: &AppHandle) {
    if !hub.inner.enabled.load(Ordering::Relaxed) || !hub.inner.running.load(Ordering::Relaxed) {
        return;
    }
    if PENDING.swap(true, Ordering::AcqRel) {
        return;
    }
    let (hub, app) = (hub.clone(), app.clone());
    std::thread::spawn(move || {
        std::thread::sleep(COALESCE);
        PENDING.store(false, Ordering::Release);
        send_all(&hub, &app);
    });
}

/// Send again once what a phone shows is due a refresh. One timer at a time, and
/// none once nothing is at work or no phone shows it.
fn refresh_later(hub: &RemoteHub, app: &AppHandle, shown: &[String], now: i64) {
    if REFRESHING.swap(true, Ordering::AcqRel) {
        return;
    }
    let wait = {
        let sent = sent().lock().unwrap();
        next_refresh(shown.iter().filter_map(|id| sent.get(id)), now)
    };
    let (hub, app) = (hub.clone(), app.clone());
    std::thread::spawn(move || {
        std::thread::sleep(wait);
        REFRESHING.store(false, Ordering::Release);
        schedule(&hub, &app);
    });
}

/// How long until the oldest of these is due again; one that couldn't be sent is
/// tried again in a minute.
fn next_refresh<'a>(sent: impl Iterator<Item = &'a Sent>, now: i64) -> Duration {
    let due = sent.map(|s| s.at).min().unwrap_or(now) + REFRESH_MS;
    Duration::from_millis((due - now).max(60_000) as u64)
}

fn send_all(hub: &RemoteHub, app: &AppHandle) {
    // A pass still on the network when the next burst comes in finishes first,
    // so a device can't be sent the same update twice.
    static SENDING: Mutex<()> = Mutex::new(());
    let _one_at_a_time = SENDING.lock().unwrap_or_else(|e| e.into_inner());
    let cfg = load_config();
    let server_id = cfg.flavor_server_id();
    // A started activity is named for this machine, so it needs its id.
    let mut targets = targets(
        &scoped_devices(&cfg),
        &on_screen_devices(hub),
        !server_id.is_empty(),
    );
    if targets.is_empty() {
        return;
    }
    let entries = app.state::<Arc<StatusStore>>().agent_entries();
    let live = entries
        .iter()
        .any(|(_, e)| matches!(e.value.as_str(), STATUS_WAITING | STATUS_RUNNING));
    let now = now_millis();
    {
        let mut holds = holds().lock().unwrap();
        targets.retain(|(dev, route)| {
            *route == Route::Update || may_start(&mut holds, &dev.id, live, now)
        });
    }
    if targets.is_empty() {
        return;
    }
    let labels = hub.inner.labels.lock().unwrap().clone();
    let mut snap = snapshot(&entries, &labels, now);
    if let Some(lead) = lead_permission_prompt(&entries, &snap) {
        if let Some(read) = lead_dialog(hub, app, lead) {
            snap["agents"][0]["dialog"] = read;
        }
    }
    let digest = snap.to_string();
    let waiting = snap["waiting"].as_u64().unwrap_or(0);
    let ended = !live;
    let Some(client) = relay_client() else {
        return;
    };
    let relay = cfg.effective_relay();
    let shown: Vec<String> = targets
        .iter()
        .filter(|(_, route)| live && *route == Route::Update)
        .map(|(dev, _)| dev.id.clone())
        .collect();
    for (dev, route) in targets {
        let previous_waiting = match sent().lock().unwrap().get(&dev.id) {
            Some(last) if route == Route::Update && last.says(&digest, now) => continue,
            last => last.map(|l| l.waiting),
        };
        // Nothing was at work when it was last told, and still nothing is.
        if ended && previous_waiting.is_none() {
            continue;
        }
        let event = match route {
            Route::Start => Event::Start(&server_id),
            Route::Update if ended => Event::End(dismiss_at(&snap)),
            Route::Update => Event::Update,
        };
        let urgent = route == Route::Start || ended || waiting > previous_waiting.unwrap_or(0);
        let mut plaintext = snap.clone();
        plaintext["serverId"] = json!(server_id);
        let at = now_millis();
        plaintext["ts"] = json!(at);
        let stale_at = live.then_some(at + STALE_MS);
        if let Some(stale_at) = stale_at {
            plaintext["staleAt"] = json!(stale_at);
        }
        let Some(blob) = seal_push(&dev.key, plaintext.to_string().as_bytes()) else {
            continue;
        };
        match post_relay(client, &relay, relay_body(&dev, blob, event, urgent, stale_at)) {
            Delivery::Sent if ended => {
                sent().lock().unwrap().remove(&dev.id);
                // An ended Live Activity's token is spent; the phone registers
                // the next one it starts.
                if dev.platform != PUSH_PLATFORM_FCM {
                    retire(hub, &dev);
                }
            }
            Delivery::Sent => {
                if route == Route::Start {
                    holds()
                        .lock()
                        .unwrap()
                        .insert(dev.id.clone(), Hold::Started(now));
                }
                let last = Sent {
                    digest: digest.clone(),
                    waiting,
                    at,
                };
                sent().lock().unwrap().insert(dev.id.clone(), last);
            }
            Delivery::Dead => {
                sent().lock().unwrap().remove(&dev.id);
                retire(hub, &dev);
            }
            Delivery::Failed => {}
        }
    }
    if !shown.is_empty() {
        refresh_later(hub, app, &shown, now_millis());
    }
}

/// The agents at work here, most urgent first: who waits on the user, the
/// longest wait first, then who is working and who finished lately, newest
/// first. `live` is false once nobody is at work.
fn snapshot(
    entries: &[(String, StatusEntry)],
    labels: &HashMap<String, String>,
    now: i64,
) -> Value {
    let rank = |value: &str| match value {
        STATUS_WAITING => 0,
        STATUS_RUNNING => 1,
        _ => 2,
    };
    let mut shown: Vec<&(String, StatusEntry)> = entries
        .iter()
        .filter(|(_, e)| match e.value.as_str() {
            STATUS_WAITING | STATUS_RUNNING => true,
            STATUS_DONE | STATUS_ERROR => now - finished_at(e) <= RECENT_MS,
            _ => false,
        })
        .collect();
    shown.sort_by(|(_, a), (_, b)| {
        let by_time = if a.value == STATUS_WAITING {
            a.timestamp.cmp(&b.timestamp)
        } else {
            b.timestamp.cmp(&a.timestamp)
        };
        rank(&a.value)
            .cmp(&rank(&b.value))
            .then(by_time)
            .then(a.key.cmp(&b.key))
    });
    let count = |value: &str| shown.iter().filter(|(_, e)| e.value == value).count();
    let (waiting, working) = (count(STATUS_WAITING), count(STATUS_RUNNING));
    let agents: Vec<Value> = shown
        .iter()
        .take(MAX_AGENTS)
        .map(|(project, e)| {
            json!({
                "project": project,
                "projectLabel": crate::config::project_display_name(project),
                "terminal": labels.get(&e.pane_id).cloned().unwrap_or_default(),
                "terminalId": e.pane_id,
                "key": e.key,
                "agent": crate::agentkind::AgentKind::of_key(&e.key).map(|k| k.id()).unwrap_or_default(),
                "state": e.value,
                "since": e.timestamp,
                "turnStart": e.turn_start,
                "endedAt": e.ended_at,
            })
        })
        .collect();
    json!({
        "live": waiting + working > 0,
        "waiting": waiting,
        "working": working,
        "agents": agents,
    })
}

/// The agent heading the snapshot when it waits on a permission prompt a
/// Waiting alert would offer Allow and Deny for. Its `dialog`, read off its
/// terminal's screen as the alert reads it, lets the Lock Screen offer them.
fn lead_permission_prompt<'a>(
    entries: &'a [(String, StatusEntry)],
    snap: &Value,
) -> Option<&'a StatusEntry> {
    let lead = snap["agents"].get(0)?;
    let (project, key) = (lead["project"].as_str()?, lead["key"].as_str()?);
    let (_, entry) = entries.iter().find(|(p, e)| p == project && e.key == key)?;
    let asks = entry.value == STATUS_WAITING && answer::offers_allow(&answer::actions(entry));
    (asks && !entry.pane_id.is_empty()).then_some(entry)
}

/// The screen is read once per Waiting: the updates other agents set off while
/// the prompt stays up reuse that read. One that found nothing to read is tried
/// again with the next of them, without waiting for the prompt to be drawn.
fn lead_dialog(hub: &RemoteHub, app: &AppHandle, lead: &StatusEntry) -> Option<Value> {
    static LAST: Mutex<LeadRead> = Mutex::new(LeadRead::new());
    let mut last = LAST.lock().unwrap_or_else(|e| e.into_inner());
    let within = match last.of(lead) {
        Some(Some(read)) => return Some(read.clone()),
        Some(None) => Duration::ZERO,
        None => dialog::ALERT_READ,
    };
    let read = dialog::for_alert(hub, app, &lead.pane_id, false, None, within);
    if let Some(read) = &read {
        alerted::note(&lead.pane_id, lead.timestamp, read);
    }
    last.keep(lead, read.clone());
    read
}

/// The last prompt read for the Lock Screen: its terminal, when its wait began,
/// and what it showed.
struct LeadRead {
    pane: String,
    since: i64,
    read: Option<Value>,
}

impl LeadRead {
    const fn new() -> Self {
        LeadRead {
            pane: String::new(),
            since: 0,
            read: None,
        }
    }

    /// What was read for `lead`'s wait, None when it's another's.
    fn of(&self, lead: &StatusEntry) -> Option<Option<&Value>> {
        (self.pane == lead.pane_id && self.since == lead.timestamp).then_some(self.read.as_ref())
    }

    fn keep(&mut self, lead: &StatusEntry, read: Option<Value>) {
        *self = LeadRead {
            pane: lead.pane_id.clone(),
            since: lead.timestamp,
            read,
        };
    }
}

fn finished_at(e: &StatusEntry) -> i64 {
    if e.ended_at > 0 {
        e.ended_at
    } else {
        e.timestamp
    }
}

/// When the final snapshot comes down, in unix seconds: after a while when it
/// still lists an agent, at once when it has none left to show.
fn dismiss_at(snap: &Value) -> i64 {
    let listed = snap["agents"].as_array().is_some_and(|a| !a.is_empty());
    now_millis() / 1000 + if listed { LINGER_SECS } else { 0 }
}

#[cfg(test)]
#[path = "live_tests.rs"]
mod tests;
