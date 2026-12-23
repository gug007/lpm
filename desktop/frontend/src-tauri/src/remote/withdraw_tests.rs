use super::*;
use base64::Engine;

fn set(ids: &[&str]) -> HashSet<String> {
    ids.iter().map(|s| s.to_string()).collect()
}

fn keys(k: &[&str]) -> Vec<String> {
    k.iter().map(|s| s.to_string()).collect()
}

fn everyone() -> Vec<String> {
    keys(&["ipad", "pixel", "iphone"])
}

fn key(project: &str, k: &str) -> Key {
    (project.to_string(), k.to_string())
}

fn due(entries: &[(&str, &[Key])]) -> Due {
    entries
        .iter()
        .map(|(d, ks)| (d.to_string(), ks.to_vec()))
        .collect()
}

/// A Mac that has already looked at `project`'s statuses this run.
fn seen(project: &str) -> Withdrawals {
    let w = Withdrawals::default();
    w.appeared(project, &[], &HashSet::new());
    w
}

#[test]
fn a_phone_pushed_about_it_is_told_at_once_and_a_linked_one_after_a_moment() {
    let w = seen("web");
    w.appeared("web", &keys(&["claude:1"]), &set(&["ipad", "pixel"]));
    w.alerted("web", "claude:1", "pixel");
    let ended = w.ended("web", &keys(&["claude:1"]), &everyone());
    assert_eq!(ended.now, due(&[("pixel", &[key("web", "claude:1")])]));
    assert!(ended.gather);
    assert_eq!(w.take(true), due(&[("ipad", &[key("web", "claude:1")])]));
}

#[test]
fn a_phone_that_links_up_while_it_is_there_may_show_it() {
    let w = seen("web");
    w.appeared("web", &keys(&["claude:1"]), &HashSet::new());
    w.connected("iphone");
    let ended = w.ended("web", &keys(&["claude:1"]), &everyone());
    assert!(ended.now.is_empty());
    assert_eq!(w.take(true), due(&[("iphone", &[key("web", "claude:1")])]));
}

#[test]
fn what_was_there_before_this_mac_started_is_taken_back_from_every_phone_at_once() {
    let w = Withdrawals::default();
    w.appeared("web", &keys(&["claude:1", "codex:2"]), &HashSet::new());
    let ended = w.ended("web", &keys(&["claude:1", "codex:2"]), &everyone());
    assert_eq!(ended.now.len(), 3);
    assert_eq!(ended.now["ipad"], vec![key("web", "claude:1"), key("web", "codex:2")]);
    assert!(!ended.gather);
}

#[test]
fn a_key_nobody_was_told_about_sends_nothing() {
    let w = seen("web");
    w.appeared("web", &keys(&["claude:1"]), &HashSet::new());
    assert_eq!(w.ended("web", &keys(&["claude:1"]), &everyone()), Ended::default());
    assert!(w.take(true).is_empty());
}

#[test]
fn what_linked_phones_hold_goes_in_one_push_per_phone_on_one_timer() {
    let w = seen("web");
    w.appeared("api", &[], &HashSet::new());
    w.appeared("web", &keys(&["claude:1", "claude:2"]), &set(&["ipad"]));
    w.appeared("api", &keys(&["codex:1"]), &set(&["ipad"]));
    assert!(w.ended("web", &keys(&["claude:1"]), &everyone()).gather);
    assert!(!w.ended("api", &keys(&["codex:1"]), &everyone()).gather);
    assert!(!w.ended("web", &keys(&["claude:2"]), &everyone()).gather);
    let pending = w.take(true);
    assert_eq!(pending["ipad"].len(), 3);
    assert_eq!(payloads("srv", &pending["ipad"], None).len(), 1);

    w.appeared("web", &keys(&["claude:3"]), &set(&["ipad"]));
    assert!(w.ended("web", &keys(&["claude:3"]), &everyone()).gather);
}

