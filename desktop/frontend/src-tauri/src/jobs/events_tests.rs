use super::*;

fn sched(yaml: &str) -> ScheduleDef {
    serde_norway::from_str(yaml).unwrap()
}

#[test]
fn an_event_resolves_with_its_filters_and_a_commit_by_default() {
    let spec = resolve(&sched("on: ciFailed\nbranches: [main, main, ' release ']")).unwrap();
    assert_eq!(spec.kind, EventKind::CiFailed);
    assert_eq!(spec.branches, vec!["main", "release"]);
    assert_eq!(spec.at_most, AtMost::Commit);
    let spec = resolve(&sched("on: serviceCrashed\nservices: api\natMost: day")).unwrap();
    assert_eq!(spec.services, vec!["api"]);
    assert_eq!(spec.at_most, AtMost::Day);
}

#[test]
fn an_unknown_event_or_limit_is_named_back() {
    assert!(resolve(&sched("on: prMerged"))
        .unwrap_err()
        .contains("\"prMerged\""));
    assert!(resolve(&sched("on: ciFailed\natMost: hour"))
        .unwrap_err()
        .contains("\"hour\""));
}

#[test]
fn an_event_takes_no_clock() {
    for extra in [
        "at: '09:00'",
        "every: 6h",
        "cron: '0 9 * * *'",
        "manual: true",
        "days: [mon]",
    ] {
        let err = resolve(&sched(&format!("on: ciFailed\n{extra}"))).unwrap_err();
        assert!(err.contains("drop at, every"), "{extra}: {err}");
    }
}

#[test]
fn a_filter_belongs_to_its_own_event() {
    assert_eq!(
        resolve(&sched("on: agentFinished\nbranches: [main]")).unwrap_err(),
        "Branches go with ciFailed, prReviewed and prOpened."
    );
    let into = resolve(&sched("on: prReviewed\nbranches: [main]")).unwrap();
    assert_eq!(
        (into.kind, into.branches),
        (EventKind::PrReviewed, vec!["main".to_string()])
    );
    assert!(resolve(&sched("on: prOpened\nservices: [api]")).is_err());
    assert_eq!(
        resolve(&sched("on: ciFailed\nservices: [api]")).unwrap_err(),
        "Services go with serviceCrashed."
    );
    assert_eq!(
        resolve(&sched("on: serviceCrashed\nfrom: [docs]")).unwrap_err(),
        "from goes with agentFinished."
    );
}

#[test]
fn an_agents_finish_cant_start_an_action() {
    let agent = Schedule::Event(resolve(&sched("on: agentFinished")).unwrap());
    let ci = Schedule::Event(resolve(&sched("on: ciFailed")).unwrap());
    let action = RunTarget::Action {
        name: "claude".into(),
        prompt: String::new(),
    };
    assert!(check_run(&agent, &action).is_err());
    assert!(check_run(&agent, &RunTarget::Cmd("make".into())).is_ok());
    assert!(check_run(&ci, &action).is_ok());
}

#[test]
fn the_row_says_what_starts_the_job() {
    let spec = resolve(&sched("on: ciFailed\nbranches: main")).unwrap();
    assert_eq!(
        schedule_json(&spec),
        json!({ "mode": "event", "on": "ciFailed", "atMost": "commit", "branches": ["main"] })
    );
}

#[test]
fn an_email_is_narrowed_by_a_search_and_an_account() {
    let spec = resolve(&sched(
        "on: mailReceived\nsearch: '  from:northwind   has:attachment '\naccount: Personal",
    ))
    .unwrap();
    assert_eq!(
        (spec.kind, spec.search.as_str(), spec.account.as_str()),
        (
            EventKind::MailReceived,
            "from:northwind has:attachment",
            "Personal"
        )
    );
    assert_eq!(
        schedule_json(&spec),
        json!({ "mode": "event", "on": "mailReceived", "atMost": "commit", "search": "from:northwind has:attachment", "account": "Personal" })
    );
    assert_eq!(
        resolve(&sched("on: ciFailed\nsearch: from:me")).unwrap_err(),
        "search and account go with mailReceived."
    );
    assert!(resolve(&sched("on: mailReceived\nbranches: [main]")).is_err());
}

#[test]
fn a_global_email_automation_names_where_it_runs() {
    let mail = Schedule::Event(resolve(&sched("on: mailReceived")).unwrap());
    let ci = Schedule::Event(resolve(&sched("on: ciFailed")).unwrap());
    assert!(once_everywhere(&mail, true)
        .unwrap_err()
        .contains("projects: []"));
    assert!(once_everywhere(&mail, false).is_ok());
    assert!(once_everywhere(&ci, true).is_ok());
}

#[test]
fn an_issue_event_names_its_labels_tracker_and_team() {
    let spec = resolve(&sched("on: issueLabeled\nlabels: [agent, ' agent ', bug]")).unwrap();
    assert_eq!(spec.kind, EventKind::IssueLabeled);
    assert_eq!(spec.labels, vec!["agent", "bug"]);
    assert_eq!(spec.tracker, "");
    let spec = resolve(&sched("on: issueAssigned\ntracker: Linear\nteam: eng")).unwrap();
    assert!(spec.on_linear());
    assert_eq!(spec.team, "ENG");
    let json = schedule_json(&spec);
    assert_eq!(json["tracker"], "linear");
    assert_eq!(json["team"], "ENG");
    assert!(json.get("labels").is_none());
}

#[test]
fn an_issue_events_fields_go_with_it_alone() {
    for (yaml, wanted) in [
        ("on: issueLabeled", "Name the label"),
        (
            "on: issueAssigned\nlabels: agent",
            "labels go with issueLabeled",
        ),
        ("on: ciFailed\ntracker: github", "tracker and team go with"),
        (
            "on: issueAssigned\ntracker: jira",
            "tracker is github, gitlab or linear",
        ),
        (
            "on: issueAssigned\nteam: ENG",
            "team goes with tracker: linear",
        ),
        (
            "on: issueLabeled\nlabels: agent\nbranches: main",
            "Branches go with",
        ),
    ] {
        let err = resolve(&sched(yaml)).unwrap_err();
        assert!(err.contains(wanted), "{yaml}: {err}");
    }
}

#[test]
fn a_linear_issue_starts_one_run_so_a_global_job_names_its_projects() {
    let linear = Schedule::Event(resolve(&sched("on: issueAssigned\ntracker: linear")).unwrap());
    assert!(once_everywhere(&linear, true).is_err());
    assert!(once_everywhere(&linear, false).is_ok());
    let repo = Schedule::Event(resolve(&sched("on: issueAssigned")).unwrap());
    assert!(once_everywhere(&repo, true).is_ok());
}
