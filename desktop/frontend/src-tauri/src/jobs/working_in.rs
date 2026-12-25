// Whether an automation is at work in a project's folder: one of its own, or one
// whose run was given that project or copy to work in.
use super::*;

pub(crate) fn working_in(project: &str) -> bool {
    let file = {
        let _g = state_lock().lock().unwrap();
        load_state_file()
    };
    let unsaved = running_keys()
        .into_iter()
        .filter(|key| !file.jobs.contains_key(key))
        .any(|key| works_in(&key, None, project));
    unsaved
        || file
            .jobs
            .iter()
            .any(|(key, st)| job_is_live(st, key) && works_in(key, st.active_run.as_ref(), project))
}

/// A run that hasn't said where it works counts for its own project.
fn works_in(key: &str, run: Option<&ActiveRun>, project: &str) -> bool {
    match run.and_then(|r| r.copy.as_deref().or(r.ran_in.as_deref())) {
        Some(place) => place == project,
        None => key.split_once('/').is_some_and(|(own, _)| own == project),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_run_counts_where_it_works() {
        let run = |copy: Option<&str>, ran_in: Option<&str>| ActiveRun {
            copy: copy.map(str::to_string),
            ran_in: ran_in.map(str::to_string),
            ..Default::default()
        };
        assert!(works_in("web/nightly", None, "web"));
        assert!(works_in("web/nightly", Some(&run(None, None)), "web"));
        assert!(!works_in("web/nightly", None, "web-copy"));
        assert!(works_in(
            "web/nightly",
            Some(&run(Some("web-copy"), None)),
            "web-copy"
        ));
        assert!(!works_in(
            "web/nightly",
            Some(&run(Some("web-copy"), None)),
            "web"
        ));
        assert!(works_in(
            "web/nightly",
            Some(&run(None, Some("api"))),
            "api"
        ));
    }
}
