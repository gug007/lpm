// A run that is going when its automation is removed ends with it: nothing
// would be left to show it or stop it. When the copies its runs made are to go
// too, a run may be working in one, so the removal is refused instead, before
// anything is removed.
use super::*;

pub(super) fn still_running(place: &str) -> String {
    let at = if place.is_empty() {
        String::new()
    } else {
        format!(" in {place}")
    };
    format!("This job is running{at} — wait for it to finish.")
}

/// Err while a run of the job is alive.
pub(super) fn copies_free(source: &str, project: &str, id: &str) -> Result<(), String> {
    let jobs = {
        let _g = state_lock().lock().unwrap();
        load_state_file().jobs
    };
    if source == SOURCE_GLOBAL {
        shared_free(&jobs, id, |place| keeps_its_own(place, id))
    } else {
        one_free(&jobs, &state_key(project, id))
    }
}

fn one_free(jobs: &BTreeMap<String, JobState>, key: &str) -> Result<(), String> {
    match jobs.get(key) {
        Some(st) if job_is_live(st, key) => Err(still_running("")),
        _ => Ok(()),
    }
}

/// A shared job goes from every project, so a run in any of them counts,
/// except where the project has a job of its own by that id.
fn shared_free(
    jobs: &BTreeMap<String, JobState>,
    id: &str,
    keeps_its_own: impl Fn(&str) -> bool,
) -> Result<(), String> {
    for (key, st) in jobs {
        let Some(place) = state_key_project(key, id) else {
            continue;
        };
        if job_is_live(st, key) && !keeps_its_own(place) {
            return Err(still_running(place));
        }
    }
    Ok(())
}

pub(super) fn keeps_its_own(project: &str, id: &str) -> bool {
    !project.is_empty()
        && resolve_jobs(project)
            .iter()
            .any(|(job, source, _)| job == id && *source != SOURCE_GLOBAL)
}

/// Stop the run a removed job has going, if it has one.
pub(super) fn end_run(key: &str) -> bool {
    request_cancel(key)
}

#[cfg(test)]
#[path = "removal_tests.rs"]
mod tests;
