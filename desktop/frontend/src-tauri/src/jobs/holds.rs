// A copy the last run left behind holds the next one up until it's removed.
use super::*;

/// The copy the last run made, while it's still around.
pub(super) fn leftover_copy(st: &JobState) -> Option<String> {
    last_copy(st)
        .filter(|copy| config::project_exists(copy))
        .map(str::to_string)
}

fn last_copy(st: &JobState) -> Option<&str> {
    st.history.iter().rev().find_map(|h| h.copy.as_deref())
}

/// When the run that made the copy ended. The replies after it work there too.
fn since(st: &JobState, copy: &str) -> Option<u64> {
    let in_copy = || {
        st.history
            .iter()
            .rev()
            .filter(|h| h.copy.as_deref() == Some(copy))
    };
    in_copy()
        .find(|h| h.follows.is_none() && h.resumed.is_none())
        .or_else(|| in_copy().last())
        .map(|h| h.at)
}

/// Whether a copy holds this job up at all: each issue's work is its own.
fn waits_for_copies(schedule: &Schedule) -> bool {
    !matches!(schedule, Schedule::Event(event) if event.kind.is_issue())
}

/// What holds the job's next run up in `project`. A question comes first: its
/// run isn't over, and goes on in that copy.
pub(super) fn of(project: &str, job: &JobResolved, st: &JobState) -> Option<Value> {
    if !waits_for_copies(&job.schedule) || ask::open_in(st).is_some() {
        return None;
    }
    let copy = leftover_copy(st)?;
    Some(json!({
        "project": project,
        "copyName": config::project_display_name(&copy),
        "since": since(st, &copy),
        "copy": copy,
    }))
}

/// Set even when nothing is held: an older lpm sends no `holds` at all, and its
/// last skipped run is all there is to go by.
pub(super) fn set(row: &mut Value, holds: Vec<Value>) {
    row["holds"] = Value::Array(holds);
}

/// The hold is on record already, so another due run has nothing to add: a held
/// job comes due again every tick.
pub(super) fn on_record(st: &JobState) -> bool {
    st.history
        .last()
        .is_some_and(|h| h.result == SKIPPED_PENDING_COPY)
}

/// A copy was removed: the jobs it held up run again, so their rows change.
pub(crate) fn copy_gone(app: &AppHandle, copy: &str) {
    let jobs = {
        let _g = state_lock().lock().unwrap();
        load_state_file().jobs
    };
    for key in held_by(&jobs, copy) {
        refresh_rows(app, key);
    }
}

fn held_by<'a>(jobs: &'a BTreeMap<String, JobState>, copy: &str) -> Vec<&'a str> {
    jobs.iter()
        .filter(|(_, st)| last_copy(st) == Some(copy))
        .map(|(key, _)| key.as_str())
        .collect()
}

#[cfg(test)]
#[path = "holds_tests.rs"]
mod tests;
