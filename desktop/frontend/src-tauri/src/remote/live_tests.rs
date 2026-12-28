use super::push::{forget, START_WAIT_MS};
use super::*;
use base64::Engine;

fn entry(key: &str, value: &str, pane: &str, ts: i64) -> (String, StatusEntry) {
    (
        "web".to_string(),
        StatusEntry {
            key: key.into(),
            value: value.into(),
            pane_id: pane.into(),
            timestamp: ts,
            ..Default::default()
        },
    )
}

#[test]
fn the_agent_waiting_on_you_comes_first() {
    let entries = [
        entry("claude_code_a", STATUS_RUNNING, "t1", 300),
        entry("codex_b", STATUS_WAITING, "t2", 100),
        entry("claude_code_c", STATUS_DONE, "t3", 400),
    ];
    let labels = HashMap::from([("t2".to_string(), "Codex".to_string())]);
    let snap = snapshot(&entries, &labels, 1_000);
    assert_eq!(snap["live"], true);
    assert_eq!(snap["waiting"], 1);
    assert_eq!(snap["working"], 1);
    let agents = snap["agents"].as_array().unwrap();
    assert_eq!(agents[0]["key"], "codex_b");
    assert_eq!(agents[0]["terminal"], "Codex");
    assert_eq!(agents[0]["agent"], "codex");
    assert_eq!(agents[1]["state"], STATUS_RUNNING);
    assert_eq!(agents[2]["state"], STATUS_DONE);
}

#[test]
fn only_a_lead_waiting_on_a_permission_prompt_is_read_for_allow() {
    let waiting = [
        entry("claude_code_a", STATUS_WAITING, "t1", 100),
        entry("claude_code_b", STATUS_WAITING, "t2", 200),
    ];
    let snap = snapshot(&waiting, &HashMap::new(), 1_000);
    let lead = lead_permission_prompt(&waiting, &snap);
    assert_eq!(lead.map(|e| e.pane_id.as_str()), Some("t1"));

    let mut form = waiting.clone();
    form[0].1.form = true;
    let snap = snapshot(&form, &HashMap::new(), 1_000);
    assert!(lead_permission_prompt(&form, &snap).is_none());

    let working = [entry("claude_code_a", STATUS_RUNNING, "t1", 200)];
    let snap = snapshot(&working, &HashMap::new(), 1_000);
    assert!(lead_permission_prompt(&working, &snap).is_none());

    let other_agent = [entry("gemini_a", STATUS_WAITING, "t1", 200)];
    let snap = snapshot(&other_agent, &HashMap::new(), 1_000);
    assert!(lead_permission_prompt(&other_agent, &snap).is_none());
}

#[test]
fn nothing_at_work_ends_it_and_old_finishes_drop_out() {
    let now = 10 * RECENT_MS;
    let entries = [
        entry("claude_code_a", STATUS_DONE, "t1", now - 1_000),
        entry("claude_code_b", STATUS_DONE, "t2", now - RECENT_MS - 1),
    ];
    let snap = snapshot(&entries, &HashMap::new(), now);
    assert_eq!(snap["live"], false);
    assert_eq!(snap["agents"].as_array().unwrap().len(), 1);
}

#[test]
fn an_end_with_no_agent_left_comes_down_at_once() {
    let now = 10 * RECENT_MS;
    let done = [entry("claude_code_a", STATUS_DONE, "t1", now - 1_000)];
    let soon = now_millis() / 1000;
    assert!(dismiss_at(&snapshot(&done, &HashMap::new(), now)) >= soon + LINGER_SECS);
    assert!(dismiss_at(&snapshot(&[], &HashMap::new(), now)) <= soon + 1);
}

#[test]
fn at_most_four_agents_are_listed() {
    let entries: Vec<_> = (0..6)
        .map(|i| {
            entry(
                &format!("claude_code_{i}"),
                STATUS_RUNNING,
                &format!("t{i}"),
                i,
            )
        })
        .collect();
    let snap = snapshot(&entries, &HashMap::new(), 100);
    assert_eq!(snap["working"], 6);
    assert_eq!(snap["agents"].as_array().unwrap().len(), MAX_AGENTS);
}

