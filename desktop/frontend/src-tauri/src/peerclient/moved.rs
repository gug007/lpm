//! Finding a paired machine that got a new address. When none of the known ones
//! answers, the network is asked once for the machine by its own ID, and it is
//! dialled where it says it is. Whoever is there has to hold the identity that
//! was paired, as at any other address.
//!
//! Asked again once something changed: this computer's network, another try
//! somebody asked for, or that machine turning up here by itself. Otherwise only
//! now and then, as nothing says that a machine which slept is back at a new address.
use super::{dial_pinned, usable_addrs, ClientWs, PeerClientHub, PeerConn};
use super::{CONNECT_TIMEOUT, IDENTITY_CHANGED};
use crate::mdns::DiscoveredPeer;
use crate::peer::PeerEntry;
use std::net::Ipv4Addr;
use std::sync::atomic::Ordering;
use std::sync::Mutex;
use std::time::{Duration, Instant};

/// Long enough for a machine that is on the network to be asked three times.
const LOOK: Duration = Duration::from_secs(5);
/// Rare enough to cost nothing while a machine stays off for days.
const AGAIN: Duration = Duration::from_secs(5 * 60);

#[derive(Default)]
pub(super) struct Moved {
    /// When it last looked, and this computer's addresses then, until a dial works.
    looked: Mutex<Option<(Instant, Vec<Ipv4Addr>)>>,
    /// Where the live connection found it, when it wasn't at a known address.
    found: Mutex<Option<String>>,
}

type Dialled = (ClientWs, bool, Option<String>);

fn network() -> Vec<Ipv4Addr> {
    let mut addrs = crate::netif::ipv4_addrs();
    addrs.retain(|ip| !ip.is_loopback() && !ip.is_link_local());
    addrs.sort();
    addrs
}

/// One reached over SSH isn't on this network, and one that was never pinned
/// can't be told from a stranger.
fn can_look(entry: &PeerEntry) -> bool {
    !entry.ssh.is_set() && !entry.host_id.is_empty() && entry.tls_fp.is_some()
}

/// Where `found` says the machine is that it wasn't dialled at yet.
fn untried(found: &DiscoveredPeer, port: u16, tried: &[String]) -> Vec<String> {
    let mut hosts = usable_addrs(found.hosts.iter().cloned(), "");
    hosts.retain(|h| found.port != port || !tried.contains(h));
    hosts
}

impl Moved {
    pub(super) fn due(&self, entry: &PeerEntry) -> bool {
        self.due_on(entry, &network(), Instant::now())
    }

    fn due_on(&self, entry: &PeerEntry, network: &[Ipv4Addr], now: Instant) -> bool {
        let looked = self.looked.lock().unwrap();
        can_look(entry)
            && !network.is_empty()
            && !looked
                .as_ref()
                .is_some_and(|(at, on)| on == network && now.duration_since(*at) < AGAIN)
    }

    pub(super) fn found_at(&self) -> Option<String> {
        self.found.lock().unwrap().clone()
    }

    /// Ask the network for `entry`'s machine and dial it there. `failed` is what
    /// the known addresses came to, and stays the answer when this finds nothing.
    pub(super) fn dial(
        &self,
        hub: &PeerClientHub,
        entry: &PeerEntry,
        tried: &[String],
        failed: String,
    ) -> Result<(Dialled, String, u16), String> {
        *self.looked.lock().unwrap() = Some((Instant::now(), network()));
        let (Some(app), Some(fp)) = (hub.app(), entry.tls_fp.as_deref()) else {
            return Err(failed);
        };
        let new =
            |p: &DiscoveredPeer| p.id == entry.host_id && !untried(p, entry.port, tried).is_empty();
        let Some(found) = crate::peerdiscovery::find(&app, new, LOOK) else {
            return Err(failed);
        };
        for host in untried(&found, entry.port, tried) {
            let cap = Some(CONNECT_TIMEOUT);
            if let Ok(ws) = dial_pinned(&host, found.port, fp, cap, IDENTITY_CHANGED) {
                return Ok(((ws, true, None), host, found.port));
            }
        }
        Err(failed)
    }

    /// The machine took this one in. `at` is where, when it had moved.
    pub(super) fn settle(&self, at: Option<String>) {
        *self.looked.lock().unwrap() = None;
        *self.found.lock().unwrap() = at;
    }
}

/// Dial it there first from now on. A name, or a Tailscale address, goes on
/// working away from this network, so it stays; what the machine reports of its
/// own addresses covers the new one.
pub(super) fn keep(entry: &mut PeerEntry, host: &str, port: u16) -> bool {
    let local = entry.host.parse::<Ipv4Addr>().is_ok()
        && !crate::tailnet_dial::is_tailnet_host(&entry.host);
    let before = (entry.host.clone(), entry.port, entry.addrs.len());
    if local {
        entry.host = host.to_string();
        entry.addrs.retain(|a| a != host);
    } else if !entry.addrs.iter().any(|a| a == host) {
        entry.addrs.insert(0, host.to_string());
    }
    entry.port = port;
    before != (entry.host.clone(), entry.port, entry.addrs.len())
}

