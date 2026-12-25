// Which automations on this computer start from a mail account's email: what
// stops when the account does, or when it's removed.
use super::event_mail::names_account;
use super::event_runs::runs_here;
use super::events::EventKind;
use super::{
    config, label_of, load_state_file, resolve_jobs, resolve_standalone_jobs, state_key,
    state_lock, JobResolved, JobState, Schedule, SOURCE_GLOBAL,
};
use serde::Serialize;
use std::collections::BTreeMap;

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct MailUser {
    id: String,
    pub(crate) label: String,
    /// The project it runs in as the sidebar calls it, empty for none or several.
    project: String,
    /// Turned off, or its project is archived.
    pub(crate) paused: bool,
    /// It listens to every account rather than naming this one.
    pub(crate) any_account: bool,
    #[serde(skip)]
    account: String,
}

impl MailUser {
    fn of(
        job: &JobResolved,
        states: &BTreeMap<String, JobState>,
        project: &str,
        archived: bool,
    ) -> Option<MailUser> {
        let Schedule::Event(spec) = &job.schedule else {
            return None;
        };
        if spec.kind != EventKind::MailReceived || !runs_here(job) {
            return None;
        }
        let state = states.get(&state_key(project, &job.id)).cloned();
        let on = state.unwrap_or_default().job_on(job);
        Some(MailUser {
            id: job.id.clone(),
            label: label_of(Some(job), &job.id),
            project: match project {
                "" => String::new(),
                named => config::project_display_name(named),
            },
            paused: !on || archived,
            any_account: spec.account.is_empty(),
            account: spec.account.clone(),
        })
    }
}

#[cfg(test)]
impl MailUser {
    pub(crate) fn named(label: &str, paused: bool, any_account: bool) -> MailUser {
        MailUser {
            id: label.into(),
            label: label.into(),
            project: String::new(),
            paused,
            any_account,
            account: String::new(),
        }
    }
}

#[derive(Default)]
pub(crate) struct MailUsers {
    users: Vec<MailUser>,
    /// Automations whose settings can't be read, so nobody knows what they use.
    pub(crate) unreadable: usize,
}

impl MailUsers {
    pub(crate) fn load() -> MailUsers {
        let archived = crate::project_archive::hidden_names();
        let states = {
            let _g = state_lock().lock().unwrap();
            load_state_file().jobs
        };
        let mut all = MailUsers::default();
        // One automation set up for several projects is one name to the person.
        let mut shared: Vec<MailUser> = Vec::new();
        let mut broken_shared: Vec<String> = Vec::new();
        for project in config::project_names() {
            let hidden = archived.contains(&project);
            for (id, source, job) in resolve_jobs(&project) {
                let global = source == SOURCE_GLOBAL;
                match job {
                    Ok(job) => match MailUser::of(&job, &states, &project, hidden) {
                        Some(user) if global => join(&mut shared, user),
                        Some(user) => all.users.push(user),
                        None => {}
                    },
                    Err(_) if global => {
                        if !broken_shared.contains(&id) {
                            broken_shared.push(id);
                        }
                    }
                    Err(_) => all.unreadable += 1,
                }
            }
        }
        for (id, job) in resolve_standalone_jobs() {
            match job {
                Ok(job) => all.users.extend(MailUser::of(&job, &states, "", false)),
                Err(_) if broken_shared.contains(&id) => {}
                Err(_) => broken_shared.push(id),
            }
        }
        all.unreadable += broken_shared.len();
        all.users.append(&mut shared);
        all
    }

    pub(crate) fn of_account(&self, name: &str, address: &str) -> Vec<MailUser> {
        self.users
            .iter()
            .filter(|u| names_account(&u.account, name, address))
            .cloned()
            .collect()
    }
}

fn join(shared: &mut Vec<MailUser>, user: MailUser) {
    match shared.iter_mut().find(|u| u.id == user.id) {
        Some(one) => {
            one.project.clear();
            one.paused &= user.paused;
        }
        None => shared.push(user),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn user(id: &str, account: &str, project: &str, paused: bool) -> MailUser {
        MailUser {
            id: id.into(),
            label: id.into(),
            project: project.into(),
            paused,
            any_account: account.is_empty(),
            account: account.into(),
        }
    }

    #[test]
    fn an_account_is_used_by_automations_that_name_it_or_any() {
        let all = MailUsers {
            users: vec![
                user("triage", "support", "shop", false),
                user("invoices", "books@gmail.com", "shop", true),
                user("digest", "", "", false),
                user("other", "Personal", "", false),
            ],
            unreadable: 0,
        };
        let ids = |name: &str, address: &str| -> Vec<String> {
            all.of_account(name, address)
                .into_iter()
                .map(|u| u.id)
                .collect()
        };
        assert_eq!(
            ids("Support", "books@gmail.com"),
            ["triage", "invoices", "digest"]
        );
        assert_eq!(ids("Work", "work@gmail.com"), ["digest"]);
    }

    #[test]
    fn one_automation_in_several_projects_is_named_once() {
        let mut shared = Vec::new();
        join(&mut shared, user("triage", "Support", "shop", true));
        join(&mut shared, user("triage", "Support", "docs", false));
        assert_eq!(shared, [user("triage", "Support", "", false)]);
    }
}
