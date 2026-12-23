use super::*;

const MAIN: &str = r#"{"data":{"repository":{"viewerPermission":"WRITE","mergeCommitAllowed":false,"squashMergeAllowed":true,"rebaseMergeAllowed":true,"ref":{"refUpdateRule":null,"rules":{"nodes":[{"parameters":{}}]},"target":{"statusCheckRollup":{"state":"SUCCESS"}}}}}}"#;

fn github(json: &str) -> ShipOptions {
    options(parse_github(json).unwrap(), "main".into(), &GITHUB)
}

#[test]
fn a_repository_with_checks_and_no_rules_can_go_all_the_way() {
    assert_eq!(
        github(MAIN),
        ShipOptions {
            no_fix: None,
            no_merge: None,
            base: "main".into(),
            methods: vec!["squash", "rebase"],
        }
    );
}

#[test]
fn a_required_review_leaves_the_merge_out_however_it_is_asked_for() {
    let rule = MAIN.replace(
        r#""refUpdateRule":null"#,
        r#""refUpdateRule":{"requiredApprovingReviewCount":1}"#,
    );
    let ruleset = MAIN.replace(
        r#""parameters":{}"#,
        r#""parameters":{"requiredApprovingReviewCount":2}"#,
    );
    for json in [rule, ruleset] {
        let options = github(&json);
        assert_eq!(options.no_fix, None);
        assert_eq!(
            options.no_merge.as_deref(),
            Some("Merging into main takes someone's review first.")
        );
    }
    let none_needed = MAIN.replace(
        r#""refUpdateRule":null"#,
        r#""refUpdateRule":{"requiredApprovingReviewCount":0}"#,
    );
    assert_eq!(github(&none_needed).no_merge, None);
}

#[test]
fn a_repository_you_can_only_read_is_not_yours_to_merge_into() {
    let options = github(&MAIN.replace("WRITE", "READ"));
    assert_eq!(options.no_fix, None);
    assert_eq!(
        options.no_merge.as_deref(),
        Some("Your GitHub account can't merge into main.")
    );
}

#[test]
fn without_checks_there_is_nothing_to_fix_or_wait_for() {
    let options = github(&MAIN.replace(r#"{"state":"SUCCESS"}"#, "null"));
    assert!(options.no_fix.unwrap().ends_with("nothing to fix."));
    assert!(options
        .no_merge
        .unwrap()
        .starts_with("This repository has no GitHub Actions"));
}

#[test]
fn an_unanswered_question_is_not_a_yes() {
    assert_eq!(parse_github(r#"{"data":{"repository":null}}"#), None);
    assert_eq!(parse_github("not json"), None);
}

#[test]
fn only_a_workflow_pushes_start_counts() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().to_str().unwrap();
    assert!(!has_workflows(root));
    let workflows = dir.path().join(".github").join("workflows");
    std::fs::create_dir_all(&workflows).unwrap();
    std::fs::write(workflows.join("nightly.yml"), "on:\n  schedule: []\n").unwrap();
    std::fs::write(workflows.join("README.md"), "on: push").unwrap();
    assert!(!has_workflows(root));
    std::fs::write(workflows.join("ci.yaml"), "on: [push]\n").unwrap();
    assert!(has_workflows(root));
}

#[test]
fn gitlab_goes_by_its_own_access_levels_and_approvals() {
    let project = r#"{"permissions":{"project_access":{"access_level":30},"group_access":null},"squash_option":"always"}"#;
    let protected = r#"{"protected":true,"developers_can_merge":false}"#;
    let read = |project: &str, branch: &str, file: bool| {
        options(
            parse_gitlab(project, branch, file).unwrap(),
            "main".into(),
            &GITLAB,
        )
    };
    assert_eq!(
        read(project, protected, true).no_merge.as_deref(),
        Some("Your GitLab account can't merge into main.")
    );
    let open = read(project, r#"{"protected":false}"#, true);
    assert_eq!((open.no_merge, open.methods), (None, vec!["squash"]));
    let maintainer = project.replace("30", "40");
    assert_eq!(read(&maintainer, protected, true).no_merge, None);
    let approvals = maintainer.replace(
        r#""squash_option""#,
        r#""approvals_before_merge":1,"squash_option""#,
    );
    assert!(read(&approvals, protected, true).no_merge.is_some());
    let bare = read(&maintainer, protected, false);
    assert!(bare
        .no_fix
        .unwrap()
        .starts_with("This project has no GitLab pipelines"));
}
