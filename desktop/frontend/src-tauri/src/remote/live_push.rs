//! Where the Lock Screen agents' pushes go and what each does: updates to what
//! is up, on its own token, or, for an iPhone with none up, a start through the
//! push-to-start token it registered; and holding the next start back while the
//! phone hasn't handed back the last one's token, or after it was swiped away.
use super::super::{
    clear_push_token, make_push_device, relay_envelope, PushDevice, RemoteHub, PUSH_PLATFORM_FCM,
};
use crate::remotestore::Device;
use serde_json::json;
use std::collections::{HashMap, HashSet};
use std::sync::{Mutex, OnceLock};

/// How a device's Lock Screen agents are kept current.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) enum Route {
    /// Pushes to what is up: an iPhone's Live Activity, an Android phone's card.
    Update,
    /// An iPhone with no Live Activity up gets one started.
    Start,
}

/// What a push does to the Lock Screen agents.
pub(super) enum Event<'a> {
    Update,
    /// Ends them, coming down at this unix second.
    End(i64),
    /// Starts an iPhone's Live Activity for the machine with this id.
    Start(&'a str),
}

/// The devices to keep current, each addressed by the token its pushes go to:
/// an iPhone's Live Activity token or, with none up and `can_start`, its
/// push-to-start token; an Android phone's own push token.
pub(super) fn targets(
    devices: &[Device],
    on_screen: &HashSet<String>,
    can_start: bool,
) -> Vec<(PushDevice, Route)> {
    devices
        .iter()
        .filter(|d| d.live_updates && !on_screen.contains(&d.id))
        .filter_map(|d| {
            let mut device = make_push_device(d)?;
            let mut route = Route::Update;
            if d.push_platform != PUSH_PLATFORM_FCM {
                device.token = d.live_token.clone();
                device.env = d.live_env.clone();
                if device.token.is_empty() && can_start {
                    device.token = d.live_start_token.clone();
                    route = Route::Start;
                }
            }
            (!device.token.is_empty()).then_some((device, route))
        })
        .collect()
}

/// The relay body for one push, to the token `targets` addressed. A start names
/// the machine the activity is for, as the app's own activities do; everything
/// else about it stays sealed. `urgent` asks for immediate delivery — something
/// newly waits on the user, or it started or ended — and the rest go at a lower
/// priority, which APNs budgets less tightly. After `stale_at`, in unix millis, an
/// iPhone shows it as out of date.
pub(super) fn relay_body(
    dev: &PushDevice,
    blob: String,
    event: Event,
    urgent: bool,
    stale_at: Option<i64>,
) -> String {
    let mut body = relay_envelope(dev, blob);
    body["type"] = json!("liveactivity");
    body["urgent"] = json!(urgent);
    if let Some(at) = stale_at {
        body["staleAt"] = json!(at / 1000);
    }
    match event {
        Event::Update => body["event"] = json!("update"),
        Event::End(at) => {
            body["event"] = json!("end");
            body["dismissAt"] = json!(at);
        }
        Event::Start(server_id) => {
            body["event"] = json!("start");
            body["serverId"] = json!(server_id);
        }
    }
    body.to_string()
}

/// Forget a token the relay or the end of the activity retired. On FCM that is
/// the phone's own push token, which the next registration replaces.
pub(super) fn retire(hub: &RemoteHub, dev: &PushDevice) {
    if dev.platform == PUSH_PLATFORM_FCM {
        return clear_push_token(hub, &dev.id);
    }
    hub.update_config(|cfg| {
        if let Some(d) = cfg.devices.iter_mut().find(|d| d.id == dev.id) {
            forget(d, &dev.token);
        }
    });
}

/// The environment stays while the other token still needs it.
pub(super) fn forget(d: &mut Device, spent: &str) {
    for token in [&mut d.live_token, &mut d.live_start_token] {
        if token == spent {
            token.clear();
        }
    }
    if d.live_token.is_empty() && d.live_start_token.is_empty() {
        d.live_env.clear();
    }
}

/// How long a Live Activity started from here waits for the phone to hand back
/// its token before another may be started: iOS ends one after eight hours.
pub(super) const START_WAIT_MS: i64 = 8 * 60 * 60 * 1000;

/// Why a Live Activity isn't started from here for a device right now.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) enum Hold {
    /// One was started at this time and the phone hasn't handed back its token.
    Started(i64),
    /// The person swiped it away: none until nothing is at work here.
    Dismissed,
}

pub(super) fn holds() -> &'static Mutex<HashMap<String, Hold>> {
    static HOLDS: OnceLock<Mutex<HashMap<String, Hold>>> = OnceLock::new();
    HOLDS.get_or_init(Default::default)
}

/// Whether a Live Activity may be started for `device_id` now. Once nothing is
/// at work, a swipe no longer holds the next one back.
pub(super) fn may_start(
    holds: &mut HashMap<String, Hold>,
    device_id: &str,
    live: bool,
    now: i64,
) -> bool {
    holds.retain(|_, hold| match hold {
        Hold::Started(at) => now - *at < START_WAIT_MS,
        Hold::Dismissed => live,
    });
    live && !holds.contains_key(device_id)
}
