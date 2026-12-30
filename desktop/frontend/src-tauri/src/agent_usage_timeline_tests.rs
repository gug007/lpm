use super::*;
use crate::agent_usage::aggregate_for_days;
use chrono::{NaiveDate, TimeZone};

fn at(hour: u32, minute: u32) -> i64 {
    let day = NaiveDate::from_ymd_opt(2026, 10, 1).unwrap();
    Local
        .from_local_datetime(&day.and_hms_opt(hour, minute, 0).unwrap())
        .earliest()
        .unwrap()
        .timestamp_millis()
}

fn event(provider: &'static str, project: &str, model: &str, timestamp: i64) -> UsageEvent {
    UsageEvent {
        provider,
        project: project.into(),
        session_id: "s".into(),
        model: model.into(),
        timestamp,
        tokens: TokenUsage {
            input_tokens: 10,
            total_tokens: 10,
            ..Default::default()
        },
        fast: false,
        long_context: false,
    }
}

fn events() -> Vec<UsageEvent> {
    vec![
        event("claude", "lpm", "claude-opus", at(0, 5)),
        event("claude", "lpm", "claude-opus", at(11, 0)),
        event("claude", "web", "claude-sonnet", at(11, 59)),
        event("codex", "web", "gpt-6-sol", at(11, 30)),
        event("codex", "web", "gpt-6-sol", at(15, 10)),
    ]
}

#[test]
fn today_is_split_by_the_hour_and_adds_up_to_its_total() {
    let stats = aggregate_for_days(events(), 1);
    let hours = stats.hours.unwrap();
    let rows: Vec<(&str, u64, u64)> = hours
        .iter()
        .map(|h| (h.date.as_str(), h.claude_tokens, h.codex_tokens))
        .collect();
    assert_eq!(
        rows,
        vec![
            ("2026-10-01T00", 10, 0),
            ("2026-10-01T11", 20, 10),
            ("2026-10-01T15", 0, 10),
        ]
    );
    let sum: u64 = hours.iter().map(|h| h.total_tokens).sum();
    assert_eq!(sum, stats.totals.total_tokens);
    assert_eq!(sum, stats.daily[0].total_tokens);
}

#[test]
fn an_hour_keeps_its_models_and_projects() {
    let hours = aggregate_for_days(events(), 1).hours.unwrap();
    let models: Vec<(&str, &str)> = hours[1]
        .models
        .iter()
        .map(|m| (m.provider.as_str(), m.model.as_str()))
        .collect();
    assert_eq!(
        models,
        vec![
            ("claude", "claude-opus"),
            ("claude", "claude-sonnet"),
            ("codex", "gpt-6-sol"),
        ]
    );
    let projects: Vec<(&str, &str)> = hours[1]
        .projects
        .iter()
        .map(|p| (p.project.as_str(), p.provider.as_str()))
        .collect();
    assert_eq!(
        projects,
        vec![("lpm", "claude"), ("web", "claude"), ("web", "codex")]
    );
}

#[test]
fn longer_periods_carry_no_hours() {
    assert!(aggregate_for_days(events(), 7).hours.is_none());
    assert!(aggregate_for_days(events(), 0).hours.is_none());
}

#[test]
fn a_recent_session_lists_what_each_of_its_models_used() {
    let mut fast = event("claude", "lpm", "claude-opus", at(12, 0));
    fast.fast = true;
    let stats = aggregate_for_days(
        vec![
            event("claude", "lpm", "claude-opus", at(11, 0)),
            fast,
            event("claude", "lpm", "claude-sonnet", at(13, 0)),
        ],
        7,
    );
    let session = &stats.recent_sessions[0];
    assert_eq!(session.model, "Multiple models");
    let models: Vec<(&str, bool, u64)> = session
        .models
        .iter()
        .map(|m| (m.model.as_str(), m.fast, m.tokens.total_tokens))
        .collect();
    assert_eq!(
        models,
        vec![
            ("claude-opus", false, 10),
            ("claude-opus", true, 10),
            ("claude-sonnet", false, 10),
        ]
    );
}
