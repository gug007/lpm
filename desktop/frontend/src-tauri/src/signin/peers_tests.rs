use super::*;

fn wire(json: Value) -> Wire {
    serde_json::from_value(json).unwrap()
}

#[test]
fn a_paired_macs_request_is_its_own_and_its_login_kept_there() {
    let req = wire(json!({
        "id": "p1", "agent": "Codex", "project": "web", "site": "github.com",
        "url": "https://github.com/login", "reason": "", "browser": "lpm", "stage": "code",
        "login": { "username": "dev", "rule": "touchId", "code": "ask", "shared": false,
                   "canFill": true, "sensitive": false },
        "note": "github.com didn’t take that code.", "refusedCodes": 1, "canCancel": false,
        "machine": ""
    }))
    .into_request("Studio");
    assert_eq!(req.machine, "Studio");
    assert!(req.sign_in_there);
    assert_eq!((req.stage, req.refused_codes), (CODE, 1));
    assert_eq!(req.address, "github.com/login");
    assert!(!req.can_cancel);
    let login = req.login.unwrap();
    assert_eq!(login.kept_on, "Studio");
    assert_eq!(login.rule, Rule::TouchId);
}

#[test]
fn a_servers_request_that_mac_answers_stays_the_servers() {
    let req = wire(json!({
        "id": "p2", "site": "github.com", "stage": "asking", "browser": "my-chrome",
        "login": { "username": "dev", "rule": "ask", "code": "none", "canFill": true },
        "machine": "build-box"
    }))
    .into_request("Studio");
    assert_eq!(req.machine, "build-box");
    assert!(!req.sign_in_there);
    assert_eq!(req.browser, "my-chrome");
    assert_eq!(req.login.unwrap().kept_on, "Studio");
}

#[test]
fn a_request_shown_here_already_is_listed_once() {
    let mut there = wire(json!({ "id": "dup-1", "site": "a.dev" })).into_request("Studio");
    let other = wire(json!({ "id": "dup-2", "site": "b.dev" })).into_request("Studio");
    peers().insert(
        "dupslug0".into(),
        Listed {
            asked: 1,
            requests: vec![there.clone(), other],
        },
    );
    there.machine = "build-box".into();
    let ids: Vec<String> = merged(vec![there])
        .into_iter()
        .map(|r| r.id)
        .filter(|id| id.starts_with("dup-"))
        .collect();
    peers().remove("dupslug0");
    assert_eq!(ids, ["dup-1", "dup-2"]);
}

#[test]
fn a_paired_macs_accounts_can_be_picked_here_and_its_older_lpm_offers_none() {
    let req = wire(json!({
        "id": "p3", "site": "linear.app", "stage": "asking", "canNever": true,
        "login": { "id": "dev", "username": "dev", "rule": "ask", "code": "none", "canFill": true },
        "accounts": [
            { "id": "dev", "username": "dev", "rule": "ask", "code": "none", "canFill": true },
            { "id": "qa", "username": "qa", "rule": "touchId", "code": "key", "canFill": true,
              "shared": true, "owner": "docs", "lastUsed": 7 }
        ]
    }))
    .into_request("Studio");
    assert!(req.can_never);
    let qa = req.account("qa").unwrap();
    assert_eq!(
        (qa.owner.as_str(), qa.last_used, qa.rule),
        ("docs", 7, Rule::TouchId)
    );
    assert_eq!(qa.kept_on, "Studio");

    let older = wire(json!({ "id": "p4", "site": "linear.app", "stage": "asking" }));
    let older = older.into_request("Studio");
    assert!(older.accounts.is_empty() && !older.can_never && !older.turned_away);
}
