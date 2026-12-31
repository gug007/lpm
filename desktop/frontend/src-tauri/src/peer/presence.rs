//! Which paired machines are connected here right now, for their rows in
//! Settings. Said when one joins or leaves, never polled for. A machine that came
//! back on a new link has its old one ended here, with what its agents held on it.
use super::PeerHub;
use std::collections::{HashMap, HashSet};
use std::net::{Shutdown, TcpStream};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

pub(super) const CHANGED_EVENT: &str = "peer-devices-changed";

/// A machine pings every 20 seconds. One this quiet went to sleep or off the
/// network without saying so. Its link is left alone, as it may carry on where
/// it was once it's back, until the machine is here on another one it opened
/// since: it keeps one at a time and never goes back to the one before.
const QUIET_AFTER: Duration = Duration::from_secs(60);

#[derive(Default)]
pub(super) struct Presence {
    links: Mutex<HashMap<u64, Link>>,
}

struct Link {
    device_id: String,
    joined: Instant,
    heard: Arc<Mutex<Instant>>,
    quiet: bool,
    tcp: Option<TcpStream>,
    /// Ended for a newer one; its own thread may take a while to see that.
    ended: bool,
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
        let moved = self.moved(|links| {
            for link in links.values_mut() {
                let heard = *link.heard.lock().unwrap();
                link.quiet = now.saturating_duration_since(heard) >= QUIET_AFTER;
            }
        });
        for (conn_id, tcp) in self.replaced() {
            // Its thread may be stuck writing to it, so what it held goes from here.
            let _ = tcp.map(|tcp| tcp.shutdown(Shutdown::Both));
            super::end_agent_work(conn_id);
        }
        moved
    }

    /// The quiet links of machines that are here on another one, each said once.
    /// That one was opened after the quiet one last said something: two copies of
    /// lpm that sign in as the same machine have theirs side by side.
    fn replaced(&self) -> Vec<(u64, Option<TcpStream>)> {
        let mut links = self.links.lock().unwrap();
        let live: Vec<(String, Instant)> = links
            .values()
            .filter(|l| !l.quiet)
            .map(|l| (l.device_id.clone(), l.joined))
            .collect();
        let back = |l: &Link| {
            let heard = *l.heard.lock().unwrap();
            live.iter()
                .any(|(device, joined)| *device == l.device_id && *joined > heard)
        };
        links
            .iter_mut()
            .filter(|(_, l)| l.quiet && !l.ended && back(l))
            .map(|(id, link)| {
                link.ended = true;
                (*id, link.tcp.take())
            })
            .collect()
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
            joined: Instant::now(),
            heard: heard.clone(),
            quiet: false,
            tcp: None,
            ended: false,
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

    /// The connection to close when the machine is back on another one.
    pub(super) fn carried_by(&self, tcp: &TcpStream) {
        if let Some(link) = self
            .hub
            .inner
            .presence
            .links
            .lock()
            .unwrap()
            .get_mut(&self.conn_id)
        {
            link.tcp = tcp.try_clone().ok();
        }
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
    use super::super::agentwork;
    use super::*;
    use std::cell::Cell;
    use std::io::Read;
    use std::net::TcpListener;
    use std::rc::Rc;

    const SOON: Duration = Duration::from_millis(300);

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

    /// The link stopped carrying anything a while ago, and nothing said so.
    fn went_quiet(link: &Here) {
        *link.heard.lock().unwrap() = Instant::now() - QUIET_AFTER;
    }

    #[test]
    fn a_machine_back_on_a_new_link_frees_the_turn_its_old_one_held() {
        let (hub, told) = (PeerHub::default(), Rc::default());
        let dir = tempfile::tempdir().unwrap();
        let old = joined(&hub, 7101, "air", &told);
        agentwork::hold_for_test(7101, "run-1", "air", dir.path());
        let next = agentwork::next_for_test("npm test");
        assert!(next.recv_timeout(SOON).is_err(), "it isn't its turn yet");

        went_quiet(&old);
        hub.inner.presence.sweep(Instant::now());
        assert!(next.recv_timeout(SOON).is_err(), "it may only be asleep");
        let _new = joined(&hub, 7102, "air", &told);
        let (out, _replies) = std::sync::mpsc::sync_channel(8);
        let done = serde_json::json!({ "id": "run-1", "work": "w" });
        agentwork::handle(&hub, &out, "air", 7102, "agentWorkDone", &done);
        hub.inner.presence.sweep(Instant::now());
        let went = next.recv_timeout(Duration::from_secs(5));
        agentwork::drop_conn(7101);
        assert!(went.is_ok(), "the line stayed stuck");
    }

    #[test]
    fn a_second_copy_of_lpm_on_a_machine_does_not_end_the_first_ones_link() {
        let (hub, told) = (PeerHub::default(), Rc::default());
        let app = joined(&hub, 7301, "air", &told);
        let dev = joined(&hub, 7302, "air", &told);
        app.heard();
        let woke = Instant::now() + QUIET_AFTER;
        *dev.heard.lock().unwrap() = woke;
        hub.inner.presence.sweep(woke);
        let links = hub.inner.presence.links.lock().unwrap();
        assert!(links[&7301].quiet && !links[&7302].quiet);
        assert!(!links[&7301].ended, "it may carry on where it was");
    }

    #[test]
    fn only_the_quiet_link_a_machine_left_for_a_newer_one_is_closed() {
        let (hub, told) = (PeerHub::default(), Rc::default());
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let carried = |link: &Here| {
            let far = TcpStream::connect(listener.local_addr().unwrap()).unwrap();
            let (near, _) = listener.accept().unwrap();
            link.carried_by(&near);
            far.set_read_timeout(Some(SOON)).unwrap();
            (near, far)
        };
        let is_closed = |(_, far): &mut (TcpStream, TcpStream)| matches!(far.read(&mut [0]), Ok(0));
        let old = joined(&hub, 7201, "air", &told);
        let mut old_tcp = carried(&old);
        let new = joined(&hub, 7202, "air", &told);
        let mut new_tcp = carried(&new);
        let other = joined(&hub, 7203, "pro", &told);
        let mut other_tcp = carried(&other);
        went_quiet(&other);
        hub.inner.presence.sweep(Instant::now());
        assert!(!is_closed(&mut old_tcp), "it still talks");
        went_quiet(&old);
        hub.inner.presence.sweep(Instant::now());
        assert!(is_closed(&mut old_tcp));
        assert!(!is_closed(&mut new_tcp));
        assert!(!is_closed(&mut other_tcp), "it has no newer one");
        assert!(hub.inner.presence.replaced().is_empty(), "ended once");
    }
}
