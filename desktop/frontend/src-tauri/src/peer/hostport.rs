// A paired machine dials the port it paired on and nothing else: the port moving
// here would strand every one of them, dialing a port nobody listens on. Before
// the listener moves, the ones connected now are told where it goes.
use super::*;

/// The port the listener moves to, when the pane's settings move a listener that
/// is up for paired machines.
pub(crate) fn moving_to(host: &HostConfig, enabled: bool, port: u16) -> Option<u16> {
    let to = effective_port(port);
    (host.enabled && enabled && effective_port(host.port) != to).then_some(to)
}

/// Refuse a port something else holds before the move is saved or announced:
/// paired machines told to dial it would be left there, with nobody listening.
pub(crate) fn check_free(bind: &str, port: u16) -> Result<(), String> {
    use std::io::ErrorKind;
    match TcpListener::bind((bind, port)) {
        Ok(_) => Ok(()),
        Err(e) if e.kind() == ErrorKind::AddrInUse => Err(format!(
            "Port {port} is already in use on this {MACHINE}, so the port wasn't changed."
        )),
        Err(e) => Err(format!(
            "This {MACHINE} can't use port {port}, so the port wasn't changed: {e}"
        )),
    }
}

/// Quick tries first, for the previous listener to let go of the port.
pub(crate) const QUICK_BINDS: u32 = 25;

/// Then the port belongs to another program, which can close at any time.
pub(crate) fn bind_pause(tries: u32) -> Duration {
    if tries < QUICK_BINDS {
        Duration::from_millis(100)
    } else {
        Duration::from_secs(5)
    }
}

/// Tell every paired machine connected now; true when there was one to tell.
pub(crate) fn announce(hub: &PeerHub, port: u16) -> bool {
    broadcast(hub, json!({ "t": "hostPort", "port": port }))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn host(enabled: bool, port: u16) -> HostConfig {
        HostConfig {
            enabled,
            port,
            ..HostConfig::default()
        }
    }

    #[test]
    fn a_new_port_on_a_listener_up_for_paired_machines_is_announced() {
        assert_eq!(moving_to(&host(true, 32302), true, 32312), Some(32312));
    }

    #[test]
    fn the_default_port_counts_as_itself() {
        assert_eq!(moving_to(&host(true, 0), true, DEFAULT_PORT), None);
        assert_eq!(moving_to(&host(true, 0), true, 32312), Some(32312));
    }

    #[test]
    fn a_port_something_holds_is_refused_and_a_free_one_is_not() {
        let held = TcpListener::bind((LOOPBACK, 0)).unwrap();
        let port = held.local_addr().unwrap().port();
        let refused = check_free(LOOPBACK, port).unwrap_err();
        assert!(refused.starts_with(&format!("Port {port} is already in use")));
        drop(held);
        crate::readyprobe::wait_closed(port);
        assert_eq!(check_free(LOOPBACK, port), Ok(()));
    }

    #[test]
    fn a_held_port_is_asked_for_again_but_not_in_a_rush() {
        assert_eq!(bind_pause(1), Duration::from_millis(100));
        assert_eq!(bind_pause(QUICK_BINDS), Duration::from_secs(5));
    }

    #[test]
    fn nothing_is_announced_while_control_is_off_or_turning_off() {
        assert_eq!(moving_to(&host(false, 32302), false, 32312), None);
        assert_eq!(moving_to(&host(false, 32302), true, 32312), None);
        assert_eq!(moving_to(&host(true, 32302), false, 32312), None);
    }
}
