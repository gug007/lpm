use super::*;

fn wait(device: &str, terminal: &str) -> Wait {
    Wait {
        device: device.into(),
        project: "web".into(),
        terminal: terminal.into(),
        run: "1-0".into(),
        name: "npm test".into(),
        since: Some(1_000),
        ..Default::default()
    }
}

fn run(success: bool, error: &str) -> BgRunSnapshot {
    BgRunSnapshot {
        run_id: "r".into(),
        project: "web".into(),
        label: "deploy".into(),
        started_at: 1,
        text: String::new(),
        running: false,
        success,
        error: error.into(),
        tests: None,
        cwd: String::new(),
    }
}

#[test]
fn says_the_result_only_when_it_is_known() {
    let said = |end: End, ms: Option<i64>| words("npm test", &end.into(), ms);
    assert_eq!(
        said(End::Code(0), Some(134_000)),
        "npm test succeeded after 2m 14s."
    );
    assert_eq!(
        said(End::Code(1), Some(134_000)),
        "npm test failed after 2m 14s: exit code 1."
    );
    assert_eq!(
        said(End::Code(130), Some(5_000)),
        "npm test was stopped after 5s."
    );
    assert_eq!(
        said(End::Unknown, Some(5_000)),
        "npm test finished after 5s."
    );
    assert_eq!(said(End::Unknown, None), "npm test finished.");
    assert_eq!(
        said(End::TabClosed, Some(5_000)),
        "npm test was stopped after 5s: its tab was closed."
    );
    assert_eq!(
        said(End::WithShell, None),
        "npm test ended with its terminal."
    );
    assert_eq!(
        words("npm test", &Outcome::LpmClosed, Some(5_000)),
        "lpm closed before npm test finished."
    );
}

#[test]
fn an_action_says_how_it_went_without_its_output() {
    assert_eq!(action_outcome(&run(true, "")), Outcome::Succeeded);
    assert_eq!(action_outcome(&run(false, "cancelled")), Outcome::Stopped);
    assert_eq!(
        action_outcome(&run(false, "exit status 2: error: token=abc\nmore")),
        Outcome::Failed("exit code 2".into())
    );
    assert_eq!(
        action_outcome(&run(false, "port 3000 is in use.\nby node")),
        Outcome::Failed("port 3000 is in use".into())
    );
    assert_eq!(
        words("Deploy", &action_outcome(&run(false, "")), Some(1_000)),
        "Deploy failed after 1s."
    );
}

#[test]
fn a_tab_that_is_gone_isnt_offered_to_open() {
    let w = wait("phone", "web-1");
    assert!(w.news(&Outcome::Succeeded, None).tab);
    assert!(!w.news(&Outcome::TabClosed, None).tab);
    assert!(!w.news(&Outcome::LpmClosed, None).tab);
    let action = Wait {
        terminal: String::new(),
        run_id: "r".into(),
        ..w
    };
    assert!(!action.news(&Outcome::Succeeded, None).tab);
}

#[test]
fn each_phone_waits_once_and_for_itself() {
    let mine = || wait("tw-mine", "tw-1");
    put(mine());
    put(mine());
    put(wait("tw-other", "tw-1"));
    assert_eq!(list("tw-mine").len(), 1);
    assert!(waits_on("tw-1"));
    assert!(cancel("tw-mine", "tw-1", ""));
    assert!(!cancel("tw-mine", "tw-1", ""));
    assert!(waits_on("tw-1"), "the other phone still waits");
    assert_eq!(take(|w| w.terminal == "tw-1" && w.asks()).len(), 1);
    assert!(!waits_on("tw-1"));
}

#[test]
fn news_a_phone_missed_waits_for_it_once() {
    let mut w = wait("tw-away", "tw-2");
    w.news = Some(w.news(&Outcome::Succeeded, None));
    put(w);
    assert!(list("tw-away").is_empty(), "it asks nothing anymore");
    assert!(!waits_on("tw-2"));
    assert!(take_missed("tw-elsewhere").is_empty());
    assert_eq!(take_missed("tw-away").len(), 1);
    assert!(take_missed("tw-away").is_empty());
}

#[test]
fn waits_survive_the_file() {
    let w = wait("phone", "web-1");
    let text = serde_json::to_string(&w).unwrap();
    assert!(text.contains("\"since\":1000"));
    assert!(!text.contains("runId"));
    assert_eq!(serde_json::from_str::<Wait>(&text).unwrap(), w);
}

#[test]
fn a_tab_the_phone_closes_itself_is_no_news_to_it_alone() {
    closes("tw-closer", Closing::Tab("tw-3".into()));
    assert!(closed_by("tw-closer", "web", "tw-3"));
    assert!(!closed_by("tw-closer", "web", "tw-4"));
    assert!(!closed_by("tw-another", "web", "tw-3"));
    closes("tw-closer", Closing::Project("api".into()));
    assert!(closed_by("tw-closer", "api", "tw-4"));
    assert!(!closed_by("tw-closer", "web", "tw-4"));
}

#[test]
fn news_kept_for_later_leaves_a_new_wait_on_the_same_tab() {
    let asked_again = wait("kept-phone", "kept-tab");
    put(asked_again.clone());
    keep(Wait {
        news: Some(News {
            title: "Web".into(),
            body: "npm test succeeded.".into(),
            ts: 1,
            tab: true,
        }),
        ..asked_again.clone()
    });
    assert_eq!(list("kept-phone"), vec![asked_again]);
    assert_eq!(take_missed("kept-phone").len(), 1);
    assert!(cancel("kept-phone", "kept-tab", ""));
}
