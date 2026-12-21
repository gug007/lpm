use super::*;

const NINE: &str = r#"{"atMinutes":540,"mode":"calendar"}"#;
const TEN: &str = r#"{"atMinutes":600,"mode":"calendar"}"#;

#[test]
fn a_new_job_counts_from_its_first_sighting() {
    let mut st = JobState::default();
    assert!(st.needs_anchor(NINE));
    assert_eq!(st.counts_from(NINE, 100), 100);
    st.anchor(NINE, 100);
    assert_eq!((st.since, st.last_run_at), (Some(100), Some(100)));
    assert!(!st.needs_anchor(NINE));
    assert_eq!(st.counts_from(NINE, 160), 100);
}

#[test]
fn a_changed_schedule_counts_from_the_change() {
    let mut st = JobState::default();
    st.anchor(NINE, 100);
    st.last_run_at = Some(500);
    assert_eq!(st.counts_from(TEN, 900), 900);
    assert!(st.needs_anchor(TEN));
    st.anchor(TEN, 900);
    assert_eq!(st.counts_from(TEN, 960), 900);
    assert_eq!((st.since, st.last_run_at), (Some(100), Some(500)));
    st.last_run_at = Some(1_200);
    assert_eq!(st.counts_from(TEN, 1_260), 1_200);
}

#[test]
fn a_job_from_an_older_build_keeps_what_it_is_owed() {
    let mut st = JobState {
        last_run_at: Some(500),
        ..JobState::default()
    };
    st.anchor(NINE, 900);
    assert_eq!(st.counts_from(NINE, 900), 500);
    assert_eq!((st.since, st.schedule.as_deref()), (None, Some(NINE)));
}

#[test]
fn a_job_run_before_the_scheduler_saw_it_still_began_then() {
    let mut st = JobState::default();
    st.seen_from(100);
    st.last_run_at = Some(110);
    st.anchor(NINE, 160);
    assert_eq!((st.since, st.last_run_at), (Some(100), Some(110)));
}

#[test]
fn a_changed_config_ends_the_wait() {
    let slept = std::time::Instant::now();
    configs_changed();
    wait(Duration::from_secs(20));
    assert!(slept.elapsed() < Duration::from_secs(10));
}
