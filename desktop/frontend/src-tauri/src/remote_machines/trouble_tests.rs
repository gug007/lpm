use super::*;

// The rows and words of peerStatus.test.ts and shortStatus, so the phone and
// the sidebar never name one state twice.
fn row(over: Value) -> Value {
    let mut row = json!({ "enabled": true, "connected": false, "lastError": "", "canWake": false });
    for (k, v) in over.as_object().unwrap() {
        row[k] = v.clone();
    }
    row
}

fn told(over: Value) -> (String, bool, Option<&'static str>) {
    let t = trouble(&row(over)).unwrap();
    (t.text, t.problem, t.step)
}

fn words(error: &str) -> String {
    told(json!({ "lastError": error })).0
}

#[test]
fn a_computer_that_answers_has_none() {
    for link in [json!(null), json!({ "health": "ok", "rttMs": 38 })] {
        assert_eq!(of(&row(json!({ "connected": true, "link": link }))), None);
    }
}

#[test]
fn a_link_that_slows_or_stops_answering_says_so() {
    let link = |health: &str| json!({ "health": health, "rttMs": 1400 });
    assert_eq!(
        told(json!({ "connected": true, "link": link("slow") })),
        ("Slow".into(), false, None)
    );
    assert_eq!(
        told(json!({ "connected": true, "link": link("silent") })),
        ("Not responding".into(), false, Some("reconnect"))
    );
    assert_eq!(
        told(json!({ "connected": true, "canWake": true, "link": link("silent") })).2,
        Some("wake")
    );
}

#[test]
fn a_server_lpm_updates_is_updating_not_down() {
    let refused = "Connection refused (os error 61)";
    for connected in [true, false] {
        assert_eq!(
            told(json!({ "connected": connected, "updating": true, "lastError": refused })),
            ("Updating lpm…".into(), false, None)
        );
    }
    let failed = json!({ "connected": true, "updateError": "curl: (22) error: 404" });
    assert_eq!(told(failed), ("Update failed".into(), true, None));
    let down = json!({ "updateError": "curl: (22) error: 404", "lastError": refused });
    assert_eq!(told(down).0, "lpm isn't answering");
}

#[test]
fn each_failure_has_the_sidebars_short_words() {
    for (error, want) in [
        ("Operation timed out (os error 60)", "Not responding"),
        ("Connection timed out (os error 110)", "Not responding"),
        ("Host is down (os error 64)", "Not responding"),
        ("Connection refused (os error 61)", "lpm isn't answering"),
        (
            "No connection could be made because the target machine actively refused it. (os error 10061)",
            "lpm isn't answering",
        ),
        ("No route to host (os error 65)", "Can't be reached"),
        ("failed to lookup address information", "Address not found"),
        ("certificate mismatch", "Its identity doesn't match what we paired with"),
        ("401 Unauthorized", "No longer authorized"),
        ("Connection reset by peer (os error 54)", "Connection dropped"),
        ("cloud-1 didn't answer. Check that it's on.", "Not responding"),
        ("cloud-1 turned the connection away on port 22. Check that SSH is running there", "SSH isn't answering"),
        ("lpm can't find a server called cloud-1. Check the name", "Address not found"),
        ("cloud-1 only accepts SSH keys, and it didn't accept any", "SSH refused the key"),
        ("Permission denied (publickey).", "SSH refused the key"),
        ("Something odd happened. Try 10.0.0.2 again.", "Something odd happened"),
        ("weird failure 1234", "weird failure 1234"),
    ] {
        assert_eq!(words(error), want, "{error}");
    }
    assert_eq!(words(&"é".repeat(400)).chars().count(), WORDS_MAX);
}

#[test]
fn wake_is_the_step_only_while_it_may_be_asleep_and_can_be_woken() {
    let step = |over: Value| told(over).2;
    let timed_out = "Operation timed out (os error 60)";
    assert_eq!(
        step(json!({ "canWake": true, "lastError": timed_out })),
        Some("wake")
    );
    assert_eq!(step(json!({ "lastError": timed_out })), Some("reconnect"));
    for awake in ["Connection refused (os error 61)", "certificate mismatch"] {
        assert_eq!(
            step(json!({ "canWake": true, "lastError": awake })),
            Some("reconnect")
        );
    }
    assert_eq!(
        told(json!({ "canWake": true, "waking": true, "lastError": timed_out })),
        ("Waking it…".into(), false, None)
    );
    assert_eq!(
        told(json!({ "canWake": true, "wakeFailed": true })),
        ("Didn't wake".into(), true, Some("wake"))
    );
}

#[test]
fn a_retry_is_never_the_step_where_it_would_fail_the_same_way() {
    assert_eq!(
        told(json!({ "canWake": true, "lastError": "401 Unauthorized" })).2,
        Some("pairAgain")
    );
    let refused = |kind: &str| {
        told(json!({ "sshHost": "staging", "lastError": "x", "sshIdentity": { "kind": kind } }))
    };
    assert_eq!(
        refused("changed"),
        ("Identity changed".into(), true, Some("settings"))
    );
    assert_eq!(
        refused("unknown"),
        ("Check its identity".into(), true, Some("settings"))
    );
}

#[test]
fn a_dial_under_way_offers_nothing() {
    let connecting = ("Connecting…".to_string(), false, None);
    assert_eq!(told(json!({})), connecting);
    assert_eq!(
        told(json!({ "sshHost": "srv", "tunnel": "connecting", "lastError": "x" })),
        connecting
    );
    assert_eq!(
        told(json!({ "sshHost": "srv", "tunnel": "up" })),
        connecting
    );
    assert_eq!(
        told(json!({ "sshHost": "srv", "tunnel": "down" })),
        ("No SSH connection".into(), true, Some("reconnect"))
    );
}

#[test]
fn the_frame_leaves_out_a_step_there_is_none_of() {
    assert_eq!(
        of(&row(json!({}))),
        Some(json!({ "text": "Connecting…", "tone": "pending" }))
    );
    assert_eq!(
        of(&row(json!({ "lastError": "timed out" }))),
        Some(json!({ "text": "Not responding", "tone": "error", "step": "reconnect" }))
    );
}
