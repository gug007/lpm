// A prompt that starts with one of the user's skills. Each run fills the skill in
// as it is then, so an edit reaches the next one, and every agent gets the same
// text.
use super::*;
use crate::lpm_commands_expand as expand;
use std::borrow::Cow;

/// Runs here fill skills in, for a computer or a phone writing a prompt for one.
pub(crate) const FEATURE: &str = "jobSkills";

/// What a job's `/name` was when lpm last looked. It tells a skill deleted since
/// from a command of the agent's own, as lpm doesn't know all of those.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub(super) struct Named {
    name: String,
    mine: bool,
}

fn prompt_of(run: &RunTarget) -> Option<&str> {
    match run {
        RunTarget::Prompt { prompt, .. } | RunTarget::Action { prompt, .. } => Some(prompt),
        RunTarget::Cmd(_) => None,
    }
}

fn with_prompt(job: &JobResolved, text: String) -> JobResolved {
    let mut job = job.clone();
    if let RunTarget::Prompt { prompt, .. } | RunTarget::Action { prompt, .. } = &mut job.run {
        *prompt = text;
    }
    job
}

fn named_in(job: &JobResolved) -> Option<String> {
    prompt_of(&job.run).and_then(expand::called_name)
}

fn remember(key: &str, st: &mut JobState, skill: Option<Named>) {
    if st.skill == skill {
        return;
    }
    st.skill = skill.clone();
    let _ = with_state(|f| f.jobs.entry(key.to_string()).or_default().skill = skill);
}

/// Looks up the skill a job names once, when it's new or names another one.
pub(super) fn notice(key: &str, st: &mut JobState, job: &JobResolved) {
    let name = named_in(job);
    if st.skill.as_ref().map(|s| &s.name) == name.as_ref() {
        return;
    }
    let Some(name) = name else {
        return remember(key, st, None);
    };
    let project = split_key(key).0;
    if dispatch_root(project).is_none() {
        return;
    }
    if let Ok(mine) = expand::is_skill(project, &name) {
        remember(key, st, Some(Named { name, mine }));
    }
}

fn agent_has(job: &JobResolved, root: &str, name: &str) -> bool {
    let RunTarget::Prompt { agent, .. } = &job.run else {
        return false;
    };
    let agent = match agent.as_str() {
        "" => default_ai_cli(),
        agent => agent.to_string(),
    };
    crate::aigen::list_agent_commands(agent, root.to_string())
        .is_ok_and(|own| own.iter().any(|c| c.name.eq_ignore_ascii_case(name)))
}

fn look(
    key: &str,
    target: &str,
    root: &str,
    job: &JobResolved,
    st: &JobState,
) -> Result<Option<expand::Filled>, String> {
    let (Some(prompt), Some(name)) = (prompt_of(&job.run), named_in(job)) else {
        return Ok(None);
    };
    let filled = expand::fill_prompt(split_key(key).0, target, prompt)?;
    let was_mine = st.skill.as_ref().is_some_and(|s| s.mine && s.name == name);
    if filled.is_none() && was_mine && !agent_has(job, root, &name) {
        return Err(format!(
            "/{name} isn't one of your skills anymore, so the run didn't start."
        ));
    }
    Ok(filled)
}

/// Why a run can't have its skill, found before anything is made for it.
pub(super) fn problem(key: &str, root: &str, job: &JobResolved, st: &JobState) -> Option<String> {
    look(key, split_key(key).0, root, job, st).err()
}

/// The job with its skill filled in for a run in `target`, counted as one of the
/// skill's runs.
pub(super) fn filled<'a>(
    app: &AppHandle,
    key: &str,
    target: &str,
    root: &str,
    job: &'a JobResolved,
) -> Result<Cow<'a, JobResolved>, String> {
    let mut st = load_job_state(key);
    let Some(skill) = look(key, target, root, job, &st)? else {
        return Ok(Cow::Borrowed(job));
    };
    let project = split_key(key).0;
    crate::lpm_commands_usage::record(project, skill.scope, &skill.name);
    crate::lpm_commands_cmds::announce(app, project, &[skill.scope]);
    let name = skill.name.to_ascii_lowercase();
    remember(key, &mut st, Some(Named { name, mine: true }));
    Ok(Cow::Owned(with_prompt(job, skill.text)))
}

#[cfg(test)]
#[path = "skill_tests.rs"]
mod tests;
