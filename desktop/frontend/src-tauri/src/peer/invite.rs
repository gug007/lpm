// The invite this machine hands out so another can pair with it. Creating one
// turns Allow control on when it was off, since the invite can't be used without
// it. Cancelling that invite puts the listener back as it was, unless someone was
// let in or asks to be since.
use super::*;

/// How the listener was set before the waiting invite turned control on. Saved
/// with the invite, so it outlives a restart.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub(crate) struct BeforeInvite {
    pub lan: bool,
    pub bind_address: String,
}

pub(crate) struct Withdrawn {
    /// False when there was no invite left to cancel: used or cancelled already.
    pub invite: bool,
    pub turned_off: bool,
}

/// Remember, before `arm_pairing_code` changes them, the settings a cancel goes
/// back to. A second invite keeps what the first one remembered.
pub(crate) fn remember(host: &mut HostConfig) {
    if !host.enabled {
        host.before_invite = Some(BeforeInvite {
            lan: host.lan,
            bind_address: host.bind_address.clone(),
        });
    } else if host.pairing_code.is_empty() {
        host.before_invite = None;
    }
}

/// Whether cancelling the waiting invite turns Allow control off again. `asking`
/// is someone waiting to be let in, who only got to ask because it is on.
pub(crate) fn cancel_turns_off(host: &HostConfig, asking: bool) -> bool {
    host.enabled && !asking && !host.pairing_code.is_empty() && host.before_invite.is_some()
}

pub(crate) fn withdraw(host: &mut HostConfig, asking: bool) -> Withdrawn {
    let turned_off = cancel_turns_off(host, asking);
    let invite = !host.pairing_code.is_empty();
    host.pairing_code.clear();
    if let (true, Some(before)) = (turned_off, host.before_invite.take()) {
        host.enabled = false;
        host.lan = before.lan;
        host.bind_address = before.bind_address;
    }
    host.before_invite = None;
    Withdrawn { invite, turned_off }
}