fn reg<'a>(on: bool, token: &'a str, start_token: &'a str, env: &'a str) -> Registration<'a> {
    Registration {
        on,
        token,
        start_token,
        env,
        dismissed: false,
    }
}

#[test]
fn the_longest_wait_comes_first() {
    let entries = [
        entry("claude_code_a", STATUS_WAITING, "t1", 300),
        entry("codex_b", STATUS_WAITING, "t2", 100),
        entry("claude_code_c", STATUS_RUNNING, "t3", 50),
        entry("claude_code_d", STATUS_RUNNING, "t4", 200),
    ];
    let snap = snapshot(&entries, &HashMap::new(), 1_000);
    let keys: Vec<_> = snap["agents"]
        .as_array()
        .unwrap()
        .iter()
        .map(|a| a["key"].as_str().unwrap().to_string())
        .collect();
    assert_eq!(
        keys,
        ["codex_b", "claude_code_a", "claude_code_d", "claude_code_c"]
    );
}

#[test]
fn an_iphone_needs_a_token_and_an_android_phone_does_not() {
    let mut iphone = Device::default();
    assert!(!apply(&mut iphone, &reg(true, "", "", "production")));
    assert!(!iphone.live_updates);
    assert!(!apply(&mut iphone, &reg(true, "zz", "", "production")));
    assert!(apply(&mut iphone, &reg(true, "abcd12", "", "sandbox")));
    assert_eq!(iphone.live_token, "abcd12");
    assert!(iphone.live_updates);
    assert!(apply(&mut iphone, &reg(false, "", "", "")));
    assert!(!iphone.live_updates && iphone.live_token.is_empty());

    let mut android = Device {
        push_platform: PUSH_PLATFORM_FCM.to_string(),
        ..Default::default()
    };
    assert!(apply(&mut android, &reg(true, "", "", "")));
    assert!(android.live_updates && android.live_token.is_empty());
}

#[test]
fn a_start_token_keeps_the_activity_token_and_a_swipe_drops_it() {
    let mut iphone = Device::default();
    assert!(apply(&mut iphone, &reg(true, "aa11", "", "production")));
    assert!(apply(&mut iphone, &reg(true, "", "bb22", "production")));
    assert_eq!(iphone.live_token, "aa11");
    assert_eq!(iphone.live_start_token, "bb22");

    let swiped = Registration {
        dismissed: true,
        ..reg(true, "", "", "production")
    };
    assert!(apply(&mut iphone, &swiped));
    assert!(iphone.live_token.is_empty());
    assert_eq!(iphone.live_start_token, "bb22");
    assert!(iphone.live_updates);

    assert!(apply(&mut iphone, &reg(false, "", "", "")));
    assert!(iphone.live_start_token.is_empty() && !iphone.live_updates);
}

#[test]
fn only_an_iphone_with_no_activity_up_is_started() {
    let key = base64::engine::general_purpose::STANDARD.encode([7u8; 32]);
    let device = |id: &str, token: &str, start: &str| Device {
        id: id.into(),
        push_key: key.clone(),
        live_updates: true,
        live_token: token.into(),
        live_start_token: start.into(),
        live_env: "production".into(),
        ..Default::default()
    };
    let devices = [
        device("up", "aa11", "bb22"),
        device("none", "", "cc33"),
        device("old", "", ""),
        device("watching", "", "dd44"),
    ];
    let on_screen = std::collections::HashSet::from(["watching".to_string()]);
    let routes = |can_start| {
        targets(&devices, &on_screen, can_start)
            .into_iter()
            .map(|(d, route)| (d.id, d.token, route))
            .collect::<Vec<_>>()
    };
    let up = ("up".to_string(), "aa11".to_string(), Route::Update);
    let none = ("none".to_string(), "cc33".to_string(), Route::Start);
    assert_eq!(routes(true), [up.clone(), none]);
    assert_eq!(routes(false), [up]);
}

