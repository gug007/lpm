use super::*;
use serde_json::json;

#[test]
fn lists_waiting_pull_requests_with_a_checks_summary() {
    let json = json!([
        {
            "number": 418, "title": "Retry webhooks with backoff",
            "author": {"login": "dana"},
            "additions": 120, "deletions": 34, "changedFiles": 6, "isDraft": false,
            "statusCheckRollup": [
                {"__typename": "CheckRun", "name": "test", "status": "COMPLETED", "conclusion": "SUCCESS"},
                {"__typename": "CheckRun", "name": "lint", "status": "IN_PROGRESS", "conclusion": ""}
            ]
        },
        {"number": 7, "author": null, "statusCheckRollup": []}
    ])
    .to_string();
    let prs = parse_list(&json).unwrap();
    assert_eq!(prs[0].author, "dana");
    assert_eq!(prs[0].checks, "pending");
    assert_eq!(
        (prs[0].additions, prs[0].deletions, prs[0].changed_files),
        (120, 34, 6)
    );
    assert_eq!(prs[1].author, "ghost");
    assert_eq!(prs[1].checks, "none");
}

#[test]
fn a_failing_check_outweighs_the_rest() {
    let check = |state: &'static str| PrCheck {
        name: state.into(),
        workflow: String::new(),
        state,
        url: String::new(),
        commit: None,
        ..Default::default()
    };
    assert_eq!(
        checks_summary(&[check("pass"), check("fail"), check("pending")]),
        "fail"
    );
    assert_eq!(checks_summary(&[check("pass"), check("skipped")]), "pass");
    assert_eq!(checks_summary(&[check("skipped")]), "none");
}

#[test]
fn reviewers_list_who_is_asked_then_each_latest_verdict() {
    let latest = vec![
        json!({"author": {"login": "sam"}, "state": "APPROVED"}),
        json!({"author": {"login": "you"}, "state": "COMMENTED"}),
        json!({"author": {"login": "bot"}, "state": "DISMISSED"}),
        json!({"author": {"login": "priya"}, "state": "CHANGES_REQUESTED"}),
    ];
    let requests = vec![
        json!({"__typename": "User", "login": "you"}),
        json!({"__typename": "Team", "slug": "acme/web", "name": "Web"}),
    ];
    let got: Vec<(String, &str)> = reviewers(&latest, &requests)
        .into_iter()
        .map(|r| (r.login, r.state))
        .collect();
    assert_eq!(
        got,
        vec![
            ("you".to_string(), "waiting"),
            ("acme/web".to_string(), "waiting"),
            ("sam".to_string(), "approved"),
            ("priya".to_string(), "changes"),
        ]
    );
}

#[test]
fn details_know_whose_pull_request_it_is() {
    let json = json!({
        "number": 418, "title": "Retry webhooks", "url": "u", "body": " Retries.\n",
        "author": {"login": "Dana"}, "headRefOid": "abc123", "baseRefName": "main",
        "headRefName": "retry", "state": "OPEN"
    })
    .to_string();
    let theirs = parse_details(&json, "you").unwrap();
    assert!(!theirs.mine);
    assert_eq!(theirs.body, "Retries.");
    assert_eq!(theirs.head_sha, "abc123");
    assert!(parse_details(&json, "dana").unwrap().mine);
    assert!(!parse_details(&json, "").unwrap().mine);
}

#[test]
fn files_carry_their_hunks_and_say_why_one_has_none() {
    let json = json!([
        {"filename": "src/retry.ts", "status": "modified", "additions": 2, "deletions": 1,
         "patch": "@@ -1,2 +1,3 @@\n a\n-b\n+c\n+d", "sha": "5f3e"},
        {"filename": "logo.png", "status": "added", "additions": 0, "deletions": 0},
        {"filename": "big.json", "status": "added", "additions": 90000, "deletions": 0},
        {"filename": "new/name.ts", "previous_filename": "old/name.ts", "status": "renamed",
         "additions": 0, "deletions": 0},
        {"filename": "gone.ts", "status": "removed", "additions": 0, "deletions": 3,
         "patch": "@@ -1,3 +0,0 @@\n-a\n-b\n-c"}
    ])
    .to_string();
    let files = parse_files(&json).unwrap().files;
    assert!(files[0].diff.starts_with("@@ -1,2 +1,3 @@"));
    assert!(!files[0].binary && !files[0].too_big);
    assert_eq!(files[0].contents.as_deref(), Some("5f3e"));
    assert_eq!(files[1].contents, None);
    assert!(files[1].binary && !files[1].too_big);
    assert!(files[2].too_big && !files[2].binary);
    assert_eq!(files[3].status, "renamed");
    assert_eq!(files[3].previous_path.as_deref(), Some("old/name.ts"));
    assert!(!files[3].binary && !files[3].too_big);
    assert_eq!(files[4].status, "deleted");
}

#[test]
fn diffs_past_the_reply_budget_come_without_their_text() {
    let patch = format!("@@ -1 +1 @@\n+{}", "x".repeat(300_000));
    let listed: Vec<Value> = (0..11)
        .map(|i| json!({"filename": format!("f{i}"), "status": "modified", "additions": 1, "deletions": 0, "patch": patch}))
        .collect();
    let files = parse_files(&json!(listed).to_string()).unwrap().files;
    assert!(files[..10]
        .iter()
        .all(|f| !f.diff.is_empty() && !f.truncated));
    assert!(files[10].diff.is_empty() && files[10].too_big);
}

#[test]
fn files_name_the_commit_their_diffs_are_of() {
    let contents = |path: &str, commit: &str| {
        format!("https://api.github.com/repos/acme/web/contents/{path}?ref={commit}")
    };
    let gone = json!({"filename": "gone.ts", "status": "removed", "deletions": 3,
        "contents_url": contents("gone.ts", "ba5e")});
    let changed = json!({"filename": "a.ts", "status": "modified", "additions": 1,
        "contents_url": contents("a.ts", "4ead")});
    let commit = |files: Value| parse_files(&files.to_string()).unwrap().commit;
    assert_eq!(commit(json!([gone, changed])), "4ead");
    assert_eq!(commit(json!([gone])), "");
    assert_eq!(commit(json!([])), "");
}
