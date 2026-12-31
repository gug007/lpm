//! Which paired machines are connected here right now, for their rows in
//! Settings. Said when one joins or leaves, never polled for.
use super::PeerHub;
use std::collections::{HashMap, HashSet};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

pub(super) const CHANGED_EVENT: &str = "peer-devices-changed";

/// A machine pings every 20 seconds. One this quiet went to sleep or off the
/// network without saying so. Its link is left alone, as it may carry on where
/// it was once it's back.
const QUIET_AFTER: Duration = Duration::from_secs(60);

#[derive(Default)]
pub(super) struct Presence {
    links: Mutex<HashMap<u64, Link>>,
}

struct Link {
    device_id: String,
    heard: Arc<Mutex<Instant>>,
    quiet: bool,
}

fn here(links: &HashMap<u64, Link>) -> HashSet<String> {
    links
        .values()
        .filter(|l| !l.quiet)
        .map(|l| l.device_id.clone())
        .collect()
}

impl Presence {
    pub(super) fn connected(&self) -> HashSet<String> {
        here(&self.links.lock().unwrap())
    }

    /// The machines `change` made come or go. One with a second link, as while
    /// it reconnects, stays.
    fn moved(&self, change: impl FnOnce(&mut HashMap<u64, Link>)) -> Vec<String> {
        let mut links = self.links.lock().unwrap();
        let before = here(&links);
        change(&mut links);
        here(&links).symmetric_difference(&before).cloned().collect()
    }

    /// The machines that went quiet, or spoke again, since the last look. The
    /// links don't look themselves: one writing to a machine that is gone waits
    /// on that for minutes.
    pub(super) fn sweep(&self, now: Instant) -> Vec<String> {
        self.moved(|links| {
            for link in links.values_mut() {
                let heard = *link.heard.lock().unwrap();
                link.quiet = now.saturating_duration_since(heard) >= QUIET_AFTER;
            }
        })
    }
}

/// A paired machine's link, for as long as its thread holds this.
pub(super) struct Here {
    hub: PeerHub,
    conn_id: u64,
    heard: Arc<Mutex<Instant>>,
    tell: Box<dyn Fn()>,
}

impl Here {
    pub(super) fn join(
        hub: &PeerHub,
        conn_id: u64,
        device_id: &str,
        tell: impl Fn() + 'static,
    ) -> Self {
        let heard = Arc::new(Mutex::new(Instant::now()));
        let link = Link {
            device_id: device_id.to_string(),
            heard: heard.clone(),
            quiet: false,
        };
        let here = Here {
            hub: hub.clone(),
            conn_id,
            heard,
            tell: Box::new(tell),
        };
        here.change(|links| {
            links.insert(conn_id, link);
        });
        here
    }

    pub(super) fn heard(&self) {
        *self.heard.lock().unwrap() = Instant::now();
    }

    fn change(&self, change: impl FnOnce(&mut HashMap<u64, Link>)) {
        let moved = self.hub.inner.presence.moved(change);
        if !moved.is_empty() {
            super::lastseen::save(&self.hub, &moved);
            (self.tell)();
        }
    }
}

impl Drop for Here {
    fn drop(&mut self) {
        let id = self.conn_id;
        self.change(|links| {
            links.remove(&id);
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::Cell;
    use std::rc::Rc;

    fn joined(hub: &PeerHub, conn_id: u64, device: &str, told: &Rc<Cell<u32>>) -> Here {
        let told = told.clone();
        Here::join(hub, conn_id, device, move || told.set(told.get() + 1))
    }

    fn connected(hub: &PeerHub, device: &str) -> bool {
        hub.inner.presence.connected().contains(device)
    }

    #[test]
    fn a_machine_is_connected_from_its_first_link_to_its_last() {
        let (hub, told) = (PeerHub::default(), Rc::default());
        let old = joined(&hub, 1, "air", &told);
        assert!(connected(&hub, "air"));
        assert!(!connected(&hub, "pro"));
        assert_eq!(told.get(), 1);
        let new = joined(&hub, 2, "air", &told);
        drop(old);
        assert!(connected(&hub, "air"));
        assert_eq!(told.get(), 1, "reconnecting is no news");
        drop(new);
        assert!(!connected(&hub, "air"));
        assert_eq!(told.get(), 2);
    }

    #[test]
    fn one_that_left_without_a_goodbye_stops_counting_and_can_come_back() {
        let (hub, told) = (PeerHub::default(), Rc::default());
        let presence = &hub.inner.presence;
        let link = joined(&hub, 1, "air", &told);
        assert!(presence.sweep(Instant::now() + QUIET_AFTER / 2).is_empty());
        assert!(connected(&hub, "air"));
        let gone = Instant::now() + QUIET_AFTER;
        assert_eq!(presence.sweep(gone), ["air"]);
        assert!(!connected(&hub, "air"));
        assert!(presence.sweep(gone).is_empty(), "said once");
        link.heard();
        assert_eq!(presence.sweep(Instant::now()), ["air"]);
        assert!(connected(&hub, "air"));
        presence.sweep(Instant::now() + QUIET_AFTER);
        drop(link);
        assert_eq!(told.get(), 1, "leaving after going quiet is no news");
    }
}
