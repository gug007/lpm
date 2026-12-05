use super::*;
use serde_json::json;

fn map() -> HashMap<String, LiveReading> {
    HashMap::new()
}

#[test]
fn reads_session_model_and_level_from_a_status_line_input() {
    let payload = json!({
        "session_id": "8eacf745-c550-4509-945f-356489790177",
        "model": {"id": "claude-fable-5-2", "display_name": "Fable 5.2"},
        "effort": {"level": "xhigh"},
    });
    assert_eq!(
        statusline_fields(&payload),
        Some((
            "8eacf745-c550-4509-945f-356489790177",
            Some("claude-fable-5-2"),
            Some("xhigh")
        ))
    );
}

#[test]
fn a_status_line_input_from_an_older_claude_names_no_level() {
    let payload = json!({"session_id": "s1", "model": {"id": "claude-opus-5"}});
    assert_eq!(
        statusline_fields(&payload),
        Some(("s1", Some("claude-opus-5"), None))
    );
}

#[test]
fn an_input_without_a_plain_session_id_is_dropped() {
    assert_eq!(
        statusline_fields(&json!({"model": {"id": "claude-opus-5"}})),
        None
    );
    assert_eq!(
        statusline_fields(&json!({"session_id": "../x", "model": {"id": "claude-opus-5"}})),
        None
    );
}

#[test]
fn records_each_half_with_its_own_stamp() {
    let mut m = map();
    assert!(record_in(
        &mut m,
        "s1",
        Some("claude-opus-5"),
        None,
        None,
        10
    ));
    assert!(record_in(&mut m, "s1", None, Some("high"), None, 20));
    assert_eq!(
        m["s1"],
        LiveReading {
            model: "claude-opus-5".into(),
            model_at: 10,
            effort: "high".into(),
            effort_at: 20,
            usage: LiveUsage::default(),
        }
    );
}

#[test]
fn a_repeated_reading_moves_the_stamps_but_is_no_news() {
    let mut m = map();
    assert!(record_in(
        &mut m,
        "s1",
        Some("claude-opus-5"),
        Some("high"),
        None,
        10
    ));
    assert!(!record_in(
        &mut m,
        "s1",
        Some("claude-opus-5"),
        Some("high"),
        None,
        30
    ));
    assert_eq!(m["s1"].model_at, 30);
    assert_eq!(m["s1"].effort_at, 30);
    assert!(record_in(
        &mut m,
        "s1",
        Some("claude-opus-5"),
        Some("max"),
        None,
        40
    ));
}

#[test]
fn keeps_model_ids_with_a_variant_or_a_provider_prefix() {
    for id in [
        "claude-opus-5[1m]",
        "us.anthropic.claude-opus-4-1-20250805-v1:0",
        "claude-opus-4@20250514",
    ] {
        assert!(valid_model(id), "{id}");
    }
}

#[test]
fn drops_values_that_are_not_plain_tokens() {
    let mut m = map();
    assert!(!record_in(
        &mut m,
        "s1",
        Some("opus; rm -rf ~"),
        None,
        None,
        10
    ));
    assert!(!record_in(
        &mut m,
        "s1",
        None,
        Some("High Effort"),
        None,
        10
    ));
    assert!(!record_in(&mut m, "s1", Some(""), Some(""), None, 10));
    assert!(m.is_empty());
}

#[test]
fn forgets_the_oldest_session_past_the_cap() {
    let mut m = map();
    for i in 0..=KEEP {
        record_in(
            &mut m,
            &format!("s{i}"),
            Some("claude-opus-5"),
            None,
            None,
            i as i64 + 1,
        );
    }
    assert_eq!(m.len(), KEEP);
    assert!(!m.contains_key("s0"));
    assert!(m.contains_key(&format!("s{KEEP}")));
}

#[test]
fn keeps_context_and_cost_of_a_session() {
    let payload = json!({
        "session_id": "abc-1",
        "context_window": {"remaining_percentage": 70.4, "context_window_size": 200000, "total_input_tokens": 59200},
        "cost": {"total_cost_usd": 0.1}
    });
    let mut m = map();
    assert!(!record_in(
        &mut m,
        "abc-1",
        None,
        None,
        usage_of(&payload),
        5
    ));
    assert_eq!(
        m["abc-1"].usage,
        LiveUsage {
            left: Some(70.4),
            window: Some(200_000),
            tokens: Some(59_200),
            cost: Some(0.1),
            at: 5
        }
    );
}

#[test]
fn a_status_line_without_usage_says_none() {
    assert_eq!(
        usage_of(&json!({"session_id": "abc-1", "model": {"id": "x"}})),
        None
    );
}
