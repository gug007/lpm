// Deleting the copies an automation's runs made, along with their history or the
// automation itself. A copy holding work found nowhere else stops it, as it stops
// `lpm remove`: whoever asks can't see into the copies from there.
use super::*;

/// What goes with the runs being forgotten.
#[derive(Clone, Copy, PartialEq)]
pub(crate) enum Copies {
    Stay,
    /// They go, unless one has work to lose.
    Go,
    /// They go whatever they hold (`--force`).
    GoAnyway,
}

impl Copies {
    pub(crate) fn asked(delete: bool) -> Self {
        match delete {
            true => Copies::Go,
            false => Copies::Stay,
        }
    }

    pub(super) fn go(self) -> bool {
        self != Copies::Stay
    }
}

/// The way past the check on the app's own screens, which have no `--force`.
pub(crate) const OTHERWISE: &str = "or delete the copy itself.";

/// Copies checked side by side: each is a few Git commands, and sometimes a pull
/// request looked up.
const CHECKS_AT_ONCE: usize = 4;

/// The duplicate project names a set of history entries worked in, each once.
pub(super) fn copies_of(entries: &[HistoryEntry]) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for e in entries {
        if let Some(c) = &e.copy {
            if !out.contains(c) {
                out.push(c.clone());
            }
        }
    }
    out
}

/// Only ever a duplicate (an original can share a name with a stale record, but
/// never gets torn down), only while it still exists, and never the project the
/// job belongs to.
fn deletable(project: &str, copy: &str) -> bool {
    copy != project && config::project_exists(copy) && config::peek_parent(copy).is_some()
}

/// Err naming every copy with work to lose, before anything is removed.
pub(super) fn ensure_nothing_lost(project: &str, copies: &[String]) -> Result<(), String> {
    let copies: Vec<&String> = copies.iter().filter(|c| deletable(project, c)).collect();
    refusal(&copies, crate::copy_unsaved::holds)
}

fn refusal(
    copies: &[&String],
    holds: impl Fn(&str) -> Option<String> + Sync,
) -> Result<(), String> {
    let holds = &holds;
    let held: Vec<String> = copies
        .chunks(CHECKS_AT_ONCE)
        .flat_map(|some| {
            std::thread::scope(|scope| {
                let checks: Vec<_> = some.iter().map(|c| scope.spawn(move || holds(c))).collect();
                checks
                    .into_iter()
                    .filter_map(|check| check.join().ok().flatten())
                    .collect::<Vec<_>>()
            })
        })
        .collect();
    match held.is_empty() {
        true => Ok(()),
        false => Err(format!(
            "Nothing was removed: {}. Save that work first, {OTHERWISE}",
            held.join("; ")
        )),
    }
}

/// [`ensure_nothing_lost`] for every copy a job's runs made, in each project it ran in.
/// A run at work comes first: its copy always has unsaved files.
pub(super) fn ensure_all_safe(source: &str, project: &str, id: &str) -> Result<(), String> {
    removal::copies_free(source, project, id)?;
    let made = of_job(source, project, id);
    let copies: Vec<&String> = made
        .iter()
        .flat_map(|(place, copies)| copies.iter().filter(move |c| deletable(place, c)))
        .collect();
    refusal(&copies, crate::copy_unsaved::holds)
}

/// The copies the runs at `at` worked in. None while the job runs: that refuses the
/// removal by itself, and a run at work always has unsaved files.
pub(super) fn of_run(key: &str, at: u64, thread: bool) -> Vec<String> {
    let _g = state_lock().lock().unwrap();
    match load_state_file().jobs.get_mut(key) {
        Some(st) if !job_is_live(st, key) => {
            copies_of(&remove_history_entries(&mut st.history, at, thread))
        }
        _ => Vec::new(),
    }
}

/// The copies a job's runs worked in, with the project each ran for.
fn of_job(source: &str, project: &str, id: &str) -> Vec<(String, Vec<String>)> {
    let jobs = {
        let _g = state_lock().lock().unwrap();
        load_state_file().jobs
    };
    if source != SOURCE_GLOBAL {
        let key = state_key(project, id);
        let copies = jobs.get(&key).map(|st| copies_of(&st.history));
        return vec![(project.to_string(), copies.unwrap_or_default())];
    }
    jobs.iter()
        .filter_map(|(key, st)| Some((state_key_project(key, id)?, st)))
        .filter(|(place, _)| !removal::keeps_its_own(place, id))
        .map(|(place, st)| (place.to_string(), copies_of(&st.history)))
        .collect()
}

pub(super) fn remove(app: &AppHandle, project: &str, copies: &[String]) -> Result<(), String> {
    let mut first_err = None;
    for copy in copies.iter().filter(|c| deletable(project, c)) {
        if let Err(e) = crate::projects_crud::remove_project(app.clone(), copy.clone(), None) {
            first_err.get_or_insert(format!(
                "The run's copy \"{copy}\" couldn't be removed: {e}"
            ));
        }
    }
    first_err.map_or(Ok(()), Err)
}

#[cfg(test)]
#[path = "copies_tests.rs"]
mod tests;
