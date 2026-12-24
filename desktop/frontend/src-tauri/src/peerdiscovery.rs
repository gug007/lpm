// Nearby-Mac discovery for the Another computer screen.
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
use std::sync::Mutex;
use tauri::{Emitter, State};

struct Browse {
    panes: u32,
    nearby: Vec<DiscoveredPeer>,
}

impl Browse {
    /// What was found so far, or None when nobody was browsing yet.
    fn join(&mut self) -> Option<Vec<DiscoveredPeer>> {
        self.panes += 1;
        if self.panes > 1 {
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
    nearby: Vec::new(),
});

/// Begin (or join) browsing for nearby Macs, and what is known of them so far.
/// Idempotent: only the first caller starts the browse. Non-blocking — the mDNS
/// layer runs the receiver on its own thread.
#[tauri::command]
pub fn peer_discovery_start(
    app: AppHandle,
    hub: State<'_, crate::peer::PeerHub>,
) -> Vec<DiscoveredPeer> {
    let joined = BROWSE.lock().unwrap().join();
    if let Some(nearby) = joined {
        return nearby;
    }
    let self_id = hub.inner().host_id();
    mdns::start_browse(move |list| {
        let filtered: Vec<DiscoveredPeer> = list
            .into_iter()
            .filter(|p| p.id != self_id)
            .filter(|p| cfg!(debug_assertions) || !p.dev)
            .filter(|_| !crate::lesson::hides_nearby())
            .collect();
        BROWSE.lock().unwrap().nearby = filtered.clone();
        let _ = app.emit("peer-discovery", &filtered);
    });
    Vec::new()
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
            nearby: vec![studio()],
        };
        assert!(browse.join().is_none(), "the first pane starts the browse");
        assert!(browse.nearby.is_empty(), "what an earlier browse found is old");
        browse.nearby = vec![studio()];
        let names: Vec<String> = browse.join().unwrap().into_iter().map(|p| p.name).collect();
        assert_eq!(names, ["Studio"]);
        assert!(!browse.leave());
        assert!(browse.leave());
    }
}
