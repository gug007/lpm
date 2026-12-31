//! The names a take is likely to hear, hinted to VoiceToText so a model that
//! takes a hint spells them right: projects as the sidebar names them, then
//! the open agent tabs, the projects' actions and their services. A prompt or a
//! note belongs to a project, whose own names and branch go ahead of the
//! others'. A prompt model reads only so much, so the likeliest come first.
use super::{TalkProject, TalkTab};
use std::collections::HashSet;

const MAX_TERMS: usize = 120;

/// The project a take's words are written in, and the branch it's on.
pub(super) struct WrittenIn {
    project: String,
    branch: String,
}

fn shown<'a>(label: &'a str, name: &'a str) -> &'a str {
    if label.trim().is_empty() {
        name
    } else {
        label
    }
}

/// The words to hint for a take over `projects`, with their open agent tabs.
/// `here` is the project the words are written in, where they belong to one.
pub(crate) fn vocabulary_for(
    app: &crate::rt::AppHandle,
    projects: &[TalkProject],
    here: Option<&str>,
) -> Vec<String> {
    let from = here.map(|name| WrittenIn {
        project: name.into(),
        branch: crate::config::local_root(name)
            .and_then(|root| crate::label_git::read_branch(&root))
            .unwrap_or_default(),
    });
    vocabulary(projects, &super::open_tabs(app, projects), from.as_ref())
}

fn names<'a>(projects: &[&'a TalkProject], tabs: &[&'a TalkTab]) -> Vec<&'a str> {
    let labels = projects.iter().map(|p| shown(&p.label, &p.name));
    let tab_labels = tabs.iter().map(|t| t.label.as_str());
    let actions = projects
        .iter()
        .flat_map(|p| p.actions.iter().map(|a| shown(&a.label, &a.name)));
    let services = projects
        .iter()
        .flat_map(|p| p.services.iter().map(String::as_str));
    labels
        .chain(tab_labels)
        .chain(actions)
        .chain(services)
        .collect()
}

pub(super) fn vocabulary(
    projects: &[TalkProject],
    tabs: &[TalkTab],
    from: Option<&WrittenIn>,
) -> Vec<String> {
    let here = from.map(|f| f.project.as_str());
    let (own, others): (Vec<_>, Vec<_>) = projects.iter().partition(|p| here == Some(&*p.name));
    let (own_tabs, other_tabs): (Vec<_>, Vec<_>) =
        tabs.iter().partition(|t| here == Some(&*t.project));
    let mut seen = HashSet::new();
    names(&own, &own_tabs)
        .into_iter()
        .chain(from.map(|f| f.branch.as_str()))
        .chain(names(&others, &other_tabs))
        .map(|term| term.split_whitespace().collect::<Vec<_>>().join(" "))
        .filter(|term| !term.is_empty() && seen.insert(term.to_lowercase()))
        .take(MAX_TERMS)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::talkplan::TalkAction;

    fn project(
        name: &str,
        label: &str,
        services: &[&str],
        actions: &[(&str, &str)],
    ) -> TalkProject {
        TalkProject {
            name: name.into(),
            label: label.into(),
            parent: String::new(),
            services: services.iter().map(|s| s.to_string()).collect(),
            actions: actions
                .iter()
                .map(|(name, label)| TalkAction {
                    name: name.to_string(),
                    label: label.to_string(),
                    ..TalkAction::default()
                })
                .collect(),
        }
    }

    fn tab(label: &str) -> TalkTab {
        TalkTab {
            key: format!("k-{label}"),
            project: "saas-app".into(),
            label: label.into(),
            agent: "claude".into(),
            ..TalkTab::default()
        }
    }

    #[test]
    fn projects_come_first_then_tabs_actions_and_services() {
        let projects = vec![
            project(
                "saas-app",
                "SaaS App",
                &["api", "web"],
                &[("deploy", "Deploy preview")],
            ),
            project("glimpse2", "", &["worker"], &[("seed", "")]),
        ];
        let words = vocabulary(&projects, &[tab("Checkout fix")], None);
        assert_eq!(
            words,
            vec![
                "SaaS App",
                "glimpse2",
                "Checkout fix",
                "Deploy preview",
                "seed",
                "api",
                "web",
                "worker"
            ]
        );
    }

    #[test]
    fn the_project_written_in_goes_first_with_its_branch() {
        let projects = vec![
            project("glimpse2", "", &["worker"], &[]),
            project("saas-app", "SaaS App", &["api"], &[("seed", "")]),
        ];
        let from = WrittenIn {
            project: "saas-app".into(),
            branch: "fix/checkout".into(),
        };
        assert_eq!(
            vocabulary(&projects, &[tab("Checkout fix")], Some(&from)),
            vec![
                "SaaS App",
                "Checkout fix",
                "seed",
                "api",
                "fix/checkout",
                "glimpse2",
                "worker"
            ]
        );
    }

    #[test]
    fn each_name_once_whatever_its_case_and_spacing() {
        let projects = vec![
            project("api", "  API  ", &["api", "Web  app"], &[]),
            project("web-app", "web app", &[], &[]),
        ];
        assert_eq!(
            vocabulary(&projects, &[tab(""), tab("api")], None),
            vec!["API", "web app"]
        );
    }

    #[test]
    fn the_list_stops_at_its_cap() {
        let projects: Vec<TalkProject> = (0..MAX_TERMS + 10)
            .map(|i| project(&format!("p{i}"), "", &[], &[]))
            .collect();
        let words = vocabulary(&projects, &[], None);
        assert_eq!(words.len(), MAX_TERMS);
        assert_eq!(words[0], "p0");
    }
}
