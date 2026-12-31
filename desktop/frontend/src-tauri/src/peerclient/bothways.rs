//! Pairing both ways at once: the machine this one pairs with is sent an invite
//! for this one over the connection they paired on, and pairs back.
use super::*;

/// How long the other machine gets to pair back: six dials, each up to
/// CONNECT_TIMEOUT where nothing answers, but at once on a network that works.
const PAIRS_BACK_WITHIN: Duration = Duration::from_secs(12);

/// What became of the other machine opening this one too, as the UI reads it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) enum PairsBack {
    NotAsked,
    Yes,
    /// Its lpm predates pairing back on an invite.
    TooOld,
    /// It was asked and didn't: it couldn't reach this machine.
    No,
}

impl PairsBack {
    pub(super) fn as_str(self) -> &'static str {
        match self {
            PairsBack::NotAsked => "notAsked",
            PairsBack::Yes => "yes",
            PairsBack::TooOld => "tooOld",
            PairsBack::No => "no",
        }
    }
}

/// Whether the machine that sent `reply` waits for an invite to pair back with.
pub(super) fn waits_for_invite(reply: &Value) -> bool {
    reply.get("reciprocal").and_then(Value::as_bool) == Some(true)
}

/// Let `host_id` open this machine: hand it an invite over the still-open socket.
/// Turns Allow control on when it was off, and an invite waiting already is the
/// one it gets.
pub(super) fn offer(hub: &PeerClientHub, ws: &mut ClientWs) -> bool {
    let Some(app) = hub.app() else { return false };
    let peer_hub = app.state::<peer::PeerHub>().inner().clone();
    let Ok(invite) = peer::waiting_or_new_invite(&app, &peer_hub) else {
        return false;
    };
    let frame = json!({ "t": "reciprocalInvite", "code": invite["code"], "port": invite["port"],
        "hosts": invite["hosts"], "fp": invite["fp"] });
    ws.send(Message::text(frame.to_string())).is_ok()
}

/// Wait for the machine that was offered an invite at `since` to have paired back.
pub(super) fn wait_for(hub: &PeerClientHub, host_id: &str, since: i64) -> PairsBack {
    let deadline = Instant::now() + PAIRS_BACK_WITHIN;
    loop {
        if paired_back(&hub.inner.config.lock().unwrap().host, host_id, since) {
            return PairsBack::Yes;
        }
        if Instant::now() >= deadline {
            return PairsBack::No;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
}

fn paired_back(host: &peer::HostConfig, host_id: &str, since: i64) -> bool {
    host.devices
        .iter()
        .any(|d| d.created_at >= since && !host_id.is_empty() && d.host_id == host_id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::peer::{HostConfig, PeerDevice};

    fn device(host_id: &str, created_at: i64) -> PeerDevice {
        PeerDevice {
            host_id: host_id.into(),
            created_at,
            ..Default::default()
        }
    }

    #[test]
    fn only_the_machine_asked_counts_and_only_from_when_it_was_asked() {
        let mut host = HostConfig::default();
        host.devices = vec![device("air", 100), device("mini", 300), device("", 300)];
        assert!(!paired_back(&host, "air", 200), "paired long ago");
        assert!(paired_back(&host, "mini", 200));
        assert!(!paired_back(&host, "studio", 200));
        assert!(
            !paired_back(&host, "", 200),
            "one that doesn't say who it is"
        );
    }

    #[test]
    fn an_older_machine_never_waits_for_an_invite() {
        assert!(waits_for_invite(
            &json!({ "t": "paired", "reciprocal": true })
        ));
        assert!(!waits_for_invite(&json!({ "t": "paired" })));
        assert!(!waits_for_invite(
            &json!({ "t": "paired", "reciprocal": false })
        ));
    }
}
