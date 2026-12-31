//! When each paired machine was last connected here, for the rows of the ones
//! that aren't, as a phone's row says it. Kept across restarts.
use super::{save_config, HostConfig, PeerHub};

/// A machine whose link flaps is written down once.
const GAP_MS: i64 = 60_000;

fn note(host: &mut HostConfig, ids: &[String], now: i64) -> bool {
    let mut changed = false;
    for device in host.devices.iter_mut().filter(|d| ids.contains(&d.id)) {
        if !(0..GAP_MS).contains(&(now - device.last_seen.unwrap_or(0))) {
            device.last_seen = Some(now);
            changed = true;
        }
    }
    changed
}

/// These machines just came or went.
pub(super) fn save(hub: &PeerHub, ids: &[String]) {
    let mut cfg = hub.inner.config.lock().unwrap();
    if !note(&mut cfg.host, ids, crate::status::now_millis()) {
        return;
    }
    let snapshot = cfg.clone();
    drop(cfg);
    let _ = save_config(&snapshot);
}

/// lpm is closing, before the links get to say so themselves.
pub(super) fn save_connected(hub: &PeerHub) {
    let here: Vec<String> = hub.inner.presence.connected().into_iter().collect();
    save(hub, &here);
}

#[cfg(test)]
mod tests {
    use super::super::PeerDevice;
    use super::*;

    fn seen(host: &HostConfig) -> Vec<Option<i64>> {
        host.devices.iter().map(|d| d.last_seen).collect()
    }

    #[test]
    fn only_the_machines_that_moved_are_stamped_and_not_twice_a_minute() {
        let device = |id: &str, last_seen| PeerDevice {
            id: id.into(),
            last_seen,
            ..Default::default()
        };
        let mut host = HostConfig {
            devices: vec![device("air", Some(0)), device("pro", None)],
            ..Default::default()
        };
        let air = ["air".to_string()];
        let day = 86_400_000;
        assert!(note(&mut host, &air, day));
        assert_eq!(seen(&host), [Some(day), None]);
        assert!(!note(&mut host, &air, day + GAP_MS - 1));
        assert!(note(&mut host, &air, day + GAP_MS));
        assert!(note(&mut host, &air, day), "the clock was set back");
        assert!(!note(&mut host, &["gone".to_string()], day));
    }

    #[test]
    fn a_time_is_kept_and_an_older_record_has_none() {
        let old: PeerDevice = serde_json::from_str(r#"{"id":"a","createdAt":5}"#).unwrap();
        assert_eq!(old.last_seen, None);
        let kept = serde_json::to_string(&PeerDevice {
            last_seen: Some(7),
            ..old
        });
        let back: PeerDevice = serde_json::from_str(&kept.unwrap()).unwrap();
        assert_eq!(back.last_seen, Some(7));
    }
}
