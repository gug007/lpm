use super::*;

#[test]
fn only_plain_words_reach_the_search() {
    let terms = ["port", "repo:other/thing", "EADDRINUSE", "x", "3000"].map(String::from);
    assert_eq!(
        query(&terms).as_deref(),
        Some("repo:gug007/lpm port EADDRINUSE 3000")
    );
    assert_eq!(query(&[]), None);
    assert_eq!(query(&["a:b".to_string()]), None);
}

#[test]
fn reads_issues_and_pull_requests() {
    let json = r#"{"items":[
        {"number":301,"title":"Port stays in use","html_url":"https://github.com/gug007/lpm/issues/301","state":"open","comments":6},
        {"number":318,"title":"Free the port","html_url":"https://github.com/gug007/lpm/pull/318","state":"closed","comments":1,
         "pull_request":{"merged_at":"2026-12-01T00:00:00Z"}}
    ]}"#;
    let found = parse(json).unwrap();
    assert_eq!(found.len(), 2);
    assert!(found[0].open && !found[0].pull && found[0].comments == 6);
    assert!(!found[1].open && found[1].pull && found[1].merged);
}
