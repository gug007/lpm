use super::*;

fn run(name: &str, seconds: u64) -> Timed {
    Timed {
        workflow: "CI".into(),
        name: name.into(),
        seconds,
    }
}

#[test]
fn reads_passed_runs_from_merged_pull_requests_and_the_default_branch() {
    let json = r#"{"data":{"repository":{
        "pullRequests":{"nodes":[{"commits":{"nodes":[{"commit":{"statusCheckRollup":{"contexts":{"nodes":[
            {"name":"test","conclusion":"SUCCESS","startedAt":"2026-12-24T15:06:00Z","completedAt":"2026-12-24T15:08:05Z","checkSuite":{"workflowRun":{"workflow":{"name":"CI"}}}},
            {"name":"lint","conclusion":"FAILURE","startedAt":"2026-12-24T15:06:00Z","completedAt":"2026-12-24T15:06:10Z","checkSuite":{"workflowRun":{"workflow":{"name":"CI"}}}},
            {}
        ]}}}}]}}]},
        "defaultBranchRef":{"target":{"history":{"nodes":[
            {"statusCheckRollup":null},
            {"statusCheckRollup":{"contexts":{"nodes":[
                {"name":"deploy","conclusion":"SUCCESS","startedAt":"2026-12-24T15:06:00Z","completedAt":"2026-12-24T15:06:40Z","checkSuite":{"workflowRun":null}}
            ]}}}
        ]}}}
    }}}"#;
    let mut read: Vec<_> = parse_runs(json)
        .into_iter()
        .map(|r| (r.workflow, r.name, r.seconds))
        .collect();
    read.sort();
    assert_eq!(
        read,
        vec![
            (String::new(), "deploy".into(), 40),
            ("CI".into(), "test".into(), 125),
        ]
    );
    assert!(parse_runs("not json").is_empty());
}

#[test]
fn the_middle_run_is_the_usual_one() {
    let times = medians(vec![
        run("test", 120),
        run("test", 3600),
        run("test", 130),
        run("lint", 0),
    ]);
    assert_eq!(
        times,
        vec![UsualTime {
            workflow: "CI".into(),
            name: "test".into(),
            seconds: 130
        }]
    );
}

#[test]
fn a_run_without_both_times_is_left_out() {
    assert_eq!(seconds_between("2026-12-24T15:06:00Z", ""), None);
    assert_eq!(
        seconds_between("2026-12-24T15:06:00Z", "0001-01-01T00:00:00Z"),
        None
    );
}
