use super::*;
use serde_json::{json, Value};

fn report(page: &str, errors: Value) -> Report {
    let body = json!({ CHANNEL: { "page": page, "errors": errors } });
    serde_json::from_value::<Message>(body).unwrap().report
}

fn error(key: u32, message: &str) -> Value {
    json!({
        "key": key, "kind": "error", "message": message, "count": 1,
        "file": "http://localhost:5173/src/App.tsx", "line": 42, "column": 13,
        "stack": "render@http://localhost:5173/src/App.tsx:42:13",
    })
}

#[test]
fn a_repeat_only_raises_the_count() {
    let mut tab = Tab::default();
    assert!(tab.take(report("a", json!([error(0, "x is not a function")]))));
    assert!(tab.take(report("a", json!([{ "key": 0, "count": 480 }]))));
    assert!(!tab.take(report("a", json!([{ "key": 0, "count": 480 }]))));
    assert_eq!(tab.list.errors.len(), 1);
    assert_eq!(tab.list.errors[0].count, 480);
    assert_eq!(tab.list.errors[0].message, "x is not a function");
    assert_eq!(tab.list.errors[0].line, Some(42));
}

#[test]
fn a_repeat_of_an_error_never_seen_is_left_out() {
    let mut tab = Tab::default();
    assert!(!tab.take(report("a", json!([{ "key": 3, "count": 2 }]))));
    assert_eq!(tab.list, PageErrors::default());
}

#[test]
fn the_list_stops_growing() {
    let mut tab = Tab::default();
    for batch in 0..20u32 {
        let errors: Vec<Value> = (0..100).map(|n| error(batch * 100 + n, "boom")).collect();
        tab.take(report("a", json!(errors)));
    }
    assert_eq!(tab.list.errors.len(), MAX_ERRORS);
}

#[test]
fn every_field_is_cut_and_cleaned() {
    let mut tab = Tab::default();
    let mut long = error(0, &"é".repeat(MAX_MESSAGE * 2));
    long["file"] = json!(format!("http://x/{}", "a".repeat(2000)));
    long["request"] = json!(format!("GET\nhttp://x/{}", "a".repeat(2000)));
    long["stack"] = json!("s\n".repeat(MAX_STACK));
    tab.take(report(&"p".repeat(500), json!([long])));
    tab.take(report(
        &"p".repeat(500),
        json!([error(1, "bad\u{1b}[201~\u{3}\r\nnext"), error(2, " \u{7}")]),
    ));
    let [cut, clean, empty] = &tab.list.errors[..] else {
        panic!("{:?}", tab.list);
    };
    assert_eq!(cut.message.chars().count(), MAX_MESSAGE + 1);
    assert_eq!(cut.file.chars().count(), MAX_FILE + 1);
    assert_eq!(cut.request.chars().count(), MAX_REQUEST + 1);
    assert!(cut.request.starts_with("GET http://x/a"));
    assert_eq!(clean.request, "");
    assert!(cut.stack.chars().count() <= MAX_STACK + 1);
    assert_eq!(clean.message, "bad[201~\nnext");
    assert_eq!(empty.message, "An error with no message");
    assert_eq!(tab.page.len(), MAX_PAGE);
}

#[test]
fn another_page_starts_a_list_of_its_own() {
    let mut tab = Tab::default();
    tab.take(report("a", json!([error(0, "old")])));
    assert!(tab.take(report("b", json!([error(0, "new")]))));
    assert_eq!(tab.list.errors.len(), 1);
    assert_eq!(tab.list.errors[0].message, "new");
    // Back to a page that had none: the list goes.
    assert!(tab.take(report("c", json!([]))));
    assert_eq!(tab.list, PageErrors::default());
    assert!(!tab.empty());
}

#[test]
fn a_page_posting_in_a_loop_is_turned_away() {
    let mut tab = Tab::default();
    let start = Instant::now();
    let admitted = (0..10_000).filter(|_| tab.admits(start)).count();
    assert_eq!(admitted, REPORTS as usize);
    assert!(!tab.admits(start + PER / 2));
    assert!(tab.admits(start + PER));
}

#[test]
fn only_a_list_of_errors_is_read() {
    for body in [
        r#"{"cmd":"write_terminal","callback":1,"error":2,"payload":{},"__TAURI_INVOKE_KEY__":"x"}"#,
        r#"{"lpmPageErrors":{"page":"a","errors":[{"key":0,"count":1,"kind":"command"}]}}"#,
        r#"{"lpmPageErrors":{"page":"a","errors":[{"key":-1,"count":1}]}}"#,
        "[]",
        "not json",
    ] {
        assert!(serde_json::from_str::<Message>(body).is_err(), "{body}");
    }
}

#[test]
fn the_script_is_given_its_names() {
    let id = "browser-script-test";
    let script = script(id, None);
    assert!(!script.contains("__LPM_ERRORS_"));
    assert!(script.contains(r#"const CHANNEL = "lpmPageErrors";"#));
    let key = tabs().get(id).unwrap().key.clone();
    assert!(script.contains(&format!("const KEY = \"{key}\";")));
    forget(id);
    assert_eq!(page_errors(id.to_string()), PageErrors::default());
}

#[test]
fn a_mini_apps_script_knows_where_its_page_begins() {
    let id = "popup-tab-script-test";
    let page = PageOrigin {
        name: "\"revenue\".html".into(),
        base: "http://127.0.0.1:5000/tok/".into(),
        at: 2,
        added: 120,
        shift: 9,
    };
    let script = script(id, Some(&page));
    assert!(!script.contains("__LPM_ERRORS_"));
    let given = script
        .lines()
        .find_map(|line| line.trim().strip_prefix("const PAGE = "))
        .unwrap();
    let given: serde_json::Value = serde_json::from_str(given.trim_end_matches(';')).unwrap();
    assert_eq!(given["name"], "\"revenue\".html");
    assert_eq!(given["at"], 2);
    assert!(given.get("framed").is_none());
    forget(id);
}
