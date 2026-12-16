//! Waking a paired computer that went to sleep, with what it said about its
//! network cards the last time it connected (wakeonlan.rs). The signal goes out
//! from here and from every other paired computer that is awake, so one still at
//! home reaches it while this one is away. Then it is dialled again and again for
//! a minute, since a computer takes a few seconds to come back.
use super::{emit_state_changed, PeerClientHub};
use crate::peer::{self, PeerEntry};
use serde_json::{json, Value};
use std::sync::atomic::Ordering;
use std::time::{Duration, Instant};
use tauri::State;

const GIVE_UP: Duration = Duration::from_secs(60);
/// Long enough for a computer that just woke to answer the dial under way.
const AGAIN: Duration = Duration::from_secs(8);
const TICK: Duration = Duration::from_millis(250);

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) enum Wake {
    Trying,
    /// A minute went by with no answer.
    Failed,
}

/// A server nobody sits at doesn't go to sleep, so it isn't offered.
pub(super) fn can_wake(entry: &PeerEntry) -> bool {
    entry.enabled && !entry.wake.is_empty() && entry.headless != Some(true)
}

impl PeerClientHub {
    pub(super) fn wake_state(&self, slug: &str) -> Option<Wake> {
        self.inner.wakes.lock().unwrap().get(slug).copied()
    }

    /// It answered, or it isn't wanted any more.
    pub(super) fn wake_over(&self, slug: &str) {
        self.inner.wakes.lock().unwrap().remove(slug);
    }

    /// Whether `slug` can be woken from here, and how that goes: "waking",
    /// "failed", or nothing.
    pub(crate) fn waking(&self, slug: &str) -> (bool, &'static str) {
        let can = self.peer_entry(slug).is_some_and(|entry| can_wake(&entry));
        let how = match self.wake_state(slug) {
            Some(Wake::Trying) => "waking",
            Some(Wake::Failed) => "failed",
            None => "",
        };
        (can, how)
    }

    pub(crate) fn wake(&self, slug: &str) -> Result<(), String> {
        let entry = self.peer_entry(slug).ok_or("no such peer")?;
        if !can_wake(&entry) {
            return Err(format!("lpm doesn't know how to wake {}", entry.alias));
        }
        let before = self
            .inner
            .wakes
            .lock()
            .unwrap()
            .insert(slug.to_string(), Wake::Trying);
        if before == Some(Wake::Trying) {
            return Ok(());
        }
        let hub = self.clone();
        std::thread::spawn(move || hub.keep_waking(entry));
        Ok(())
    }

    fn keep_waking(&self, entry: PeerEntry) {
        let slug = &entry.slug;
        let started = Instant::now();
        while started.elapsed() < GIVE_UP {
            self.signal(&entry);
            self.stop_conn(slug, "waking it");
            self.start_conn(slug);
            emit_state_changed(self);
            let again = Instant::now() + AGAIN;
            while Instant::now() < again {
                std::thread::sleep(TICK);
                if !self.peer_entry(slug).is_some_and(|p| p.enabled) {
                    self.wake_over(slug);
                }
                if self.wake_state(slug) != Some(Wake::Trying) {
                    return;
                }
            }
        }
        if let Some(state) = self.inner.wakes.lock().unwrap().get_mut(slug) {
            *state = Wake::Failed;
        }
        emit_state_changed(self);
    }

    fn signal(&self, entry: &PeerEntry) {
        let frame = json!({
            "t": crate::wakeonlan::FEATURE,
            "targets": entry.wake,
            "port": peer::effective_port(entry.port),
        });
        crate::wakeonlan::handle(&frame);
        let awake: Vec<_> = self
            .inner
            .conns
            .lock()
            .unwrap()
            .values()
            .filter(|conn| conn.slug != entry.slug && conn.supports_wake.load(Ordering::Relaxed))
            .cloned()
            .collect();
        for conn in awake {
            let _ = conn.send(frame.to_string());
        }
    }
}

/// Wake a paired computer that isn't answering. Returns at once: the peers rows
/// say whether it is still being woken, and whether a minute wasn't enough.
#[tauri::command]
pub async fn peer_wake(hub: State<'_, PeerClientHub>, slug: String) -> Result<Value, String> {
    hub.wake(&slug)?;
    Ok(hub.peers_state())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Arc, Mutex};

    fn entry(slug: &str) -> PeerEntry {
        PeerEntry {
            slug: slug.into(),
            alias: "Mac mini".into(),
            host: "127.0.0.1".into(),
            port: 1,
            enabled: true,
            wake: vec![
                json!({ "mac": "a4:83:e7:0b:1c:ff", "ip": "127.0.0.1", "broadcast": "127.0.0.1" }),
            ],
            ..Default::default()
        }
    }

    fn hub(peers: Vec<PeerEntry>) -> PeerClientHub {
        PeerClientHub::new(Arc::new(Mutex::new(peer::PeerConfig {
            peers,
            ..Default::default()
        })))
    }

    #[test]
    fn only_a_computer_that_sleeps_and_said_how_can_be_woken() {
        assert!(can_wake(&entry("mini")));
        let without = |change: fn(&mut PeerEntry)| {
            let mut p = entry("mini");
            change(&mut p);
            can_wake(&p)
        };
        assert!(!without(|p| p.wake.clear()));
        assert!(!without(|p| p.enabled = false));
        assert!(!without(|p| p.headless = Some(true)));
    }

    #[test]
    fn a_computer_that_never_said_how_is_refused() {
        let mut silent = entry("mini");
        silent.wake.clear();
        let hub = hub(vec![silent]);
        assert!(hub.wake("mini").is_err());
        assert!(hub.wake("gone").is_err());
        assert_eq!(hub.wake_state("mini"), None);
    }

    #[test]
    fn the_rows_say_it_is_being_woken_until_it_answers() {
        let hub = hub(vec![entry("mini")]);
        let row = |key: &str| hub.peers_state()[0][key].clone();
        assert_eq!(row("canWake"), true);
        assert_eq!(row("waking"), false);
        hub.inner
            .wakes
            .lock()
            .unwrap()
            .insert("mini".into(), Wake::Trying);
        assert_eq!(row("waking"), true);
        hub.inner
            .wakes
            .lock()
            .unwrap()
            .insert("mini".into(), Wake::Failed);
        assert_eq!(
            (row("waking"), row("wakeFailed")),
            (false.into(), true.into())
        );
        hub.wake_over("mini");
        assert_eq!(row("wakeFailed"), false);
    }

    #[test]
    fn a_computer_turned_off_meanwhile_is_left_alone() {
        let hub = hub(vec![entry("mini")]);
        hub.wake("mini").unwrap();
        assert_eq!(hub.wake_state("mini"), Some(Wake::Trying));
        hub.inner.config.lock().unwrap().peers[0].enabled = false;
        let since = Instant::now();
        while hub.wake_state("mini").is_some() {
            assert!(since.elapsed() < Duration::from_secs(5));
            std::thread::sleep(TICK);
        }
        hub.stop_conn("mini", "test over");
    }
}
