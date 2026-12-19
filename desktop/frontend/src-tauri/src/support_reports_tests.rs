use super::*;

#[test]
fn only_a_few_plain_words_reach_the_search() {
    let terms = [
        "port",
        "repo:other/thing",
        "EADDRINUSE",
        "x",
        "3000",
        "stop",
    ]
    .map(String::from);
    assert_eq!(
        query(&terms).as_deref(),
        Some("repo:gug007/lpm port EADDRINUSE 3000")
    );
    assert_eq!(query(&[]), None);
    assert_eq!(query(&["a:b".to_string()]), None);
}

fn items(json: &str) -> Vec<Item> {
    serde_json::from_str::<Found>(&format!(r#"{{"items":[{json}]}}"#))
        .unwrap()
        .items
}

const OPEN_ISSUE: &str = r#"{"number":301,"title":"Port stays in use","html_url":"https://github.com/gug007/lpm/issues/301","comments":6,"state":"open"}"#;
const MERGED: &str = r#"{"number":318,"title":"Free a project's ports","html_url":"https://github.com/gug007/lpm/pull/318","state":"closed","closed_at":"2026-12-18T07:31:55Z","pull_request":{"merged_at":"2026-12-18T07:31:55Z"}}"#;
const UNMERGED: &str = r#"{"number":317,"title":"Try another way","html_url":"https://github.com/gug007/lpm/pull/317","state":"closed","pull_request":{"merged_at":null}}"#;
const NOT_PLANNED: &str = r#"{"number":290,"title":"Port","html_url":"https://github.com/gug007/lpm/issues/290","state":"closed","state_reason":"not_planned","closed_at":"2026-12-10T00:00:00Z"}"#;
const DONE: &str = r#"{"number":280,"title":"Ports linger","html_url":"https://github.com/gug007/lpm/issues/280","state":"closed","state_reason":"completed","closed_at":"2026-12-12T21:08:01Z","comments":2}"#;

#[test]
fn picks_the_best_open_match_and_the_best_fix() {
    let (open, fixed) = pick(items(
        &[UNMERGED, NOT_PLANNED, OPEN_ISSUE, MERGED, DONE].join(","),
    ));
    assert_eq!(open.map(|i| i.number), Some(301));
    assert_eq!(fixed.map(|i| i.number), Some(318));
    let (open, fixed) = pick(items(&[NOT_PLANNED, DONE].join(",")));
    assert!(open.is_none());
    assert_eq!(fixed.map(|i| i.number), Some(280));
    let (_, fixed) = pick(items(&[UNMERGED, NOT_PLANNED].join(",")));
    assert!(fixed.is_none());
}

#[test]
fn reads_an_open_report() {
    let report = items(OPEN_ISSUE).remove(0).report();
    assert!(!report.pull && report.number == 301 && report.comments == 6);
}

fn releases() -> Vec<Release> {
    serde_json::from_str(
        r#"[{"tag_name":"v0.7.96","created_at":"2026-12-18T13:41:23Z","prerelease":true},
            {"tag_name":"v0.7.95","created_at":"2026-12-18T07:50:00Z"}]"#,
    )
    .unwrap()
}

#[test]
fn a_fix_in_a_newer_lpm_says_which_and_what_an_update_brings() {
    let releases = releases();
    let item = items(MERGED).remove(0);
    let fixed = fixed_report(item, &releases, &[], "0.7.94", |v| {
        assert_eq!(v, "0.7.95");
        Some("0.7.96".into())
    })
    .unwrap();
    assert_eq!(fixed.version.as_deref(), Some("0.7.95"));
    assert_eq!(fixed.update.as_deref(), Some("0.7.96"));
    assert!(!fixed.beta && fixed.pull && fixed.at == "2026-12-18T07:31:55Z");
}

#[test]
fn a_fix_this_app_already_has_is_not_the_users_bug() {
    let releases = releases();
    let had = fixed_report(items(MERGED).remove(0), &releases, &[], "0.7.95", |_| None);
    assert_eq!(had, None);
    let newer = fixed_report(items(MERGED).remove(0), &releases, &[], "0.7.96", |_| None);
    assert_eq!(newer, None);
}

#[test]
fn a_fix_no_release_has_yet_is_still_said() {
    let releases = releases();
    let late = r#"{"number":330,"title":"Ports","html_url":"https://github.com/gug007/lpm/pull/330","state":"closed","pull_request":{"merged_at":"2026-12-19T08:00:00Z"}}"#;
    let fixed = fixed_report(
        items(late).remove(0),
        &releases,
        &[],
        "0.7.96",
        |_| unreachable!(),
    )
    .unwrap();
    assert_eq!((fixed.version, fixed.update), (None, None));
}

#[test]
fn a_dev_build_hears_about_every_fix() {
    let releases = releases();
    let fixed = fixed_report(items(MERGED).remove(0), &releases, &[], "dev", |_| None).unwrap();
    assert_eq!(fixed.version.as_deref(), Some("0.7.95"));
}
