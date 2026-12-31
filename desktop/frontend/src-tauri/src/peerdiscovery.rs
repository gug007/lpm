// Nearby-Mac discovery for the Another computer screen, and for finding a paired
// one again at its new address (peerclient/moved.rs).
//
// Owns a single mDNS browse for other Macs' peer host servers and re-emits the
// current list as the `peer-discovery` app event on every change. Start/stop are
// refcounted so several panes (Settings + search) can share one browse without
// tearing it down while another is still open; the event only says what changed
// since, so a pane that joins is handed the list so far. Self is filtered out by
// host id, and — in a release build — other dev instances are dropped (a dev +
// prod app on one Mac shouldn't offer to pair with each other).
use crate::mdns::{self, DiscoveredPeer};
use crate::rt::AppHandle;
use std::sync::{Condvar, Mutex};
use std::time::{Duration, Instant};
#[cfg(target_os = "macos")]
use tauri::Manager;
use tauri::{Emitter, State};

struct Browse {
    panes: u32,
    searching: bool,
    nearby: Vec<DiscoveredPeer>,
}

impl Browse {
    /// What was found so far, or None when nobody was browsing yet, or the search
    /// they asked for couldn't start.
    fn join(&mut self) -> Option<Vec<DiscoveredPeer>> {
        self.panes += 1;
        if self.panes > 1 && self.searching {
            return Some(self.nearby.clone());
        }
        self.nearby.clear();
        None
    }

    /// Whether that was the last pane.
    fn leave(&mut self) -> bool {
        self.panes = self.panes.saturating_sub(1);
        self.panes == 0
    }
}

static BROWSE: Mutex<Browse> = Mutex::new(Browse {
    panes: 0,
    searching: false,
    nearby: Vec::new(),
});
static FOUND: Condvar = Condvar::new();

/// Begin (or join) browsing for nearby Macs, and what is known of them so far.
/// Idempotent: only the first caller starts the browse. Non-blocking — the mDNS
/// layer runs the receiver on its own thread. Fails when the network can't be
/// searched at all; the caller still holds its place until it stops.
#[tauri::command]
pub fn peer_discovery_start(
    app: AppHandle,
    hub: State<'_, crate::peer::PeerHub>,
) -> Result<Vec<DiscoveredPeer>, String> {
    join(app, hub.inner().host_id()).ok_or_else(|| "the network can't be searched".to_string())
}

/// What is known so far, or None when the network can't be searched.
fn join(app: AppHandle, self_id: String) -> Option<Vec<DiscoveredPeer>> {
    let joined = BROWSE.lock().unwrap().join();
    joined.or_else(|| search(app, self_id).then(Vec::new))
}

/// Look for one machine nearby until it's found, for `within` at most.
pub(crate) fn find(
    app: &AppHandle,
    wanted: impl Fn(&DiscoveredPeer) -> bool,
    within: Duration,
) -> Option<DiscoveredPeer> {
    let deadline = Instant::now() + within;
    let searching = join(app.clone(), crate::peer::local_host_id()).is_some();
    let mut browse = BROWSE.lock().unwrap();
    let found = loop {
        let found = browse.nearby.iter().find(|p| wanted(p)).cloned();
        let left = deadline.saturating_duration_since(Instant::now());
        if found.is_some() || !searching || left.is_zero() {
            break found;
        }
        browse = FOUND.wait_timeout(browse, left).unwrap().0;
    };
    drop(browse);
    peer_discovery_stop();
    found
}

/// Ask the network again for the panes that are looking, once macOS lets lpm on
/// it: the browse itself asks less and less often.
#[cfg(target_os = "macos")]
pub(crate) fn search_again(app: &AppHandle) {
    if BROWSE.lock().unwrap().panes > 0 {
        search(app.clone(), app.state::<crate::peer::PeerHub>().host_id());
    }
}

fn search(app: AppHandle, self_id: String) -> bool {
    let searching = mdns::start_browse(move |list| {
        let filtered: Vec<DiscoveredPeer> = list
            .into_iter()
            .filter(|p| p.id != self_id)
            .filter(|p| cfg!(debug_assertions) || !p.dev)
            .filter(|_| !crate::lesson::hides_nearby())
            .collect();
        BROWSE.lock().unwrap().nearby = filtered.clone();
        FOUND.notify_all();
        let _ = app.emit("peer-discovery", &filtered);
    });
    BROWSE.lock().unwrap().searching = searching;
    searching
}

/// Release one hold on discovery; the browse stops once the last pane leaves.
#[tauri::command]
pub fn peer_discovery_stop() {
    if BROWSE.lock().unwrap().leave() {
        mdns::stop_browse();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn studio() -> DiscoveredPeer {
        DiscoveredPeer {
            id: "studio".into(),
            name: "Studio".into(),
            hosts: vec!["192.0.2.7".into()],
            port: 8766,
            dev: false,
        }
    }

    #[test]
    fn a_pane_that_joins_is_told_who_is_already_there() {
        let mut browse = Browse {
            panes: 0,
            searching: false,
            nearby: vec![studio()],
        };
        assert!(browse.join().is_none(), "the first pane starts the browse");
        assert!(browse.nearby.is_empty(), "what an earlier browse found is old");
        browse.searching = true;
        browse.nearby = vec![studio()];
        let names: Vec<String> = browse.join().unwrap().into_iter().map(|p| p.name).collect();
        assert_eq!(names, ["Studio"]);
        assert!(!browse.leave());
        assert!(browse.leave());
    }

    #[test]
    fn a_search_that_never_started_is_tried_again_by_the_next_pane() {
        let mut browse = Browse {
            panes: 1,
            searching: false,
            nearby: Vec::new(),
        };
        assert!(browse.join().is_none());
    }
}
