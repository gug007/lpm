use super::*;
use serde_json::json;

fn node(number: u64, extra: Value) -> Value {
    let mut node = json!({
        "number": number,
        "title": format!("Change {number}"),
        "url": format!("https://github.com/acme/app/pull/{number}"),
        "isDraft": false,
        "createdAt": "2026-04-14T09:00:00Z",
        "headRefName": format!("feat/{number}"),
        "baseRefName": "main",
        "isCrossRepository": false,
        "changedFiles": 17,
        "additions": 354,
        "deletions": 182,
        "author": { "login": "maria" },
        "reviewThreads": { "nodes": [] },
        "commits": { "nodes": [{ "commit": { "statusCheckRollup": null } }] },
    });
    for (key, value) in extra.as_object().unwrap() {
        node[key] = value.clone();
    }
    node
}

fn reply(requested: Vec<Value>, mine: Vec<Value>, open: Vec<Value>, total: u64) -> String {
    json!({ "data": {
        "requested": { "nodes": requested },
        "mine": { "nodes": mine },
        "repository": { "pullRequests": { "totalCount": total, "nodes": open } },
    }})
    .to_string()
}

#[test]
fn each_pull_request_is_listed_once_newest_first_with_what_it_is_to_the_user() {
    let list = parse(&reply(
        vec![node(57, json!({}))],
        vec![node(42, json!({}))],
        vec![
            node(64, json!({})),
            node(57, json!({})),
            node(42, json!({})),
        ],
        3,
    ))
    .unwrap();
    let marks: Vec<(u64, bool, bool)> = list
        .pulls
        .iter()
        .map(|p| (p.number, p.review_requested, p.mine))
        .collect();
    assert_eq!(
        marks,
        [(64, false, false), (57, true, false), (42, false, true)]
    );
    assert_eq!(list.total, 3);
}

#[test]
fn an_old_review_request_shows_though_the_open_list_stops_before_it() {
    let list = parse(&reply(
        vec![node(3, json!({}))],
        vec![],
        vec![node(90, json!({}))],
        80,
    ))
    .unwrap();
    let numbers: Vec<u64> = list.pulls.iter().map(|p| p.number).collect();
    assert_eq!(numbers, [90, 3]);
    assert_eq!(list.total, 80);
}

#[test]
fn one_waiting_for_review_is_placed_on_the_one_it_was_built_on() {
    let on = |base: &str| json!({ "baseRefName": base });
    let list = parse(&reply(
        vec![node(62, on("feat/61"))],
        vec![],
        vec![
            node(62, on("feat/61")),
            node(61, json!({})),
            node(57, json!({})),
        ],
        3,
    ))
    .unwrap();
    let json = serde_json::to_value(&list.pulls).unwrap();
    let stacks: Vec<Value> = json
        .as_array()
        .unwrap()
        .iter()
        .map(|p| p["stack"].clone())
        .collect();
    assert_eq!(
        stacks,
        [
            json!({ "place": 2, "of": 2, "on": 61, "base": "feat/61" }),
            json!({ "place": 1, "of": 2, "base": "main" }),
            Value::Null,
        ]
    );
}

#[test]
fn reads_a_draft_from_a_fork_and_its_open_conversations() {
    let pull = pull_of(&node(
        64,
        json!({
            "isDraft": true,
            "isCrossRepository": true,
            "reviewThreads": { "nodes": [
                { "isResolved": false }, { "isResolved": true }, { "isResolved": false },
            ]},
        }),
    ))
    .unwrap();
    assert!(pull.is_draft && pull.from_fork);
    assert_eq!(pull.open_comments, 2);
    assert_eq!(pull.created_at, 1_776_157_200);
    assert_eq!(
        (pull.changed_files, pull.additions, pull.deletions),
        (17, 354, 182)
    );
}

#[test]
fn an_author_whose_account_is_gone_is_ghost() {
    let pull = pull_of(&node(8, json!({ "author": null }))).unwrap();
    assert_eq!(pull.author, "ghost");
}

#[test]
fn counts_each_check_once_by_its_newest_run() {
    let run = |name: &str, conclusion: Value, started: &str| {
        json!({
            "__typename": "CheckRun",
            "name": name,
            "status": if conclusion.is_null() { "IN_PROGRESS" } else { "COMPLETED" },
            "conclusion": conclusion,
            "startedAt": started,
            "checkSuite": { "workflowRun": { "workflow": { "name": "CI" } } },
        })
    };
    let contexts = json!([
        run("test", json!("FAILURE"), "2026-04-14T09:00:00Z"),
        run("test", json!("SUCCESS"), "2026-04-14T10:00:00Z"),
        run("build", Value::Null, "2026-04-14T10:00:00Z"),
        run("docs", json!("SKIPPED"), "2026-04-14T10:00:00Z"),
        { "__typename": "StatusContext", "context": "deploy", "state": "FAILURE",
          "createdAt": "2026-04-14T10:00:00Z" },
    ]);
    let pull = pull_of(&node(
        57,
        json!({ "commits": { "nodes": [{ "commit": {
            "statusCheckRollup": { "contexts": { "nodes": contexts } }
        }}]}}),
    ))
    .unwrap();
    assert_eq!(
        pull.checks,
        PullChecks {
            failed: 1,
            pending: 1,
            passed: 1
        }
    );
}

#[test]
fn tells_a_signed_out_cli_from_any_other_failure() {
    for signed_out_error in [
        "To get started with GitHub CLI, please run:  gh auth login",
        "gh: Bad credentials (HTTP 401)",
        r#"glab: {"message":"401 Unauthorized"} (HTTP 401)"#,
    ] {
        assert!(signed_out(signed_out_error), "{signed_out_error}");
    }
    for other in [
        "error connecting to api.github.com",
        "gh: Resource not accessible by integration (HTTP 403)",
        "",
    ] {
        assert!(!signed_out(other), "{other}");
    }
}

#[test]
fn says_who_approved_or_asked_for_changes() {
    let reviewed = |decision: Value, state: &str| {
        json!({
            "reviewDecision": decision,
            "latestReviews": { "nodes": [{ "state": state, "author": { "login": "sam" } }] },
            "reviewRequests": { "nodes": [{ "requestedReviewer": { "slug": "mobile" } }] },
        })
    };
    let list = parse(&reply(
        vec![],
        vec![node(
            42,
            reviewed(json!("CHANGES_REQUESTED"), "CHANGES_REQUESTED"),
        )],
        vec![
            node(64, reviewed(Value::Null, "APPROVED")),
            node(61, reviewed(Value::Null, "COMMENTED")),
            node(33, json!({})),
        ],
        4,
    ))
    .unwrap();
    let reviews: Vec<_> = list.pulls.iter().map(|p| p.review.clone()).collect();
    let told = |i: usize| reviews[i].as_ref().map(|r| r.state);
    assert_eq!(told(0), Some("approved"));
    assert_eq!(reviews[0].as_ref().unwrap().approved_by, ["sam"]);
    assert_eq!(reviews[0].as_ref().unwrap().waiting_on, ["mobile"]);
    assert_eq!(told(1), Some("waiting"));
    assert_eq!(told(2), Some("changes"));
    assert_eq!(told(3), None);
}
