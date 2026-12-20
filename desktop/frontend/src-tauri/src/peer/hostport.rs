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
    fn nothing_is_announced_while_control_is_off_or_turning_off() {
        assert_eq!(moving_to(&host(false, 32302), false, 32312), None);
        assert_eq!(moving_to(&host(false, 32302), true, 32312), None);
        assert_eq!(moving_to(&host(true, 32302), false, 32312), None);
    }
}
