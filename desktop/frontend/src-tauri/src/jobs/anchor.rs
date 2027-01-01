// Where a job's schedule counts from: when the job was first seen, its schedule
// last changed, or it last ran. The scheduler looks once a minute and as soon
// as a config changes, so a new job doesn't miss a time or an event that comes
// within its first minute.
use super::*;
use std::sync::Condvar;

fn changed() -> &'static (Mutex<bool>, Condvar) {
    static CHANGED: OnceLock<(Mutex<bool>, Condvar)> = OnceLock::new();
    CHANGED.get_or_init(Default::default)
}

/// The configs changed (configwatch.rs): look at them now, not on the next tick.
pub(crate) fn configs_changed() {
    let (rang, wake) = changed();
    *rang.lock().unwrap() = true;
    wake.notify_all();
}

/// Sleeps until `configs_changed`, or for `most`.
pub(super) fn wait(most: Duration) {
    let (rang, wake) = changed();
    let waiting = rang.lock().unwrap();
    let (mut rang, _) = wake
        .wait_timeout_while(waiting, most, |rang| !*rang)
        .unwrap();
    *rang = false;
}

/// What a schedule is known by in the state file.
pub(super) fn name_of(schedule: &Schedule) -> String {
    schedule_json(schedule).to_string()
}

impl JobState {
    /// Whether the scheduler has yet to note this job, or this schedule of it.
    pub(super) fn needs_anchor(&self, schedule: &str) -> bool {
        self.last_run_at.is_none() || self.schedule.as_deref() != Some(schedule)
    }

    /// Where `schedule` counts from: `now` for a job nobody has seen or one put
    /// on a new schedule, which owes nothing it names in the past.
    pub(super) fn counts_from(&self, schedule: &str, now: u64) -> u64 {
        let moved = self.schedule.as_deref().is_some_and(|s| s != schedule);
        match self.last_run_at {
            Some(last) if !moved => last.max(self.schedule_from.unwrap_or(0)),
            _ => now,
        }
    }

    pub(super) fn anchor(&mut self, schedule: &str, now: u64) {
        let from = self.counts_from(schedule, now);
        if self.last_run_at.is_none() {
            self.seen_from(now);
            self.last_run_at = Some(now);
        } else if self.last_run_at != Some(from) {
            self.schedule_from = Some(from);
        }
        self.schedule = Some(schedule.to_string());
        self.skip = None;
    }

    /// The job's first sighting, unless one or a run from before is known.
    pub(super) fn seen_from(&mut self, now: u64) {
        if self.last_run_at.is_none() && self.since.is_none() {
            self.since = Some(now);
        }
    }
}

#[cfg(test)]
#[path = "anchor_tests.rs"]
mod tests;
