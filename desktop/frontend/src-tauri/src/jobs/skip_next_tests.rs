use super::*;

fn nine(days_ahead: i64) -> u64 {
    let day = chrono::NaiveDate::from_ymd_opt(2026, 10, 14).unwrap();
    local_epoch(day + chrono::Duration::days(days_ahead), 9 * 60).unwrap() as u64
}

fn job(schedule: &str) -> JobResolved {
    let text = format!("schedule: {{ {schedule} }}\nrun: {{ cmd: x }}");
    let def: JobDef = serde_norway::from_str(&text).unwrap();
    resolve_job("", "t", &def).unwrap()
}

/// A job on `schedule` that last ran at `last`.
fn ran(job: &JobResolved, last: u64) -> JobState {
    JobState {
        last_run_at: Some(last),
        schedule: Some(anchor::name_of(&job.schedule)),
        ..JobState::default()
    }
}

fn due(job: &JobResolved, st: &JobState, now: u64) -> bool {
    is_due(
        &job.schedule,
        st.runs_from(&job.schedule, now),
        now,
        job_seed("", "t"),
    )
}

fn next(job: &JobResolved, st: &JobState, now: u64) -> Option<u64> {
    upcoming::next_run(job, "", st, now, true, None).map(|at| at as u64)
}

const LATER: u64 = MAX_JITTER_SECS + 60;

#[test]
fn a_daily_run_is_left_out_and_the_one_after_it_comes() {
    for schedule in ["at: '09:00'", "cron: '0 9 * * *'"] {
        let job = job(schedule);
        let now = nine(0) - 3600;
        let mut st = ran(&job, nine(-1) + LATER);
        assert_eq!(
            st.skip_next("", &job, Some(nine(0)), now, None),
            Ok(nine(0))
        );
        assert_eq!(st.skips(&job.schedule, now), Some(nine(0)));
        assert_eq!(next(&job, &st, now), Some(nine(1)));
        assert!(!due(&job, &st, nine(0) + LATER));
        assert!(due(&job, &st, nine(1) + LATER));

        assert!(!st.pass_skipped(&job.schedule, now));
        assert!(st.pass_skipped(&job.schedule, nine(0) + 1));
        assert_eq!(st.skips(&job.schedule, nine(0) + LATER), Some(nine(0)));
        assert!(!due(&job, &st, nine(0) + LATER));
        assert_eq!(next(&job, &st, nine(0) + LATER), Some(nine(1)));
        assert!(due(&job, &st, nine(1) + LATER));
    }
}

#[test]
fn it_can_be_put_back_until_its_time() {
    let job = job("at: '09:00'");
    let now = nine(0) - 3600;
    let mut st = ran(&job, nine(-1) + LATER);
    st.skip_next("", &job, None, now, None).unwrap();
    st.unskip(now);
    assert_eq!(st.skips(&job.schedule, now), None);
    assert_eq!(next(&job, &st, now), Some(nine(0)));

    st.skip_next("", &job, None, now, None).unwrap();
    st.unskip(nine(0) + LATER);
    assert!(!due(&job, &st, nine(0) + LATER));
}

#[test]
fn asked_twice_it_leaves_out_one_run() {
    let job = job("every: 4h");
    let last = nine(0);
    let mut st = ran(&job, last);
    for _ in 0..2 {
        let at = st.skip_next("", &job, None, last + 60, None);
        assert_eq!(at, Ok(last + 4 * 3600));
    }
    assert_eq!(next(&job, &st, last + 60), Some(last + 8 * 3600));
    assert!(!due(&job, &st, last + 5 * 3600));
    assert!(due(&job, &st, last + 8 * 3600));
}

#[test]
fn a_run_by_hand_moves_the_gap_so_nothing_is_left_out() {
    let job = job("every: 4h");
    let mut st = ran(&job, nine(0));
    st.skip_next("", &job, None, nine(0) + 60, None).unwrap();
    st.last_run_at = Some(nine(0) + 3600);
    assert_eq!(st.skips(&job.schedule, nine(0) + 3700), None);
    assert_eq!(next(&job, &st, nine(0) + 3700), Some(nine(0) + 5 * 3600));
}

#[test]
fn a_run_by_hand_leaves_the_daily_one_left_out() {
    let job = job("at: '09:00'");
    let mut st = ran(&job, nine(-1) + LATER);
    st.skip_next("", &job, None, nine(0) - 3600, None).unwrap();
    st.last_run_at = Some(nine(0) - 1800);
    assert_eq!(st.skips(&job.schedule, nine(0) - 1700), Some(nine(0)));
}

#[test]
fn a_new_schedule_forgets_it() {
    let nine_job = job("at: '09:00'");
    let ten = job("at: '10:00'");
    let now = nine(0) - 3600;
    let mut st = ran(&nine_job, nine(-1) + LATER);
    st.skip_next("", &nine_job, None, now, None).unwrap();
    assert_eq!(st.skips(&ten.schedule, now), None);
    st.anchor(&anchor::name_of(&ten.schedule), now);
    assert_eq!(st.skip, None);
}

#[test]
fn there_is_nothing_to_leave_out_of_one_that_starts_by_itself_never() {
    let now = nine(0) - 3600;
    let manual = job("manual: true");
    assert!(ran(&manual, now)
        .skip_next("", &manual, None, now, None)
        .is_err());
    let daily = job("at: '09:00'");
    let mut off = ran(&daily, nine(-1) + LATER);
    off.enabled_override = Some(false);
    assert!(off.skip_next("", &daily, None, now, None).is_err());
    let mut started = ran(&daily, nine(0) + LATER);
    assert_eq!(
        started.skip_next("", &daily, Some(nine(0)), nine(0) + LATER + 5, None),
        Err("That run has already started.".to_string())
    );
    assert_eq!(started.skip, None);
}

#[test]
fn a_pause_or_a_run_already_due_is_not_skipped() {
    let daily = job("at: '09:00'");
    let now = nine(0) - 3600;
    for paused in [json!({}), json!({ "until": nine(3) })] {
        let pause: pause::Pause = serde_json::from_value(paused).unwrap();
        let mut st = ran(&daily, nine(-1) + LATER);
        assert!(st.skip_next("", &daily, None, now, Some(pause)).is_err());
        assert_eq!(st.skip, None);
    }
    let over: pause::Pause = serde_json::from_value(json!({ "until": now - 60 })).unwrap();
    let mut st = ran(&daily, nine(-1) + LATER);
    assert_eq!(st.skip_next("", &daily, None, now, Some(over)), Ok(nine(0)));

    let mut going = ran(&daily, nine(-1) + LATER);
    assert!(going
        .skip_next("", &daily, Some(nine(0)), nine(0) + LATER, None)
        .is_err());
    assert_eq!(going.skip, None);
}

#[test]
fn a_shared_jobs_row_tells_the_first_one_still_to_come() {
    assert_eq!(first(None, Some(5), 10), Some(5));
    assert_eq!(first(Some(20), Some(15), 10), Some(15));
    assert_eq!(first(Some(5), Some(15), 10), Some(15));
    assert_eq!(first(Some(5), Some(8), 10), Some(8));
}