#[test]
fn a_push_sent_at_once_takes_along_what_was_gathering_for_that_phone() {
    let w = seen("web");
    w.appeared("web", &keys(&["claude:1", "claude:2"]), &set(&["ipad"]));
    w.ended("web", &keys(&["claude:1"]), &everyone());
    w.alerted("web", "claude:2", "ipad");
    let ended = w.ended("web", &keys(&["claude:2"]), &everyone());
    assert_eq!(
        ended.now,
        due(&[("ipad", &[key("web", "claude:2"), key("web", "claude:1")])])
    );
    assert!(w.take(true).is_empty());
}

#[test]
fn a_newer_alert_about_a_key_drops_its_gathering_withdrawal_for_that_phone_only() {
    let w = seen("web");
    w.appeared("web", &keys(&["claude:1", "claude:2"]), &set(&["ipad", "pixel"]));
    w.ended("web", &keys(&["claude:1", "claude:2"]), &everyone());
    w.alerted("web", "claude:1", "ipad");
    w.alerted("api", "claude:2", "ipad");
    let pending = w.take(true);
    assert_eq!(pending["ipad"], vec![key("web", "claude:2")]);
    assert_eq!(pending["pixel"].len(), 2);

    w.appeared("web", &keys(&["claude:3"]), &set(&["ipad"]));
    w.ended("web", &keys(&["claude:3"]), &everyone());
    w.alerted("web", "claude:3", "ipad");
    assert!(w.take(true).is_empty());
    let ended = w.ended("web", &keys(&["claude:3"]), &everyone());
    assert_eq!(ended.now, due(&[("ipad", &[key("web", "claude:3")])]));
}

#[test]
fn a_key_comes_back_with_its_own_holders() {
    let w = seen("web");
    w.appeared("web", &keys(&["claude:1"]), &set(&["ipad"]));
    w.ended("web", &keys(&["claude:1"]), &everyone());
    w.take(true);
    w.appeared("web", &keys(&["claude:1"]), &set(&["pixel"]));
    w.ended("web", &keys(&["claude:1"]), &everyone());
    assert_eq!(w.take(true).keys().collect::<Vec<_>>(), vec!["pixel"]);
}

#[test]
fn a_withdrawal_carries_this_macs_server_id_and_each_key() {
    let ks = vec![key("web-app", "pane-1"), key("api", "pane-2")];
    let out = payloads("srv-a", &ks, None);
    assert_eq!(out.len(), 1);
    let v: Value = serde_json::from_str(&out[0]).unwrap();
    assert_eq!(v["serverId"], "srv-a");
    let cleared = v["clear"].as_array().unwrap();
    assert_eq!(cleared[0]["project"], "web-app");
    assert_eq!(cleared[0]["key"], "pane-1");
    assert_eq!(cleared[1]["project"], "api");
    assert_eq!(cleared[1]["key"], "pane-2");
}

#[test]
fn many_withdrawals_are_split_to_fit_a_push() {
    let ks: Vec<Key> = (0..120)
        .map(|i| key("a-project-with-a-long-name", &format!("claude:%{i}-pane")))
        .collect();
    let out = payloads("srv-a", &ks, None);
    assert!(out.len() > 1);
    assert!(out.iter().all(|p| p.len() <= push_fit::PLAINTEXT_BYTES));
    let carried: Vec<String> = out
        .iter()
        .flat_map(|p| {
            let v: Value = serde_json::from_str(p).unwrap();
            v["clear"]
                .as_array()
                .unwrap()
                .iter()
                .map(|e| e["key"].as_str().unwrap().to_string())
                .collect::<Vec<_>>()
        })
        .collect();
    assert_eq!(carried, ks.iter().map(|(_, k)| k.clone()).collect::<Vec<_>>());
}

