// When a job's next run comes, as its row says. A run its schedule already named
// may not have started yet: it's held back a few minutes, waits for the next
// tick, or waits for a seat. That one is next, not the one after it.
use super::*;

/// `last_run` is where the schedule counts from. A job that is off is owed nothing.
pub(super) fn next_run_at(
    schedule: &Schedule,
    last_run: u64,
    now: u64,
    seed: u64,
    on: bool,
) -> Option<i64> {
    let owed = match schedule {
        Schedule::Calendar(spec) => most_recent_fire_point(spec, now as i64, seed),
        Schedule::Cron(spec) => spec.last_at_or_before(now as i64),
        Schedule::Interval { .. } | Schedule::Manual | Schedule::Event(_) => None,
    };
    if on && owed.is_some_and(|fire| fire as u64 > last_run) {
        return due_fire_at(schedule, last_run, now, seed).map(|at| at as i64);
    }
    next_fire_at(schedule, last_run, now, seed)
}

#[cfg(test)]
#[path = "upcoming_tests.rs"]
mod tests;
