//! The names a Talk take is likely to hear, hinted to VoiceToText so a model
//! that takes a hint spells them right: projects as the sidebar names them,
//! then the open agent tabs, the projects' actions and their services. A
//! prompt model reads only so much, so the likeliest come first.
use super::{TalkProject, TalkTab};
use std::collections::HashSet;

const MAX_TERMS: usize = 120;

fn shown<'a>(label: &'a str, name: &'a str) -> &'a str {
    if label.trim().is_empty() {
        name
    } else {
        label
    }
}

/// The words to hint for a Talk take over `projects`, with their open agent tabs.
pub(crate) fn vocabulary_for(app: &crate::rt::AppHandle, projects: &[TalkProject]) -> Vec<String> {
    vocabulary(projects, &super::open_tabs(app, projects))
}

pub(super) fn vocabulary(projects: &[TalkProject], tabs: &[TalkTab]) -> Vec<String> {
    let names = projects.iter().map(|p| shown(&p.label, &p.name));
    let tab_labels = tabs.iter().map(|t| t.label.as_str());
    let actions = projects
        .iter()
        .flat_map(|p| p.actions.iter().map(|a| shown(&a.label, &a.name)));
    let services = projects
        .iter()
        .flat_map(|p| p.services.iter().map(String::as_str));
    let mut seen = HashSet::new();
    names
        .chain(tab_labels)
        .chain(actions)
        .chain(services)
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
        let words = vocabulary(&projects, &[tab("Checkout fix")]);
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
    fn each_name_once_whatever_its_case_and_spacing() {
        let projects = vec![
            project("api", "  API  ", &["api", "Web  app"], &[]),
            project("web-app", "web app", &[], &[]),
        ];
        assert_eq!(
            vocabulary(&projects, &[tab(""), tab("api")]),
            vec!["API", "web app"]
        );
    }

    #[test]
    fn the_list_stops_at_its_cap() {
        let projects: Vec<TalkProject> = (0..MAX_TERMS + 10)
            .map(|i| project(&format!("p{i}"), "", &[], &[]))
            .collect();
        let words = vocabulary(&projects, &[]);
        assert_eq!(words.len(), MAX_TERMS);
        assert_eq!(words[0], "p0");
    }
}
