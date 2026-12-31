//! What a phone is told about a paired computer that isn't answering, or only
//! slowly: the few words this computer's sidebar has for it (peerStatus.ts and
//! shortStatus.ts) and the one step most likely to bring it back
//! (sidebarStatus.ts). The phone sends a step it can take back as `machineStep`.
use crate::peerclient::PeerClientHub;
use serde_json::{json, Value};

const WORDS_MAX: usize = 120;

#[derive(Debug, PartialEq)]
struct Trouble {
    text: String,
    problem: bool,
    step: Option<&'static str>,
}

/// Trouble of the computer a peers row is about, or None while all is well.
pub(super) fn of(row: &Value) -> Option<Value> {
    let t = trouble(row)?;
    let mut v = json!({
        "text": t.text,
        "tone": if t.problem { "error" } else { "pending" },
    });
    if let Some(step) = t.step {
        v["step"] = json!(step);
    }
    Some(v)
}

/// `machineStep`: Wake or Reconnect pressed on a phone. No reply: the state it
/// changes goes to every phone in the next `machines` frame.
pub(super) fn take_step(hub: &PeerClientHub, v: &Value) {
    let (slug, step) = (text(v, "slug"), text(v, "step"));
    let _ = match step {
        "wake" => hub.wake(slug),
        "reconnect" => hub.reconnect(slug),
        _ => Ok(()),
    };
}

fn text<'a>(v: &'a Value, key: &str) -> &'a str {
    v.get(key).and_then(Value::as_str).unwrap_or_default()
}

fn is(row: &Value, key: &str) -> bool {
    row.get(key).and_then(Value::as_bool).unwrap_or(false)
}

fn trouble(row: &Value) -> Option<Trouble> {
    let pending = |words: &str| Trouble {
        text: words.into(),
        problem: false,
        step: None,
    };
    if is(row, "updating") {
        return Some(pending("Updating lpm…"));
    }
    if is(row, "connected") {
        return match text(&row["link"], "health") {
            "silent" => Some(Trouble {
                step: Some(if is(row, "canWake") {
                    "wake"
                } else {
                    "reconnect"
                }),
                ..pending("Not responding")
            }),
            "slow" => Some(pending("Slow")),
            _ if !text(row, "updateError").trim().is_empty() => Some(Trouble {
                problem: true,
                ..pending("Update failed")
            }),
            _ => None,
        };
    }
    let error = text(row, "lastError");
    let identity = &row["sshIdentity"];
    if identity.is_object() {
        let changed = text(identity, "kind") == "changed";
        return Some(Trouble {
            text: if changed {
                "Identity changed"
            } else {
                "Check its identity"
            }
            .into(),
            problem: true,
            step: Some("settings"),
        });
    }
    if is(row, "waking") {
        return Some(pending("Waking it…"));
    }
    if is(row, "wakeFailed") {
        return Some(Trouble {
            text: "Didn't wake".into(),
            problem: true,
            step: Some("wake"),
        });
    }
    let over_ssh = !text(row, "sshHost").is_empty();
    let tunnel = text(row, "tunnel");
    let words = if over_ssh && tunnel == "connecting" {
        return Some(pending("Connecting…"));
    } else if !error.trim().is_empty() {
        short_words(error)
    } else if over_ssh && tunnel != "up" {
        "No SSH connection".into()
    } else {
        return Some(pending("Connecting…"));
    };
    let step = if is_revoked(error) {
        "pairAgain"
    } else if is(row, "canWake") && may_be_asleep(error) {
        "wake"
    } else {
        "reconnect"
    };
    Some(Trouble {
        text: words,
        problem: true,
        step: Some(step),
    })
}

/// Why a connection failed, in the words the sidebar has room for.
fn short_words(raw: &str) -> String {
    let s = raw.to_lowercase();
    let has = |signs: &[&str]| signs.iter().any(|sign| s.contains(sign));
    let code = os_error(&s);
    let coded = |codes: &[u32]| code.is_some_and(|c| codes.contains(&c));
    let silent = [
        "timed out",
        "timeout",
        "host is down",
        "did not properly respond",
    ];
    let known = if has(&silent) || coded(&[60, 110, 10060]) {
        "Not responding"
    } else if has(&["connection refused", "actively refused"]) || coded(&[61, 111, 10061]) {
        "lpm isn't answering"
    } else if has(&["no route to host", "network is unreachable"]) || coded(&[51, 65, 113]) {
        "Can't be reached"
    } else if has(&[
        "nodename nor servname",
        "name or service not known",
        "failed to lookup",
    ]) {
        "Address not found"
    } else if has(&["certificate", "fingerprint", "handshake"]) {
        "Its identity doesn't match what we paired with"
    } else if is_revoked(raw) {
        "No longer authorized"
    } else if has(&["connection reset"]) || coded(&[54]) {
        "Connection dropped"
    } else if has(&["only accepts ssh keys"])
        || (has(&["permission denied"]) && has(&["publickey"]))
    {
        "SSH refused the key"
    } else if has(&["didn't answer."]) {
        "Not responding"
    } else if has(&["turned the connection away"]) {
        "SSH isn't answering"
    } else if has(&["can't find a server called"]) {
        "Address not found"
    } else {
        return first_clause(raw);
    };
    known.into()
}

/// Where the first sentence or clause ends, so what is left still reads as one.
fn first_clause(raw: &str) -> String {
    let raw = raw.trim();
    let end = [". ", "! ", "? ", ".\n", " — "]
        .iter()
        .filter_map(|mark| raw.find(mark))
        .min()
        .unwrap_or(raw.len());
    raw[..end].chars().take(WORDS_MAX).collect()
}

fn os_error(s: &str) -> Option<u32> {
    let rest = s.split_once("os error ")?.1;
    rest.split(|c: char| !c.is_ascii_digit())
        .next()?
        .parse()
        .ok()
}

fn is_revoked(raw: &str) -> bool {
    let s = raw.to_lowercase();
    ["unauthorized", "auth failed", "401"]
        .iter()
        .any(|sign| s.contains(sign))
}

/// Whether it going quiet looks like sleep: something that answers, if only to
/// refuse, is awake.
fn may_be_asleep(error: &str) -> bool {
    let s = error.to_lowercase();
    s.trim().is_empty()
        || [
            "timed out",
            "timeout",
            "host is down",
            "did not properly respond",
            "no route to host",
            "unreachable",
            "nodename",
            "lookup",
        ]
        .iter()
        .any(|sign| s.contains(sign))
}

#[cfg(test)]
#[path = "trouble_tests.rs"]
mod tests;
