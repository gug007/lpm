use super::*;

const PLAIN: Style = Style { on: false };

fn exited(service: &str, restarts: bool) -> Exited {
    Exited {
        service: service.into(),
        pane: String::new(),
        code: 1,
        started: 1000,
        restarts,
    }
}

#[test]
fn a_service_that_stays_ended_is_given_up_on_but_not_at_once() {
    let mut watch = ExitWatch::default();
    let start = Instant::now();
    let api = [exited("api", false)];
    assert!(!watch.gave_up(&api, start, 0));
    assert!(!watch.gave_up(&api, start + Duration::from_millis(1900), 0));
    assert!(watch.gave_up(&api, start + SETTLED, 0));
}

#[test]
fn one_that_ran_again_starts_over() {
    let mut watch = ExitWatch::default();
    let start = Instant::now();
    let api = [exited("api", false)];
    assert!(!watch.gave_up(&api, start, 0));
    assert!(!watch.gave_up(&[], start + Duration::from_secs(1), 0));
    assert!(!watch.gave_up(&api, start + SETTLED, 0));
    let again = [Exited {
        started: 5000,
        ..exited("api", false)
    }];
    assert!(
        !watch.gave_up(&again, start + SETTLED * 2, 0),
        "another run"
    );
    assert!(watch.gave_up(&again, start + SETTLED * 3, 0));
}

#[test]
fn a_service_lpm_restarts_is_waited_for_until_it_stops_trying() {
    let mut watch = ExitWatch::default();
    let start = Instant::now();
    let worker = [exited("worker", true)];
    assert!(!watch.gave_up(&worker, start, 0));
    assert!(!watch.gave_up(&worker, start + Duration::from_secs(33), 0));
    assert!(watch.gave_up(&worker, start + GIVEN_UP, 0));
    assert_eq!(
        settled(true, Some(0)),
        SETTLED,
        "one that finished isn't restarted"
    );
    assert_eq!(settled(true, Some(143)), SETTLED);
}

#[test]
fn a_crash_says_how_long_it_ran_only_when_that_was_seen() {
    let api = [exited("api", false)];
    let mut watch = ExitWatch::default();
    watch.gave_up(&[], Instant::now(), 2000);
    watch.gave_up(&api, Instant::now(), 3200);
    watch.gave_up(&api, Instant::now(), 9000);
    assert_eq!(watch.up_for("api"), Some(2200));

    let mut late = ExitWatch::default();
    late.gave_up(&api, Instant::now(), 3200);
    assert_eq!(late.up_for("api"), None);
}

#[test]
fn a_crash_comes_with_the_last_lines_the_service_wrote() {
    let api = exited("api", false);
    let done = Exited {
        code: 0,
        ..exited("migrate", false)
    };
    let crash = |exited, up_ms, text: &str| Crash {
        exited,
        up_ms,
        lines: last_lines(text),
    };
    let one = [crash(
        &api,
        Some(2200),
        "Error: connect ECONNREFUSED\n    at afterConnect\n\n",
    )];
    assert_eq!(
        crash_text(&PLAIN, &one, "saas-app", ""),
        "api crashed after 2s with exit code 1, so saas-app can't get ready. Its last lines:\n  \
         Error: connect ECONNREFUSED\n      at afterConnect\nAll of it: lpm logs api"
    );
    assert_eq!(
        crashes_json(&one),
        json!([{
            "service": "api",
            "exitCode": 1,
            "lines": ["Error: connect ECONNREFUSED", "    at afterConnect"],
        }])
    );
    let two = [crash(&api, None, "boom"), crash(&done, None, "")];
    assert_eq!(
        crash_text(&PLAIN, &two, "it", " -p shop"),
        "api crashed with exit code 1, so it can't get ready. Its last lines:\n  boom\n\
         migrate ended with exit code 0, so it can't get ready.\nAll of it: lpm logs api -p shop"
    );
}

#[test]
fn the_shells_prompt_is_not_one_of_the_last_lines() {
    for prompt in [
        "alex@mac shop %",
        "%",
        "alex@host:~/shop$",
        "~/shop ❯",
        "root@box:/#",
    ] {
        assert_eq!(
            last_lines(&format!("boom\n{prompt}\n")),
            ["boom"],
            "{prompt}"
        );
    }
    assert_eq!(last_lines("built 100%"), ["built 100%"]);
    assert!(last_lines("").is_empty() && last_lines("shop %").is_empty());
}

#[test]
fn every_exit_is_named_with_where_to_look() {
    assert_eq!(said(&[], "shop"), None);
    assert_eq!(
        said(&[exited("api", false), exited("web", false)], "shop").unwrap(),
        "api exited with code 1, web exited with code 1\nsee `lpm logs api -p shop`"
    );
}
