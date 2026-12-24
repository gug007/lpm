use super::*;

fn schedule(yaml: &str) -> Schedule {
    let def: ScheduleDef = serde_norway::from_str(yaml).unwrap();
    resolve_schedule(&def).unwrap()
}

fn nine(days_ago: i64) -> u64 {
    let day = chrono::NaiveDate::from_ymd_opt(2026, 10, 14).unwrap();
    local_epoch(day - chrono::Duration::days(days_ago), 9 * 60).unwrap() as u64
}

const HELD: u64 = 200;

#[test]
fn a_run_held_back_a_few_minutes_is_still_the_next_one() {
    let daily = schedule("at: '09:00'");
    let (yesterday, today) = (nine(1), nine(0));
    let next = |last, now| next_run_at(&daily, last, now, HELD, true);
    assert_eq!(next(yesterday, today - 60), Some(today as i64));
    assert_eq!(next(yesterday, today + 60), Some((today + HELD) as i64));
    assert_eq!(next(today + HELD, today + 300), Some(nine(-1) as i64));
}

#[test]
fn a_cron_run_waiting_for_the_next_look_is_still_the_next_one() {
    let daily = schedule("cron: '0 9 * * *'");
    let (yesterday, today) = (nine(1), nine(0));
    assert_eq!(
        next_run_at(&daily, yesterday, today + 30, HELD, true),
        Some(today as i64)
    );
}

#[test]
fn a_job_that_is_off_owes_no_run() {
    let daily = schedule("at: '09:00'");
    assert_eq!(
        next_run_at(&daily, nine(3), nine(0) + 60, HELD, false),
        Some(nine(-1) as i64)
    );
}