#[test]
fn a_start_waits_for_its_token_and_a_swipe_for_the_work_to_end() {
    let mut holds = HashMap::new();
    assert!(may_start(&mut holds, "p", true, 0));
    assert!(!may_start(&mut holds, "p", false, 0));

    holds.insert("p".to_string(), Hold::Started(0));
    assert!(!may_start(&mut holds, "p", true, START_WAIT_MS - 1));
    assert!(may_start(&mut holds, "p", true, START_WAIT_MS));

    holds.insert("p".to_string(), Hold::Dismissed);
    assert!(!may_start(&mut holds, "p", true, 0));
    assert!(!may_start(&mut holds, "p", false, 0));
    assert!(may_start(&mut holds, "p", true, 0));
}

#[test]
fn a_start_names_the_machine_and_goes_at_once() {
    let iphone = Device {
        push_key: base64::engine::general_purpose::STANDARD.encode([7u8; 32]),
        live_updates: true,
        live_start_token: "cc33".into(),
        live_env: "production".into(),
        ..Default::default()
    };
    let (dev, _) = targets(&[iphone], &Default::default(), true).remove(0);
    let body = relay_body(
        &dev,
        "YmxvYg==".into(),
        Event::Start("srv-1"),
        true,
        Some(9_999),
    );
    let body: Value = serde_json::from_str(&body).unwrap();
    assert_eq!(body["event"], "start");
    assert_eq!(body["type"], "liveactivity");
    assert_eq!(body["serverId"], "srv-1");
    assert_eq!(body["token"], "cc33");
    assert_eq!(body["urgent"], true);
    assert_eq!(body["staleAt"], 9, "the relay takes seconds");
}

#[test]
fn an_unchanged_snapshot_goes_again_only_once_it_is_due() {
    let last = Sent {
        digest: "a".into(),
        waiting: 0,
        at: 1_000,
    };
    assert!(last.says("a", 1_000 + REFRESH_MS - 1));
    assert!(!last.says("b", 1_001));
    assert!(!last.says("a", 1_000 + REFRESH_MS));
    let missed_two = 2 * REFRESH_MS;
    assert!(missed_two < STALE_MS, "one lost refresh isn't out of date");
}

#[test]
fn the_next_refresh_waits_for_the_oldest_card() {
    let sent = |at| Sent {
        digest: String::new(),
        waiting: 0,
        at,
    };
    let now = 10 * REFRESH_MS;
    let cards = [sent(now - 1_000), sent(now - 90_000)];
    let ms = |cards: &[Sent]| next_refresh(cards.iter(), now).as_millis() as i64;
    assert_eq!(ms(&cards), REFRESH_MS - 90_000);
    assert_eq!(ms(&[]), REFRESH_MS);
    assert_eq!(ms(&[sent(0)]), 60_000, "one that failed waits a minute");
}

#[test]
fn a_spent_activity_token_leaves_the_start_token_its_environment() {
    let mut iphone = Device {
        live_token: "aa11".into(),
        live_start_token: "bb22".into(),
        live_env: "sandbox".into(),
        ..Default::default()
    };
    forget(&mut iphone, "aa11");
    assert_eq!(iphone.live_token, "");
    assert_eq!(iphone.live_start_token, "bb22");
    assert_eq!(iphone.live_env, "sandbox");
    forget(&mut iphone, "bb22");
    assert_eq!(iphone.live_start_token, "");
    assert_eq!(iphone.live_env, "");
}

// The prompt that was drawn too late to be read left Allow off the Lock Screen for
// as long as it waited.
#[test]
fn a_prompt_that_couldnt_be_read_is_tried_again_until_it_is() {
    let (_, lead) = entry("claude_code_a", STATUS_WAITING, "t1", 100);
    let mut last = LeadRead::new();
    assert_eq!(last.of(&lead), None);
    last.keep(&lead, None);
    assert_eq!(last.of(&lead), Some(None), "read, with nothing to show");
    let read = json!({ "id": "0123456789abcdef" });
    last.keep(&lead, Some(read.clone()));
    assert_eq!(last.of(&lead), Some(Some(&read)));
    let (_, next) = entry("claude_code_a", STATUS_WAITING, "t1", 200);
    assert_eq!(last.of(&next), None, "the next wait is read anew");
}
