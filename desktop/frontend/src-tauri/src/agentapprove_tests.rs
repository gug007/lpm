use super::*;

#[test]
fn a_tab_grant_holds_only_for_the_same_shell() {
    grant(Kind::Copy, "tab-1", "mac-a", 100);
    assert!(granted(Kind::Copy, "tab-1", "mac-a", 100));
    assert!(
        !granted(Kind::Copy, "tab-1", "mac-a", 101),
        "the tab was reopened"
    );
    assert!(
        !granted(Kind::Copy, "tab-1", "mac-b", 100),
        "another computer"
    );
    assert!(!granted(Kind::Copy, "tab-2", "mac-a", 100), "another tab");
}

#[test]
fn a_tab_allowed_to_copy_still_asks_before_it_runs_a_command() {
    grant(Kind::Copy, "tab-3", "mac-a", 7);
    assert!(!granted(Kind::Run, "tab-3", "mac-a", 7));
    grant(Kind::Run, "tab-3", "mac-a", 7);
    assert!(granted(Kind::Run, "tab-3", "mac-a", 7));
}

#[test]
fn a_request_says_its_kind_beside_its_own_fields() {
    let who = Caller {
        tab: Some(("tab-9".into(), 9)),
        agent: "Claude".into(),
    };
    let run = What::Run {
        command: "ls".into(),
        cwd: "Studio:~".into(),
        code: None,
        brings: Vec::new(),
        setup: None,
        parts: None,
    };
    let v = serde_json::to_value(Request::new(&who, "app", "Studio", run, true)).unwrap();
    assert_eq!(v["kind"], "run");
    assert_eq!(v["command"], "ls");
    assert_eq!(v["tabGrant"], true);
    assert_eq!(v["pane"], "tab-9");
    assert!(v.get("files").is_none());
    let outside = Caller {
        tab: None,
        agent: String::new(),
    };
    let copy = What::Copy {
        pulling: true,
        from: "a".into(),
        to: "b".into(),
        files: 1,
        bytes: 2,
        sensitive: Vec::new(),
        replaces: false,
    };
    let v = serde_json::to_value(Request::new(&outside, "app", "Studio", copy, true)).unwrap();
    assert_eq!(
        (v["kind"].as_str(), v["project"].as_str()),
        (Some("copy"), Some(""))
    );
    assert_eq!(v["tabGrant"], false);
}

#[test]
fn an_answered_request_leaves_the_list_at_once() {
    let who = Caller {
        tab: Some(("tab-answer".into(), 11)),
        agent: "Claude".into(),
    };
    let run = What::Run {
        command: "npm test".into(),
        cwd: "Studio:~".into(),
        code: None,
        brings: Vec::new(),
        setup: None,
        parts: None,
    };
    let req = Request::new(&who, "app", "Studio", run, false);
    let id = req.id.clone();
    let (tx, rx) = sync_channel(1);
    pending().lock().unwrap().push(Pending { req, answer: tx });
    take_answer(&id, Decision::Tab).unwrap();
    assert!(
        pending().lock().unwrap().iter().all(|p| p.req.id != id),
        "still listed after its answer"
    );
    assert_eq!(
        rx.try_recv().unwrap(),
        Decision::Once,
        "no tab grant offered"
    );
    assert!(take_answer(&id, Decision::Once).is_err(), "answered twice");
}

#[test]
fn a_yes_for_the_project_holds_only_where_it_was_offered() {
    for (offered, wanted) in [(true, Decision::Project), (false, Decision::Once)] {
        let who = Caller {
            tab: Some(("tab-project".into(), 12)),
            agent: "Claude".into(),
        };
        let run = What::Run {
            command: "npm test".into(),
            cwd: "Studio:~".into(),
            code: None,
            brings: Vec::new(),
            setup: None,
            parts: None,
        };
        let mut req = Request::new(&who, "app", "Studio", run, true);
        req.project_grant = offered;
        let id = req.id.clone();
        let (tx, rx) = sync_channel(1);
        pending().lock().unwrap().push(Pending { req, answer: tx });
        take_answer(&id, Decision::Project).unwrap();
        assert_eq!(rx.try_recv().unwrap(), wanted);
    }
}

#[test]
fn the_notice_names_the_command_and_where_it_runs() {
    let run = What::Run {
        command: "npm test".into(),
        cwd: "Studio:~".into(),
        code: None,
        brings: Vec::new(),
        setup: None,
        parts: None,
    };
    let (title, body) = run.notice("Studio");
    assert_eq!(title, "An agent wants to run a command");
    assert_eq!(body, "On Studio: npm test. Open lpm to allow or deny it.");
}

#[test]
fn a_question_ends_with_the_program_that_asked_it() {
    let (tick, most) = (Duration::from_millis(5), Duration::from_secs(60));
    let (_answer, rx) = sync_channel(1);
    let mut asked = 0;
    let mut there = || {
        asked += 1;
        asked < 3
    };
    assert_eq!(wait_while(&rx, most, tick, &mut there), Waited::Alone);
    assert_eq!(asked, 3);
}

#[test]
fn a_yes_that_comes_after_the_program_went_is_none() {
    let (tick, most) = (Duration::from_secs(60), Duration::from_secs(60));
    for (there, waited) in [(true, Waited::For(Decision::Once)), (false, Waited::Alone)] {
        let (answer, rx) = sync_channel(1);
        answer.send(Decision::Once).unwrap();
        assert_eq!(wait_while(&rx, most, tick, &mut || there), waited);
    }
}

#[test]
fn nobody_is_waited_for_longer_than_the_limit() {
    let (tick, most) = (Duration::from_millis(5), Duration::from_millis(30));
    let (_answer, rx) = sync_channel(1);
    assert_eq!(wait_while(&rx, most, tick, &mut || true), Waited::TooLong);
}
