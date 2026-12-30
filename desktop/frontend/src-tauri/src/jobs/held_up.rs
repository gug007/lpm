// What keeps a due run from doing anything: the question the last one asked, or
// the copy it made while that's still around.
use super::*;

/// The copy the last run made, while it's still around.
pub(super) fn leftover_copy(st: &JobState) -> Option<String> {
    holds::last_copy(st)
        .filter(|copy| config::project_exists(copy))
        .map(str::to_string)
}

/// How a run that can't do anything ends. `leftover` is the copy in its way.
pub(super) fn outcome(st: &JobState, leftover: Option<String>) -> Option<Outcome> {
    if let Some(waiting) = ask::open_in(st) {
        return Some(Outcome {
            result: SKIPPED_OVERLAP,
            copy: None,
            advance: true,
            note: Some(format!(
                "The run before this one is still waiting for your answer to \"{}\", so this one was skipped.",
                waiting.summary()
            )),
            record: true,
        });
    }
    leftover.map(|prev| Outcome {
        result: SKIPPED_PENDING_COPY,
        copy: None,
        advance: false,
        note: Some(format!(
            "The copy the last run made, {prev}, is still around. Look it over and remove it and this job picks up again."
        )),
        record: true,
    })
}

/// Skips a due job its last copy holds up, and says whether one does. No run is
/// started for it: at every tick that would take a seat from the job that comes
/// next, and do the work after all when the copy goes at that very moment.
pub(super) fn skip(app: &AppHandle, project: &str, job: &JobResolved) -> bool {
    let key = state_key(project, &job.id);
    if active_runs().lock().unwrap().contains_key(&key) || !mark_inflight(&key) {
        return false;
    }
    let st = load_job_state(&key);
    let held = leftover_copy(&st)
        .filter(|_| st.running.is_none())
        .and_then(|copy| outcome(&st, Some(copy)));
    let skipped = held.is_some();
    let news = held.filter(|h| h.result != SKIPPED_PENDING_COPY || !holds::on_record(&st));
    match news {
        Some(held) => settle_run(app, project, job, &key, Trigger::Schedule, held, None),
        None => clear_inflight(&key),
    }
    skipped
}

#[cfg(test)]
#[path = "held_up_tests.rs"]
mod tests;
