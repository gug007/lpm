// A phone connection whose app is off screen (`presence`). It isn't sent the
// terminal output it can't show: the ring keeps it, and the phone is handed what
// it missed the moment it comes back, ahead of anything newer. The readers it
// watches (its conversation, a service's logs) wait for it instead of reading
// for nobody, and a working tree that changed meanwhile says so once on return.
// Replies, invalidations and dictation are never held.
use super::RemoteHub;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::SyncSender;
use std::sync::{Condvar, Mutex};
use std::time::Duration;

/// Behind by this much, an away phone is sent what it missed, so where it got to
/// never scrolls out of the ring and it can always pick up exactly.
pub(super) const CATCH_UP: u64 = 256 * 1024;
/// How often a reader waiting for the phone checks whether it was stopped.
const STOP_CHECK: Duration = Duration::from_secs(5);

#[derive(Default)]
pub(crate) struct Away {
    state: Mutex<State>,
    back: Condvar,
}

#[derive(Default)]
struct State {
    away: bool,
    closed: bool,
    /// Per terminal whose output is held: the stream offset the phone got to.
    from: HashMap<String, u64>,
    /// Projects whose working tree changed while the phone was away.
    git: HashSet<String>,
}

/// What becomes of one output chunk for an away-aware connection.
#[derive(Debug, PartialEq)]
pub(super) enum Chunk {
    Send,
    Held,
    /// Send everything from this offset on: the phone fell `CATCH_UP` behind.
    CatchUp(u64),
}

impl Away {
    pub(super) fn is_away(&self) -> bool {
        self.state.lock().unwrap().away
    }

    pub(super) fn leave(&self) {
        self.state.lock().unwrap().away = true;
    }

    /// Back on screen: the terminals whose output was held, with where the phone
    /// got to, and the projects whose working tree changed meanwhile.
    fn come_back(&self) -> (HashMap<String, u64>, HashSet<String>) {
        let mut st = self.state.lock().unwrap();
        st.away = false;
        self.back.notify_all();
        (std::mem::take(&mut st.from), std::mem::take(&mut st.git))
    }

    /// The connection ended: nothing waits for it any more.
    pub(super) fn close(&self) {
        self.state.lock().unwrap().closed = true;
        self.back.notify_all();
    }

    /// Output `[start, end)` of terminal `id`, printed now.
    pub(super) fn chunk(&self, id: &str, start: u64, end: u64) -> Chunk {
        let mut st = self.state.lock().unwrap();
        if !st.away {
            return Chunk::Send;
        }
        let from = *st.from.entry(id.to_string()).or_insert(start);
        if end.saturating_sub(from) >= CATCH_UP {
            st.from.remove(id);
            return Chunk::CatchUp(from);
        }
        Chunk::Held
    }

    /// Where the phone got to in `id`'s output, if any of it is held.
    pub(super) fn take(&self, id: &str) -> Option<u64> {
        self.state.lock().unwrap().from.remove(id)
    }

    /// The phone was handed `id`'s screen afresh, or stopped following it.
    pub(super) fn forget(&self, id: &str) {
        self.state.lock().unwrap().from.remove(id);
    }

    /// `project`'s working tree changed: whether to say so now. Away, it's said
    /// once on return.
    pub(super) fn git_changed(&self, project: &str) -> bool {
        let mut st = self.state.lock().unwrap();
        if st.away {
            st.git.insert(project.to_string());
        }
        !st.away
    }

    /// Wait while the phone is away, until it comes back, the connection ends or
    /// `stop` is set. False once `stop` is set.
    pub(crate) fn wait_back(&self, stop: &AtomicBool) -> bool {
        let mut st = self.state.lock().unwrap();
        while st.away && !st.closed && !stop.load(Ordering::SeqCst) {
            st = self.back.wait_timeout(st, STOP_CHECK).unwrap().0;
        }
        !stop.load(Ordering::SeqCst)
    }
}

/// Whether the phone asks for its output to be held while it's away (`presence`).
/// Android's lpm Link up to 1.101 doesn't ask, and can say it left when only one of
/// its two screens closed: held, the one still showing would stay blank.
pub(super) fn may_hold(presence: &Value) -> bool {
    presence.get("hold").and_then(Value::as_bool) == Some(true)
}

/// The phone came back on screen: hand it what it missed. Under the clients lock,
/// so no newer chunk `tee_output` sends can get ahead of it.
pub(super) fn come_back(
    hub: &RemoteHub,
    away: &Away,
    subs: &Mutex<HashSet<String>>,
    out: &SyncSender<String>,
) {
    let _clients = hub.inner.clients.lock().unwrap();
    let (held, git) = away.come_back();
    for (id, from) in held {
        if !subs.lock().unwrap().contains(&id) {
            continue;
        }
        if let Some(frame) = missed(hub, &id, from) {
            let _ = out.try_send(frame);
        }
    }
    for project in git {
        let _ = out.try_send(json!({ "t": "git-changed", "project": project }).to_string());
    }
}

/// `id`'s output from `from` on, as one `o` frame. Once that has scrolled out of
/// the ring, an empty one at the end: the phone sees the gap and asks for a
/// replay, as it would after any dropped chunk.
pub(super) fn missed(hub: &RemoteHub, id: &str, from: u64) -> Option<String> {
    let (d, off) = match hub.ring_since(id, from) {
        Some((d, _)) if d.is_empty() => return None,
        Some(slice) => slice,
        None => (String::new(), hub.printed(id)?),
    };
    Some(json!({ "t": "o", "id": id, "d": d, "off": off }).to_string())
}

#[cfg(test)]
#[path = "away_tests.rs"]
mod tests;
