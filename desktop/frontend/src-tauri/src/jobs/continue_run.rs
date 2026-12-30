// Going on with a finished run in a terminal: its conversation, resumed in the
// folder the run worked in. The run stays in the list as it was.
use super::*;
use crate::claude_dirs;

const GONE: &str = "This conversation can't go on in a terminal anymore.";

fn root_of(target: &str) -> Option<String> {
    if target.is_empty() || !config::project_exists(target) {
        return None;
    }
    config::spawn_info(target).ok().map(|info| info.root)
}

/// The project a run's conversation can be picked up in. Only Claude files one
/// where `claude --resume` finds it, and a removed copy takes its folder along.
fn place(
    project: &str,
    entry: &HistoryEntry,
    root_of: &mut impl FnMut(&str) -> Option<String>,
    filed: &impl Fn(&str, &str) -> bool,
) -> Option<String> {
    let session = entry.session.as_deref()?;
    let target = entry.elsewhere().unwrap_or(project);
    let root = root_of(target)?;
    filed(&root, session).then(|| target.to_string())
}

/// Whether a conversation is filed in any account's folder, which are read once.
fn is_filed() -> impl Fn(&str, &str) -> bool {
    let dirs = claude_dirs::account_dirs();
    move |root, session| claude_dirs::filed_in(&dirs, root, session).is_some()
}

/// Says on the last entry of each conversation where it can go on, by its
/// index: only there does its session hold everything said.
pub(super) fn places(project: &str, history: &[HistoryEntry]) -> HashMap<usize, String> {
    let mut roots: HashMap<String, Option<String>> = HashMap::new();
    let mut root = |target: &str| {
        roots
            .entry(target.to_string())
            .or_insert_with(|| root_of(target))
            .clone()
    };
    let filed = is_filed();
    thread_groups(history)
        .iter()
        .filter_map(|group| {
            let last = *group.last()?;
            Some((last, place(project, &history[last], &mut root, &filed)?))
        })
        .collect()
}

/// The project to open a tab in and the task that starts it, for the
/// conversation holding the entry at `at`.
pub(crate) fn task(project: &str, job_id: &str, at: u64) -> Result<Value, String> {
    let key = state_key(project, job_id);
    let st = load_job_state(&key);
    let group = thread_groups(&st.history)
        .into_iter()
        .find(|group| group.iter().any(|&i| st.history[i].at == at))
        .ok_or("That conversation isn't available anymore.")?;
    let replying = running_since(&key).is_some()
        && st
            .active_run
            .as_ref()
            .and_then(|run| run.follows)
            .is_some_and(|follows| group.iter().any(|&i| st.history[i].at == follows));
    if replying {
        return Err("This conversation is running. Wait for it to finish.".into());
    }
    let last = &st.history[*group.last().expect("a thread group is never empty")];
    let target = place(project, last, &mut |target| root_of(target), &is_filed()).ok_or(GONE)?;
    let session = last.session.as_deref().ok_or(GONE)?;
    let job = find_job(project, job_id);
    let (model, effort) = match job.as_ref().map(|j| &j.run) {
        Some(RunTarget::Prompt { model, effort, .. }) => (model.as_str(), effort.as_str()),
        _ => ("", ""),
    };
    let task = takeover::resume_task(
        &target,
        session,
        &takeover::terminal_flags(model, effort, job.as_ref()),
        &label_of(job.as_ref(), job_id),
        job.as_ref().map_or("", |j| j.emoji.as_str()),
        None,
    );
    Ok(json!({ "project": target, "task": task }))
}

/// `task` for a caller with no window of its own to open the tab in.
pub(crate) fn open_in_app(
    app: &AppHandle,
    project: &str,
    job_id: &str,
    at: u64,
) -> Result<(), String> {
    takeover::needs_window(app)?;
    takeover::open_tab(app, task(project, job_id, at)?);
    Ok(())
}

#[cfg(test)]
#[path = "continue_run_tests.rs"]
mod tests;