/// Change the config on disk first and in memory only once that worked, so a full
/// disk can't leave the two disagreeing on whether this machine can be reached.
pub(crate) fn save_change<T>(
    hub: &PeerHub,
    change: impl FnOnce(&mut PeerConfig) -> T,
) -> Result<(T, HostConfig), String> {
    let mut cfg = hub.inner.config.lock().unwrap();
    let mut next = cfg.clone();
    let out = change(&mut next);
    save_config(&next)?;
    *cfg = next;
    Ok((out, cfg.host.clone()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn invited(mut cfg: PeerConfig) -> PeerConfig {
        arm_pairing_code(&mut cfg, "AAAA-BBBB", Some(ALL_INTERFACES));
        cfg
    }

    fn off() -> PeerConfig {
        PeerConfig::default()
    }

    #[test]
    fn cancelling_the_invite_that_turned_control_on_turns_it_off() {
        let mut host = invited(off()).host;
        assert!(host.enabled && cancel_turns_off(&host, false));
        let done = withdraw(&mut host, false);
        assert!(done.invite && done.turned_off);
        assert!(!host.enabled && host.pairing_code.is_empty());
        assert_eq!(host.before_invite, None);
    }

    // Someone who kept the listener on their tailnet gets that back, not every
    // interface: a shared tab listens there even while control is off.
    #[test]
    fn cancelling_puts_the_address_back_too() {
        let mut cfg = off();
        cfg.host.lan = true;
        cfg.host.bind_address = "100.64.0.5".into();
        let mut host = invited(cfg).host;
        assert_eq!(bind_address(&host), ALL_INTERFACES);
        withdraw(&mut host, false);
        assert_eq!(bind_address(&host), "100.64.0.5");
    }

    #[test]
    fn control_that_was_on_before_the_invite_stays_on() {
        let mut cfg = off();
        set_host(&mut cfg.host, true, 0, true);
        let mut host = invited(cfg).host;
        assert!(!cancel_turns_off(&host, false));
        let done = withdraw(&mut host, false);
        assert!(done.invite && !done.turned_off && host.enabled);
    }

    #[test]
    fn a_second_invite_still_goes_back_to_before_the_first() {
        let mut host = invited(invited(off())).host;
        assert!(withdraw(&mut host, false).turned_off);
        assert!(!host.enabled);
    }

    #[test]
    fn turning_control_on_by_hand_since_keeps_it_on() {
        let mut cfg = invited(off());
        set_host(&mut cfg.host, false, 0, true);
        assert_eq!(cfg.host.before_invite, None);
        set_host(&mut cfg.host, true, 0, true);
        let mut host = invited(cfg).host;
        assert!(!withdraw(&mut host, false).turned_off);
        assert!(host.enabled);
    }

    #[test]
    fn a_new_port_is_not_turning_control_on_by_hand() {
        let mut host = invited(off()).host;
        set_host(&mut host, true, 32312, true);
        assert!(withdraw(&mut host, false).turned_off);
        assert_eq!(host.port, 32312);
    }

    #[test]
    fn someone_waiting_to_be_let_in_keeps_it_on() {
        let mut host = invited(off()).host;
        assert!(!cancel_turns_off(&host, true));
        let done = withdraw(&mut host, true);
        assert!(done.invite && !done.turned_off);
        assert!(host.enabled && host.pairing_code.is_empty());
    }

    #[test]
    fn an_invite_that_is_gone_already_changes_nothing() {
        let mut host = invited(off()).host;
        withdraw(&mut host, true);
        let again = withdraw(&mut host, false);
        assert!(!again.invite && !again.turned_off && host.enabled);
    }

    fn with_saved_config(name: &str, test: impl FnOnce(PeerHub)) {
        let _guard = TEST_CFG_GUARD.lock().unwrap_or_else(|e| e.into_inner());
        let tmp = std::env::temp_dir().join(format!("lpm-peer-{name}-{}.json", std::process::id()));
        *TEST_CONFIG_PATH.lock().unwrap() = Some(tmp.clone());
        test(PeerHub::new(Arc::new(Mutex::new(PeerConfig::default()))));
        *TEST_CONFIG_PATH.lock().unwrap() = None;
        let _ = std::fs::remove_file(&tmp);
    }

    fn invite_now(hub: &PeerHub) {
        save_change(hub, |cfg| {
            arm_pairing_code(cfg, "AAAA-BBBB", Some(ALL_INTERFACES))
        })
        .unwrap();
    }

    #[test]
    fn quitting_with_an_invite_out_still_lets_a_cancel_turn_control_off() {
        with_saved_config("invite-restart", |hub| {
            invite_now(&hub);
            let next_launch = PeerHub::new(Arc::new(Mutex::new(load_config())));
            let (done, host) =
                save_change(&next_launch, |cfg| withdraw(&mut cfg.host, false)).unwrap();
            assert!(done.turned_off && !host.enabled);
            assert!(!load_config().host.enabled);
        });
    }

    // An invite waiting since a build that didn't remember may have found control
    // on already.
    #[test]
    fn an_invite_from_an_older_build_leaves_control_on() {
        let saved = r#"{ "enabled": true, "lan": true, "pairingCode": "AAAA-BBBB" }"#;
        let mut host: HostConfig = serde_json::from_str(saved).unwrap();
        assert!(!withdraw(&mut host, false).turned_off);
        assert!(host.enabled);
    }

    #[test]
    fn letting_someone_in_keeps_control_on() {
        with_saved_config("invite-let-in", |hub| {
            invite_now(&hub);
            mint_device(&hub, "Laptop", "macos", None);
            let (done, host) = save_change(&hub, |cfg| withdraw(&mut cfg.host, false)).unwrap();
            assert!(done.invite && !done.turned_off && host.enabled);
        });
    }

    #[test]
    fn using_the_invite_keeps_control_on() {
        with_saved_config("invite-used", |hub| {
            invite_now(&hub);
            assert!(pair_device(&hub, "AAAA-BBBB", "Laptop", "macos", None).is_some());
            assert_eq!(load_config().host.before_invite, None);
            let (done, host) = save_change(&hub, |cfg| withdraw(&mut cfg.host, false)).unwrap();
            assert!(!done.invite && !done.turned_off && host.enabled);
        });
    }
}