impl PeerClientHub {
    /// The machine `host_id` is up, as it just connected here: if it can't be
    /// reached the other way, its new address is worth looking for again.
    pub(crate) fn look_again(&self, host_id: &str) {
        if host_id.is_empty() {
            return;
        }
        let slugs: Vec<String> = {
            let cfg = self.inner.config.lock().unwrap();
            let same = |p: &&PeerEntry| p.host_id == host_id && p.enabled;
            cfg.peers
                .iter()
                .filter(same)
                .map(|p| p.slug.clone())
                .collect()
        };
        let conns = self.inner.conns.lock().unwrap();
        for conn in slugs.iter().filter_map(|slug| conns.get(slug)) {
            conn.look_again();
        }
    }
}

impl PeerConn {
    fn look_again(&self) {
        if !self.connected.load(Ordering::Relaxed) {
            *self.moved.looked.lock().unwrap() = None;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mac(host: &str) -> PeerEntry {
        PeerEntry {
            host: host.into(),
            port: 8766,
            host_id: "studio".into(),
            tls_fp: Some("fp".into()),
            ..Default::default()
        }
    }

    fn seen(hosts: &[&str], port: u16) -> DiscoveredPeer {
        DiscoveredPeer {
            id: "studio".into(),
            name: "Studio".into(),
            hosts: hosts.iter().map(|h| h.to_string()).collect(),
            port,
            dev: false,
        }
    }

    #[test]
    fn it_looks_once_until_the_network_changes_a_dial_works_or_a_while_went_by() {
        let moved = Moved::default();
        let home = [Ipv4Addr::new(192, 168, 1, 24)];
        let cafe = [Ipv4Addr::new(10, 0, 0, 9)];
        let now = Instant::now();
        let due = |network: &[Ipv4Addr], at| moved.due_on(&mac("192.168.1.40"), network, at);
        assert!(!due(&[], now), "on no network");
        assert!(due(&home, now));
        *moved.looked.lock().unwrap() = Some((now, home.to_vec()));
        assert!(!due(&home, now));
        assert!(due(&cafe, now));
        assert!(!due(&home, now + AGAIN - LOOK));
        assert!(due(&home, now + AGAIN), "it may be back by now");
        moved.settle(Some("192.168.1.57".into()));
        assert!(due(&home, now));
        assert_eq!(moved.found_at().as_deref(), Some("192.168.1.57"));
        moved.settle(None);
        assert_eq!(moved.found_at(), None);
    }

    #[test]
    fn only_a_machine_whose_identity_is_known_is_looked_for() {
        let home = [Ipv4Addr::new(192, 168, 1, 24)];
        let unpinned = PeerEntry {
            tls_fp: None,
            ..mac("192.168.1.40")
        };
        let mut server = mac("203.0.113.20");
        server.ssh.host = "203.0.113.20".into();
        for entry in [unpinned, server] {
            assert!(!Moved::default().due_on(&entry, &home, Instant::now()));
        }
    }

    #[test]
    fn only_addresses_not_dialled_yet_count_as_new() {
        let tried = ["192.168.1.40".to_string()];
        assert!(untried(&seen(&["192.168.1.40"], 8766), 8766, &tried).is_empty());
        assert_eq!(
            untried(&seen(&["192.168.1.40", "192.168.1.57"], 8766), 8766, &tried),
            ["192.168.1.57"]
        );
        assert_eq!(
            untried(&seen(&["192.168.1.40"], 9000), 8766, &tried),
            ["192.168.1.40"],
            "the same address on a new port"
        );
    }

    #[test]
    fn the_new_address_replaces_a_local_one_but_not_a_name() {
        let mut entry = mac("192.168.1.40");
        entry.addrs = vec!["100.64.0.5".into()];
        assert!(keep(&mut entry, "192.168.1.57", 9000));
        assert_eq!((entry.host.as_str(), entry.port), ("192.168.1.57", 9000));
        assert_eq!(entry.addrs, ["100.64.0.5"]);
        assert!(!keep(&mut entry, "192.168.1.57", 9000));

        for stays in ["studio.example.com", "100.64.0.5"] {
            let mut entry = mac(stays);
            assert!(keep(&mut entry, "192.168.1.57", 8766));
            assert_eq!(entry.host, stays);
            assert_eq!(entry.addrs, ["192.168.1.57"]);
        }
    }
}