#[test]
fn every_phone_with_a_token_and_key_is_told_whatever_its_alerts() {
    let b64 = |b: [u8; 32]| base64::engine::general_purpose::STANDARD.encode(b);
    let dev = |id: &str, token: &str, key: String| Device {
        id: id.into(),
        apns_token: token.into(),
        apns_env: "production".into(),
        push_key: key,
        ..Default::default()
    };
    let devices = vec![
        dev("muted", "aa", b64([1u8; 32])),
        dev("open", "bb", b64([2u8; 32])),
        dev("no-token", "", b64([3u8; 32])),
        dev("bad-key", "cc", "short".into()),
        dev("idle", "dd", b64([4u8; 32])),
    ];
    let pending: HashMap<String, Vec<Key>> = ["muted", "open", "no-token", "bad-key"]
        .iter()
        .map(|id| (id.to_string(), vec![key("web", "claude:1")]))
        .collect();
    let ids: Vec<String> = plan(&pending, &devices, "srv", |_| None)
        .into_iter()
        .map(|(d, _)| d.id)
        .collect();
    assert_eq!(ids, vec!["muted", "open"]);
}

#[test]
fn a_counting_phone_is_told_when_any_agent_it_counted_ends() {
    let w = seen("web");
    w.appeared("web", &keys(&["claude:1"]), &HashSet::new());
    w.counted("ipad", &[key("web", "claude:1"), key("api", "claude:2")]);
    let ended = w.ended("web", &keys(&["claude:1"]), &everyone());
    assert_eq!(ended.now, due(&[("ipad", &[key("web", "claude:1")])]));
    let ended = w.ended("api", &keys(&["claude:2"]), &everyone());
    assert_eq!(ended.now, due(&[("ipad", &[key("api", "claude:2")])]));
}

#[test]
fn a_wait_that_moved_on_is_let_go_once_by_a_phone_that_held_it() {
    let w = seen("web");
    w.appeared("web", &keys(&["claude:1"]), &set(&["pixel"]));
    w.alerted("web", "claude:1", "ipad");
    let wait = key("web", "claude:1");
    assert!(w.let_go(&wait, "ipad"));
    assert!(!w.let_go(&wait, "ipad"));
    assert!(w.let_go(&wait, "pixel"), "a linked phone showed it too");
    assert!(!w.let_go(&wait, "iphone"), "never heard of it");
    assert!(!w.let_go(&key("web", "claude:9"), "ipad"));
}

#[test]
fn every_withdrawal_carries_the_count_and_a_count_goes_alone() {
    let count = Some(Count { waiting: 2, at: 7 });
    let ks: Vec<Key> = (0..120)
        .map(|i| key("a-project-with-a-long-name", &format!("claude:%{i}-pane")))
        .collect();
    let out = payloads("srv-a", &ks, count);
    assert!(out.len() > 1);
    for p in &out {
        assert!(p.len() <= push_fit::PLAINTEXT_BYTES);
        let v: Value = serde_json::from_str(p).unwrap();
        assert_eq!((&v["waiting"], &v["waitingAt"]), (&json!(2), &json!(7)));
    }
    let alone = payloads("srv-a", &[], count);
    assert_eq!(alone.len(), 1);
    let v: Value = serde_json::from_str(&alone[0]).unwrap();
    assert_eq!((&v["clear"], &v["waiting"]), (&json!([]), &json!(2)));
    assert!(payloads("srv-a", &[], None).is_empty());
}

#[test]
fn only_a_wait_that_became_something_else_stopped_waiting() {
    let was = |k: &str, value: &str| (key("web", k), (value.to_string(), 1));
    let before = [
        was("claude:1", "Waiting"),
        was("claude:2", "Waiting"),
        was("claude:3", "Done"),
    ]
    .into();
    let now = |k: &str, value: &str| (k.to_string(), value.to_string(), 2);
    let entries = [
        now("claude:1", "Done"),
        now("claude:2", "Waiting"),
        now("claude:3", "Error"),
        now("claude:4", "Done"),
    ];
    assert_eq!(
        stopped_waiting(&before, "web", &entries),
        [("claude:1".to_string(), "Done".to_string())]
    );
    assert!(stopped_waiting(&before, "api", &entries).is_empty());
}
