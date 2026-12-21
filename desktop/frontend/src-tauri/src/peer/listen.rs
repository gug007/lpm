// Who the listener is up for. "Allow control" opens it to paired machines; a
// shared tab opens it to that tab's guests alone, only while the tab is shared,
// and never by changing the saved setting.
use super::*;

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Listen {
    pub bind: String,
    pub paired: bool,
}

pub(crate) fn plan(cfg: &HostConfig, sharing: bool) -> Option<Listen> {
    if cfg.enabled {
        return Some(Listen {
            bind: bind_address(cfg),
            paired: true,
        });
    }
    sharing.then(|| Listen {
        bind: share_bind(cfg),
        paired: false,
    })
}

/// Where a shared tab's guests reach this machine: the address the user chose,
/// or every interface when they never chose one.
pub(crate) fn share_bind(cfg: &HostConfig) -> String {
    if cfg.enabled || !cfg.bind_address.trim().is_empty() {
        bind_address(cfg)
    } else {
        ALL_INTERFACES.to_string()
    }
}

/// Everything a running listener was started for: where, for whom, which port.
/// The same target again needs no restart (`apply`).
pub(crate) fn target(cfg: &HostConfig, sharing: bool) -> Option<(Listen, u16)> {
    plan(cfg, sharing).map(|p| (p, effective_port(cfg.port)))
}

/// Whether this computer can listen on `addr` at all. The listener itself binds
/// in the background, too late to tell whoever is waiting for the invite.
pub(crate) fn check_address(addr: &str) -> Result<(), String> {
    match std::net::TcpListener::bind(format!("{addr}:0")) {
        Ok(_) => Ok(()),
        Err(_) => Err(format!("can't listen on {addr}: this computer has no such address")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_an_address_this_computer_has_can_be_listened_on() {
        for good in [LOOPBACK, ALL_INTERFACES] {
            assert_eq!(check_address(good), Ok(()), "{good}");
        }
        // 192.0.2.1 is reserved for documentation, so no computer has it.
        for bad in ["192.0.2.1", "999.1.1.1", "127.0.0.1:33000"] {
            let error = check_address(bad).unwrap_err();
            assert!(error.starts_with(&format!("can't listen on {bad}: ")), "{error}");
        }
    }

    fn control_off() -> HostConfig {
        HostConfig::default()
    }

    #[test]
    fn nothing_listens_with_control_off_and_nothing_shared() {
        assert_eq!(plan(&control_off(), false), None);
    }

    #[test]
    fn a_share_opens_the_listener_to_guests_only() {
        let cfg = control_off();
        assert_eq!(
            plan(&cfg, true),
            Some(Listen {
                bind: ALL_INTERFACES.to_string(),
                paired: false,
            })
        );
        assert!(!cfg.enabled && !cfg.lan, "the saved setting is untouched");
    }

    // Someone who bound the listener to loopback, or to their tailnet address,
    // kept it off the other interfaces on purpose.
    #[test]
    fn a_share_never_widens_an_address_the_user_chose() {
        for chosen in [LOOPBACK, "100.64.0.5"] {
            let cfg = HostConfig {
                bind_address: chosen.into(),
                ..control_off()
            };
            assert_eq!(plan(&cfg, true).unwrap().bind, chosen);
        }
    }

    #[test]
    fn the_last_share_ending_closes_a_guests_only_listener() {
        let cfg = control_off();
        assert!(plan(&cfg, true).is_some());
        assert_eq!(plan(&cfg, false), None);
    }

    // With control on, sharing changes nothing: paired machines would otherwise
    // be dropped every time a tab is shared or stops being shared.
    #[test]
    fn sharing_leaves_control_on_as_it_is() {
        let cfg = HostConfig {
            enabled: true,
            lan: true,
            ..control_off()
        };
        assert_eq!(plan(&cfg, true), plan(&cfg, false));
        assert!(plan(&cfg, false).unwrap().paired);
    }

    #[test]
    fn arming_an_invite_on_a_listener_already_up_keeps_it() {
        let before = HostConfig {
            enabled: true,
            lan: true,
            port: 32302,
            ..control_off()
        };
        let mut after = before.clone();
        after.pairing_code = "ABCD-1234".into();
        after.bind_address = ALL_INTERFACES.into();
        assert_eq!(target(&before, false), target(&after, false));
    }

    #[test]
    fn turning_control_on_or_moving_the_port_restarts_it() {
        let on = HostConfig {
            enabled: true,
            lan: true,
            port: 32302,
            ..control_off()
        };
        assert_ne!(target(&control_off(), false), target(&on, false));
        let moved = HostConfig {
            port: 32312,
            ..on.clone()
        };
        assert_ne!(target(&on, false), target(&moved, false));
        let loopback = HostConfig {
            bind_address: LOOPBACK.into(),
            ..on.clone()
        };
        assert_ne!(target(&on, false), target(&loopback, false));
    }
}
