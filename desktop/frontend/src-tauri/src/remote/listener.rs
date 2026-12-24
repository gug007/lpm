//! Whether the phones' listener has to be started for the settings as they are.
use super::{effective_port, RemoteConfig, RemoteHub};
use std::sync::atomic::Ordering;

/// Notes what the listener is for now, and says if that takes a start or a stop.
/// Either drops every phone connected now, so one already up on the same port is
/// left alone: a new pairing code, for one, changes nothing it listens on, since
/// the code is read when a phone pairs.
pub(super) fn needs_start(hub: &RemoteHub, cfg: &RemoteConfig) -> bool {
    let port = cfg.enabled.then(|| effective_port(cfg.port));
    let last = std::mem::replace(&mut *hub.inner.applied.lock().unwrap(), port);
    last != port || !hub.inner.running.load(Ordering::Relaxed)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn listening(cfg: &RemoteConfig) -> RemoteHub {
        let hub = RemoteHub::default();
        assert!(needs_start(&hub, cfg));
        hub.inner.running.store(cfg.enabled, Ordering::Relaxed);
        hub
    }

    fn on() -> RemoteConfig {
        RemoteConfig {
            enabled: true,
            port: 30800,
            ..RemoteConfig::default()
        }
    }

    #[test]
    fn a_new_pairing_code_keeps_the_phones_connected() {
        let hub = listening(&on());
        let armed = RemoteConfig {
            pairing_code: "ABCD-1234".into(),
            ..on()
        };
        assert!(!needs_start(&hub, &armed));
    }

    #[test]
    fn turning_it_on_or_off_or_moving_the_port_restarts_it() {
        let off = RemoteConfig {
            enabled: false,
            ..on()
        };
        assert!(needs_start(&listening(&on()), &off));
        assert!(needs_start(&listening(&off), &on()));
        let moved = RemoteConfig {
            port: 30900,
            ..on()
        };
        let hub = listening(&on());
        assert!(needs_start(&hub, &moved));
        assert!(!needs_start(&hub, &moved));
    }

    #[test]
    fn a_listener_that_never_came_up_is_started_again() {
        let hub = listening(&on());
        hub.inner.running.store(false, Ordering::Relaxed);
        assert!(needs_start(&hub, &on()));
    }
}
