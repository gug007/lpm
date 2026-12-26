use super::*;
use crate::agent_limits::{LimitWindow, ProviderLimits};

fn reading(id: &str, identity: Option<&str>, weekly: f64) -> ProviderLimits {
    ProviderLimits {
        provider: "claude".into(),
        account_id: Some(id.into()),
        weekly: Some(LimitWindow {
            used_percent: weekly,
            resets_at: 9_999_999_999,
            ..Default::default()
        }),
        updated_at: 1,
        identity: identity.map(str::to_string),
        ..Default::default()
    }
}

#[test]
fn only_two_known_accounts_that_differ_are_a_switch() {
    assert!(switched(Some("a:o"), Some("b:o")));
    assert!(!switched(Some("a:o"), Some("a:o")));
    assert!(
        !switched(None, Some("a:o")),
        "a reading that never said is kept"
    );
    assert!(
        !switched(Some("a:o"), None),
        "a profile signed out says nothing"
    );
}

#[test]
fn readings_of_a_login_the_profile_no_longer_holds_are_found() {
    let mut snapshot = HashMap::new();
    snapshot.insert(
        "claude:default".to_string(),
        reading("default", Some("main:o"), 100.0),
    );
    snapshot.insert(
        "claude:second".to_string(),
        reading("second", Some("second:o"), 48.0),
    );
    snapshot.insert(
        "codex".to_string(),
        ProviderLimits {
            provider: "codex".into(),
            ..Default::default()
        },
    );
    let now = |_: &str| Some("main:o".to_string());
    assert_eq!(
        switched_keys(&snapshot, now, |_| None),
        vec!["claude:second".to_string()]
    );
}

#[test]
fn a_reading_of_another_account_replaces_rather_than_merges() {
    let store = AgentLimitsStore::new();
    store.set(
        "claude:second",
        reading("second", Some("second:o"), 84.0),
        100,
        true,
    );
    store.set(
        "claude:second",
        reading("second", Some("main:o"), 30.0),
        200,
        true,
    );
    let weekly = store.snapshot()["claude:second"]
        .weekly
        .clone()
        .unwrap()
        .used_percent;
    assert_eq!(
        weekly, 30.0,
        "the old account's observed 84% must not win the merge"
    );
    assert_eq!(
        store.snapshot()["claude:second"].identity.as_deref(),
        Some("main:o")
    );
}

#[test]
fn the_first_profile_of_an_account_speaks_for_it() {
    let order = [
        "default".to_string(),
        "second".to_string(),
        "third".to_string(),
    ];
    let now = |id: &str| match id {
        "default" | "second" => Some("main:o".to_string()),
        "third" => Some("third:o".to_string()),
        _ => None,
    };
    let same = same_login_as(&order, now);
    assert_eq!(same.get("second").map(String::as_str), Some("default"));
    assert!(!same.contains_key("default"));
    assert!(!same.contains_key("third"));
}

#[test]
fn signed_out_profiles_are_nobodys_duplicate() {
    let order = ["default".to_string(), "second".to_string()];
    assert!(same_login_as(&order, |_| None).is_empty());
}

#[test]
fn a_session_repeats_the_login_it_last_heard_from() {
    let s = SessionLogins::default();
    let (old, new) = (Some("a:o"), Some("b:o"));
    assert!(!s.repeats_another("tab", true, old, || None, 0));
    assert!(!s.repeats_another("tab", false, old, || None, 30));
    assert!(s.repeats_another("tab", false, new, || None, 60));
    assert!(
        s.repeats_another("tab", false, new, || None, 90),
        "however often it repeats"
    );
    assert!(
        !s.repeats_another("tab", false, old, || None, 120),
        "signed back in"
    );
    assert!(
        !s.repeats_another("tab", true, new, || None, 150),
        "a reply on the new login"
    );
    assert!(!s.repeats_another("tab", false, new, || None, 180));
    assert!(
        !s.repeats_another("other", false, new, || None, 180),
        "its own first report"
    );
}

#[test]
fn a_session_with_an_unknown_login_is_taken_as_the_current_one() {
    let s = SessionLogins::default();
    assert!(!s.repeats_another("tab", false, None, || None, 0));
    assert!(!s.repeats_another("tab", false, Some("a:o"), || None, 30));
    assert!(
        !s.repeats_another("tab", false, None, || None, 60),
        "signed out for a moment"
    );
    assert!(s.repeats_another("tab", false, Some("b:o"), || None, 90));
}

#[test]
fn a_tab_quiet_for_most_of_a_week_is_still_remembered() {
    let s = SessionLogins::default();
    let day = 24 * 3600;
    s.repeats_another("tab", true, Some("a:o"), || None, 0);
    assert!(s.repeats_another("tab", false, Some("b:o"), || None, 6 * day));
    s.repeats_another(
        "other",
        false,
        Some("b:o"),
        || None,
        6 * day + SESSION_LOGIN_TTL_SECS,
    );
    assert_eq!(s.0.lock().unwrap().len(), 1, "then dropped");
}
