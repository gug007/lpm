// When a job's next run comes, as its row says. A run its schedule already named
// may not have started yet: it's held back a few minutes, waits for the next
// tick, or waits for a seat. That one is next, not the one after it.
use super::*;

/// When `job` runs next in `project`, where `st` is its state.
pub(super) fn next_run(
    job: &JobResolved,
    project: &str,
    st: &JobState,
    now: u64,
    on: bool,
    pause: Option<pause::Pause>,
) -> Option<i64> {
    let seed = job_seed(project, &job.id);
    let mut from = st.runs_from(&job.schedule, now);
    if let Some(pause) = pause {
        from = pause.counts_from(&job.schedule, from, now, seed);
        if pause.holds(now) {
            return pause.first_after(&job.schedule, from, seed);
        }
    }
    // It stays due until its last copy goes, which can be days.
    let on = on && held_up::leftover_copy(st).is_none();
    next_run_at(&job.schedule, from, now, seed, on)
}

/// `last_run` is where the schedule counts from. A job that isn't `on` is owed
/// nothing, so what comes next is the first run its schedule has ahead.
pub(super) fn next_run_at(
    schedule: &Schedule,
    last_run: u64,
    now: u64,
    seed: u64,
    on: bool,
) -> Option<i64> {
    // A run left out can be one still to come.
    let now = now.max(last_run);
    let owed = match schedule {
        Schedule::Calendar(spec) => most_recent_fire_point(spec, now as i64, seed),
        Schedule::Cron(spec) => spec.last_at_or_before(now as i64),
        Schedule::Interval { .. } | Schedule::Manual | Schedule::Event(_) => None,
    };
    if on && owed.is_some_and(|fire| fire as u64 > last_run) {
        return due_fire_at(schedule, last_run, now, seed).map(|at| at as i64);
    }
    let last_run = match schedule {
        Schedule::Interval {
            min_secs, max_secs, ..
        } if !on => last_gap_start(last_run, now, |from| {
            interval_gap(*min_secs, *max_secs, from, seed)
        }),
        _ => last_run,
    };
    next_fire_at(schedule, last_run, now, seed)
}

/// Where the gap that is still running at `now` began, had a run come at the end
/// of each one since `from`.
fn last_gap_start(mut from: u64, now: u64, gap_after: impl Fn(u64) -> u64) -> u64 {
    loop {
        let gap = gap_after(from).max(1);
        let gone = now.saturating_sub(from) / gap;
        if gone == 0 {
            return from;
        }
        from += gone * gap;
    }
}

#[cfg(test)]
#[path = "upcoming_tests.rs"]
mod tests;
