use super::*;

fn place(project: &str) -> Place {
    Place {
        project: project.into(),
        label: format!("{project} label"),
        session: format!("{project}-session"),
    }
}

fn first(sessions: &[&str], uses: &[(&str, Use)]) -> Option<String> {
    first_use(
        &[place("web-copy"), place("web-copy-api")],
        &sessions.iter().map(|s| s.to_string()).collect(),
        &uses
            .iter()
            .map(|(project, what)| (project.to_string(), what.clone()))
            .collect::<Vec<_>>(),
    )
    .map(|why| why.said)
}

#[test]
fn a_folder_nothing_uses_is_idle() {
    assert_eq!(first(&[], &[]), None);
}

#[test]
fn what_other_projects_have_going_does_not_count() {
    assert_eq!(
        first(
            &["web-session"],
            &[("web", Use::Agent), ("web", Use::Automation)]
        ),
        None
    );
}

#[test]
fn a_project_inside_the_folder_counts() {
    let why = first(&["web-copy-api-session"], &[]).unwrap();
    assert_eq!(why, "web-copy-api label is running. Stop it first.");
}

#[test]
fn stopping_services_frees_it_only_when_nothing_else_uses_it() {
    let services = |sessions: &[&str], uses: &[(&str, Use)]| {
        first_use(
            &[place("web-copy"), place("web-copy-api")],
            &sessions.iter().map(|s| s.to_string()).collect(),
            &uses
                .iter()
                .map(|(project, what)| (project.to_string(), what.clone()))
                .collect::<Vec<_>>(),
        )
        .unwrap()
        .services
    };
    let both = ["web-copy-session", "web-copy-api-session"];
    assert_eq!(services(&both, &[]), ["web-copy", "web-copy-api"]);
    assert_eq!(services(&both[..1], &[("web", Use::Agent)]), ["web-copy"]);
    assert!(services(&both[..1], &[("web-copy", Use::Agent)]).is_empty());
    assert!(services(&[], &[("web-copy", Use::Terminal)]).is_empty());
}

#[test]
fn each_kind_of_use_says_what_it_is() {
    for (what, says) in [
        (Use::Agent, "An agent is at work in web-copy label."),
        (Use::WakingAgent, "is set to carry on by itself."),
        (
            Use::Action("Build".into()),
            "The action Build is running in web-copy label.",
        ),
        (
            Use::Automation,
            "An automation is running in web-copy label.",
        ),
        (
            Use::Terminal,
            "A terminal in web-copy label is running a program.",
        ),
    ] {
        let why = first(&[], &[("web-copy", what)]).unwrap();
        assert!(why.contains(says), "{why}");
    }
}
