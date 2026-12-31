//! What `lpm connections` says about a computer this one connects to: how it is,
//! and what brings it back when it isn't connected. The same reading of an error
//! as the app's rows (desktop/frontend/src/peer/dialFailure.ts, peerStatus.ts).

use serde_json::Value;

#[derive(Debug, PartialEq)]
pub struct PeerState {
    pub state: &'static str,
    pub next: String,
}

/// A state, and what to do next about it.
type Sentence = (&'static str, &'static str);

const PAUSED: Sentence = ("paused here", "resume it in Settings → Connections");
const REVOKED: Sentence = (
    "not paired any more",
    "it no longer accepts this computer: pair again with a new invite",
);
const IDENTITY: Sentence = (
    "not connected",
    "check its identity in Settings → Connections",
);

const SIGNS: [(&[&str], Sentence); 5] = [
    (&["unauthorized", "auth failed"], REVOKED),
    (
        &[
            "timed out",
            "timeout",
            "host is down",
            "did not properly respond",
        ],
        (
            "not responding",
            "it may be asleep or on another network: wake it, or check that lpm is open there",
        ),
    ),
    (
        &["connection refused", "actively refused"],
        (
            "not reachable",
            "lpm isn't running there, or Allow control is off",
        ),
    ),
    (
        &["no route to host", "network is unreachable"],
        (
            "not reachable",
            "it isn't on this network: connect both to the same one, or use Tailscale",
        ),
    ),
    (
        &[
            "nodename nor servname",
            "name or service not known",
            "failed to lookup",
        ],
        (
            "not reachable",
            "its address can't be found: check it, or pair again with a new invite",
        ),
    ),
];

/// The same failures by their number, as another system may word them otherwise.
const NUMBERS: [(&[&str], usize); 3] = [
    (&["60", "110", "10060"], 1),
    (&["61", "111", "10061"], 2),
    (&["51", "65", "113"], 3),
];

fn sentence(error: &str) -> Option<Sentence> {
    let said = error.to_lowercase();
    let numbered = |numbers: &[&str]| {
        numbers
            .iter()
            .any(|n| said.contains(&format!("os error {n})")))
    };
    SIGNS
        .iter()
        .find(|(signs, _)| signs.iter().any(|s| said.contains(s)))
        .or_else(|| {
            let (_, at) = NUMBERS.iter().find(|(n, _)| numbered(n))?;
            SIGNS.get(*at)
        })
        .map(|(_, sentence)| *sentence)
}

pub fn of(peer: &Value) -> PeerState {
    let text = |k: &str| peer.get(k).and_then(Value::as_str).unwrap_or("").trim();
    let say = |(state, next): (&'static str, &str)| PeerState {
        state,
        next: next.to_string(),
    };
    if peer.get("enabled").and_then(Value::as_bool) == Some(false) {
        return say(PAUSED);
    }
    if peer.get("connected").and_then(Value::as_bool) == Some(true) {
        return say(("connected", ""));
    }
    if peer.get("updating").and_then(Value::as_bool) == Some(true) {
        return say(("updating lpm", "it connects again once lpm there restarts"));
    }
    if peer.get("sshIdentity").is_some_and(Value::is_object) {
        return say(IDENTITY);
    }
    let error = text("lastError");
    if error.is_empty() || text("tunnel") == "connecting" {
        return say(("connecting", ""));
    }
    if let Some(sentence) = sentence(error) {
        return say(sentence);
    }
    // One reached over SSH says in full what to check already.
    let silent = error.contains("didn't answer.");
    say((if silent { "not responding" } else { "offline" }, error))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn away(error: &str) -> PeerState {
        of(&json!({ "enabled": true, "connected": false, "lastError": error }))
    }

    #[test]
    fn a_paused_computer_isnt_called_offline() {
        let row = json!({ "enabled": false, "connected": false, "lastError": "Connection refused (os error 61)" });
        assert_eq!(of(&row).state, "paused here");
        assert_eq!(of(&row).next, "resume it in Settings → Connections");
    }

    #[test]
    fn a_known_failure_says_what_to_do_next() {
        for (error, state, next) in [
            (
                "Connection refused (os error 61)",
                "not reachable",
                "Allow control is off",
            ),
            (
                "Verbindung verweigert (os error 10061)",
                "not reachable",
                "Allow control is off",
            ),
            (
                "Operation timed out (os error 60)",
                "not responding",
                "wake it",
            ),
            ("unauthorized", "not paired any more", "pair again"),
            (
                "No route to host (os error 65)",
                "not reachable",
                "this network",
            ),
            (
                "failed to lookup address information",
                "not reachable",
                "address",
            ),
        ] {
            let said = away(error);
            assert_eq!(said.state, state, "{error}");
            assert!(said.next.contains(next), "{error}: {}", said.next);
            assert!(!said.next.contains("os error"));
        }
    }

    #[test]
    fn an_unknown_failure_is_printed_as_it_came() {
        let said = away("weird failure 1234");
        assert_eq!(
            (said.state, said.next.as_str()),
            ("offline", "weird failure 1234")
        );
        assert_eq!(away("read failed (os error 6)").state, "offline");
        let ssh = "box didn't answer. Check that it's on.";
        assert_eq!(away(ssh).state, "not responding");
        assert_eq!(away(ssh).next, ssh);
    }

    #[test]
    fn one_that_is_up_or_on_its_way_needs_nothing() {
        let up = json!({ "enabled": true, "connected": true, "lastError": "old" });
        assert_eq!((of(&up).state, of(&up).next.as_str()), ("connected", ""));
        assert_eq!(away("").state, "connecting");
        let updating = json!({ "updating": true, "lastError": "Connection refused (os error 61)" });
        assert_eq!(of(&updating).state, "updating lpm");
        let changed =
            json!({ "enabled": true, "sshIdentity": { "kind": "changed" }, "lastError": "x" });
        assert_eq!(of(&changed).state, "not connected");
    }
}
