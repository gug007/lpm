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

#[test]
fn a_gap_that_ran_out_is_not_the_next_run_of_a_job_that_starts_nothing() {
    let now = nine(0);
    let hourly = |yaml, last, on| next_run_at(&schedule(yaml), last, now, HELD, on);
    let every = "every: 1h";
    assert_eq!(
        hourly(every, now - 1800, false),
        Some((now + 1800) as i64),
        "one still ahead is next whatever holds the job up"
    );
    let days_ago = now - 3 * 86400 - 600;
    assert_eq!(
        hourly(every, days_ago, true),
        Some((days_ago + 3600) as i64)
    );
    assert_eq!(hourly(every, days_ago, false), Some((now + 3000) as i64));
    assert_eq!(hourly(every, now - 3600, false), Some((now + 3600) as i64));

    let random = hourly("every: 1h-3h", days_ago, false).unwrap();
    let ahead = random - now as i64;
    assert!((1..=3 * 3600).contains(&ahead), "{ahead}");
    let mornings = "every: 1h\nat: '08:00'\nuntil: '10:00'";
    let limited = hourly(mornings, days_ago, false).unwrap();
    assert_eq!(limited, (now + 3000) as i64);
}

#[test]
#[ignore = "sets LPM_DIR for the whole process: run it alone"]
fn a_job_its_last_copy_holds_up_is_next_at_its_next_time() {
    let dir = tempfile::tempdir().unwrap();
    std::env::set_var(config::DIR_ENV, dir.path());
    let def: JobDef =
        serde_norway::from_str("schedule: {at: '09:00'}\nrun: {prompt: Tidy up}").unwrap();
    let job = resolve_job("web", "tidy", &def).unwrap();
    let (yesterday, now) = (nine(1), nine(0) + 6 * 3600);
    let st: JobState = serde_json::from_value(json!({
        "lastRunAt": yesterday,
        "history": [{ "at": yesterday, "result": FOUND_WORK, "copy": "web-tidy" }],
    }))
    .unwrap();
    let next = || next_run(&job, "web", &st, now, true, None).unwrap();

    let projects = dir.path().join("projects");
    std::fs::create_dir_all(&projects).unwrap();
    let copy = projects.join("web-tidy.yml");
    std::fs::write(&copy, "name: web-tidy\nroot: /tmp\n").unwrap();
    assert_eq!(next(), nine(-1) as i64);

    std::fs::remove_file(copy).unwrap();
    assert!(next() <= now as i64, "it runs as soon as the copy is gone");
}
