use super::*;

fn schedule(yaml: &str) -> Schedule {
    let def: ScheduleDef = serde_norway::from_str(yaml).unwrap();
    resolve_schedule(&def).unwrap()
}

fn nine(days_ahead: i64) -> u64 {
    let day = chrono::NaiveDate::from_ymd_opt(2026, 10, 14).unwrap();
    local_epoch(day + chrono::Duration::days(days_ahead), 9 * 60).unwrap() as u64
}

const HELD: u64 = 200;

fn until(at: u64) -> Pause {
    Pause { until: Some(at) }
}

#[test]
fn it_holds_until_its_time_or_until_someone_ends_it() {
    assert!(until(100).holds(99));
    assert!(!until(100).holds(100));
    assert!(Pause { until: None }.holds(u64::MAX));
}

#[test]
fn a_run_due_meanwhile_is_skipped_and_the_one_it_ends_at_isnt() {
    let daily = schedule("cron: '0 9 * * *'");
    let last = nine(-1);
    let pause = until(nine(1));
    let from = pause.counts_from(&daily, last, nine(0) + 60, HELD);
    assert_eq!(from, nine(0) + 60);
    // The app was closed when it ended, and opened an hour later.
    let from = pause.counts_from(&daily, from, nine(1) + 3600, HELD);
    assert_eq!(from, nine(0) + 60);
    assert!(is_due(&daily, from, nine(1) + 3600, HELD));
}

#[test]
fn a_gap_that_ends_after_it_isnt_moved() {
    let every = schedule("every: 4h");
    let now = nine(0);
    let pause = until(now + 3600);
    let from = now - 3600;
    assert_eq!(pause.counts_from(&every, from, now + 3600, 0), from);
    assert_eq!(
        pause.first_after(&every, from, 0),
        Some((now + 3 * 3600) as i64)
    );
}

#[test]
fn the_next_run_is_the_first_one_after_it() {
    let daily = schedule("cron: '0 9 * * *'");
    let next = |pause: Pause| pause.first_after(&daily, nine(-1), HELD);
    assert_eq!(next(until(nine(0))), Some(nine(0) as i64));
    assert_eq!(next(until(nine(0) + 60)), Some(nine(1) as i64));
    assert_eq!(next(Pause { until: None }), None);
    // Over, and not settled yet: it counts from the end, not from the run it skipped.
    let over = until(nine(0) + 60);
    let from = over.counts_from(&daily, nine(-1), nine(0) + 90, HELD);
    assert_eq!(from, nine(0) + 59);
}

#[test]
fn the_state_file_keeps_it_and_older_ones_have_none() {
    let old: JobsStateFile = serde_json::from_str(r#"{"jobs":{}}"#).unwrap();
    assert_eq!(old.paused, None);
    assert_eq!(serde_json::to_string(&old).unwrap(), r#"{"jobs":{}}"#);
    let kept: JobsStateFile = serde_json::from_str(r#"{"paused":{},"jobs":{}}"#).unwrap();
    assert_eq!(kept.paused, Some(Pause { until: None }));
    assert_eq!(json!(until(5)), json!({ "until": 5 }));
}
