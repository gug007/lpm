use super::*;
use crate::logins::Code;

pub(crate) fn request(id: &str) -> Request {
    Request {
        id: id.into(),
        agent: "Codex".into(),
        project: "storefront".into(),
        site: "console.acme.dev".into(),
        url: "https://console.acme.dev".into(),
        address: "console.acme.dev".into(),
        reason: "Publish the 2.4 release notes".into(),
        browser: "lpm",
        stage: ASKING,
        ..Request::default()
    }
}

fn listed(req: Request) -> Receiver<Answer> {
    listed_with(req, None)
}

fn listed_with(req: Request, stop: Option<Stop>) -> Receiver<Answer> {
    let (tx, rx) = channel();
    list().push(Pending {
        req,
        answer: tx,
        stop,
    });
    rx
}

fn shown(id: &str) -> Request {
    signin_requests().into_iter().find(|r| r.id == id).unwrap()
}

fn mac(decision: Decision) -> Answer {
    Answer {
        decision,
        from: From::Mac,
    }
}

fn stage_of(id: &str) -> Option<&'static str> {
    signin_requests()
        .into_iter()
        .find(|r| r.id == id)
        .map(|r| r.stage)
}

fn with_login(id: &str, can_fill: bool) -> Request {
    let mut req = request(id);
    req.login = Some(card("dev", can_fill));
    req
}

fn card(id: &str, can_fill: bool) -> LoginCard {
    LoginCard {
        id: id.into(),
        username: format!("{id}@acme.dev"),
        rule: Rule::Ask,
        code: Code::Ask,
        shared: false,
        owner: String::new(),
        last_used: 0,
        can_fill,
        wrong_password: false,
        sensitive: false,
        kept_on: String::new(),
        via: String::new(),
    }
}

fn allow(always: bool, login: &str) -> Answer {
    mac(Decision::Allow {
        always,
        login: login.into(),
    })
}

fn new_password(password: &str) -> Answer {
    mac(Decision::NewPassword {
        password: Zeroizing::new(password.into()),
        login: String::new(),
    })
}

#[test]
fn signing_in_keeps_the_request_until_done() {
    let rx = listed(request("t-done"));
    take_answer("t-done", mac(Decision::SignInMyself)).unwrap();
    assert!(matches!(
        rx.try_recv().unwrap().decision,
        Decision::SignInMyself
    ));
    assert_eq!(stage_of("t-done"), Some(SIGNING_IN));
    assert!(
        take_answer("t-done", mac(Decision::Deny)).is_err(),
        "too late to deny"
    );
    take_answer("t-done", mac(Decision::Done)).unwrap();
    assert!(matches!(rx.try_recv().unwrap().decision, Decision::Done));
    assert_eq!(stage_of("t-done"), None);
}

#[test]
fn deny_takes_it_off_the_list_and_done_needs_signing_in_first() {
    let rx = listed(request("t-deny"));
    assert!(take_answer("t-deny", mac(Decision::Done)).is_err());
    take_answer("t-deny", mac(Decision::Deny)).unwrap();
    assert!(matches!(rx.try_recv().unwrap().decision, Decision::Deny));
    assert_eq!(stage_of("t-deny"), None);
    assert!(take_answer("t-deny", mac(Decision::Deny)).is_err(), "gone");
}

#[test]
fn allow_needs_a_login_lpm_can_type_and_moves_on_to_filling() {
    let allow = |always| allow(always, "");
    let _none = listed(request("t-none"));
    assert!(take_answer("t-none", allow(false)).is_err(), "no login");
    let _failed = listed(with_login("t-failed", false));
    assert!(take_answer("t-failed", allow(false)).is_err(), "it failed");
    let rx = listed(with_login("t-allow", true));
    take_answer("t-allow", allow(true)).unwrap();
    assert!(matches!(
        rx.try_recv().unwrap().decision,
        Decision::Allow { always: true, .. }
    ));
    assert_eq!(stage_of("t-allow"), Some(FILLING));
    assert!(take_answer("t-allow", allow(false)).is_err(), "once");
}

#[test]
fn a_code_is_taken_only_while_the_site_asks_for_one() {
    let mut req = with_login("t-code", true);
    req.stage = CODE;
    let rx = listed(req);
    let code = |c: &str| mac(Decision::Code(Zeroizing::new(c.into())));
    assert!(take_answer("t-code", code("")).is_err(), "empty");
    take_answer("t-code", code("482913")).unwrap();
    assert!(matches!(rx.try_recv().unwrap().decision, Decision::Code(c) if c.as_str() == "482913"));
    assert_eq!(stage_of("t-code"), Some(FILLING));
    assert!(
        take_answer("t-code", code("482913")).is_err(),
        "filling now"
    );
}

#[test]
fn a_sign_in_to_approve_can_be_cancelled_or_taken_over_but_not_answered_with_a_code() {
    let mut req = with_login("t-approve", true);
    req.stage = APPROVING;
    let rx = listed(req.clone());
    let code = mac(Decision::Code(Zeroizing::new("482913".into())));
    assert!(take_answer("t-approve", code).is_err(), "no code to type");
    assert!(
        take_answer("t-approve", mac(Decision::Done)).is_err(),
        "not theirs yet"
    );
    take_answer("t-approve", mac(Decision::SignInMyself)).unwrap();
    assert!(matches!(
        rx.try_recv().unwrap().decision,
        Decision::SignInMyself
    ));
    assert_eq!(stage_of("t-approve"), Some(SIGNING_IN));

    req.id = "t-approve-cancel".into();
    let rx = listed(req);
    take_answer("t-approve-cancel", mac(Decision::Cancel)).unwrap();
    assert!(matches!(rx.try_recv().unwrap().decision, Decision::Cancel));
    assert_eq!(stage_of("t-approve-cancel"), None);
}

#[test]
fn cancel_stops_lpm_typing_until_its_too_late() {
    let stop = Stop::default();
    let rx = listed_with(with_login("t-stop", true), Some(stop.clone()));
    take_answer("t-stop", allow(false, "")).unwrap();
    assert!(shown("t-stop").can_cancel);
    take_answer("t-stop", mac(Decision::Cancel)).unwrap();
    assert!(stop.stopped());
    assert!(matches!(
        rx.try_recv().unwrap().decision,
        Decision::Allow { .. }
    ));
    assert!(matches!(rx.try_recv().unwrap().decision, Decision::Cancel));
    assert_eq!(stage_of("t-stop"), None);
    assert_eq!(past_cancel("t-stop"), None, "the sign-in ends there");
}

#[test]
fn a_cancel_after_the_sign_in_went_through_is_refused() {
    let stop = Stop::default();
    let _rx = listed_with(with_login("t-late", true), Some(stop.clone()));
    take_answer("t-late", allow(false, "")).unwrap();
    assert_eq!(past_cancel("t-late"), Some(true));
    assert!(!shown("t-late").can_cancel);
    assert!(take_answer("t-late", mac(Decision::Cancel)).is_err());
    assert!(!stop.stopped());
    assert_eq!(past_cancel("t-late"), Some(false), "said once");
}

#[test]
fn a_cancel_and_the_end_of_a_sign_in_never_both_win() {
    for i in 0..200 {
        let id = format!("t-race-{i}");
        let stop = Stop::default();
        let _rx = listed_with(with_login(&id, true), Some(stop.clone()));
        take_answer(&id, allow(false, "")).unwrap();
        let other = id.clone();
        let cancel = std::thread::spawn(move || take_answer(&other, mac(Decision::Cancel)).is_ok());
        let committed = past_cancel(&id).is_some();
        let cancelled = cancel.join().unwrap();
        assert_ne!(committed, cancelled);
        assert_eq!(cancelled, stop.stopped());
        list().retain(|p| p.req.id != id);
    }
}

#[test]
fn a_fill_nothing_can_stop_offers_no_cancel() {
    let _rx = listed(with_login("t-old", true));
    take_answer("t-old", allow(false, "")).unwrap();
    assert!(!shown("t-old").can_cancel);
    assert!(take_answer("t-old", mac(Decision::Cancel)).is_err());
    assert_eq!(stage_of("t-old"), Some(FILLING));
}

#[test]
fn show_leaves_the_person_signing_in_however_often_its_pressed() {
    let rx = listed(request("t-show"));
    assert!(
        take_answer("t-show", mac(Decision::Show)).is_err(),
        "no browser open yet"
    );
    take_answer("t-show", mac(Decision::SignInMyself)).unwrap();
    for _ in 0..20 {
        take_answer("t-show", mac(Decision::Show)).unwrap();
    }
    assert_eq!(stage_of("t-show"), Some(SIGNING_IN));
    take_answer("t-show", mac(Decision::Done)).unwrap();
    assert!(matches!(
        rx.try_iter().last().unwrap().decision,
        Decision::Done
    ));
}

#[test]
fn a_new_code_clears_what_the_card_said_of_the_last() {
    let mut req = with_login("t-again", true);
    (req.stage, req.refused_codes) = (CODE, 1);
    req.note = "linear.app didn’t take that code. Type the newest one to try again.".into();
    let (_, line) = notice_words(&req);
    assert_eq!(
        line,
        "Codex in storefront is signing in: linear.app didn’t take that code. Type the newest one to try again"
    );
    let _rx = listed_with(req, Some(Stop::default()));
    take_answer(
        "t-again",
        mac(Decision::Code(Zeroizing::new("482913".into()))),
    )
    .unwrap();
    let now = shown("t-again");
    assert_eq!(
        (now.stage, now.note.as_str(), now.can_cancel),
        (FILLING, "", true)
    );
}

#[test]
fn the_notice_names_the_site_the_agent_and_why() {
    let (title, line) = notice_words(&request("t-words"));
    assert_eq!(title, "Sign-in needed · console.acme.dev");
    assert_eq!(line, "Codex in storefront: “Publish the 2.4 release notes”");
    let mut quiet = request("t-words");
    quiet.agent.clear();
    quiet.reason.clear();
    assert_eq!(
        notice_words(&quiet).1,
        "An agent in storefront needs you to sign in"
    );
    quiet.stage = CODE;
    assert_eq!(
        notice_words(&quiet),
        (
            "Sign-in code needed · console.acme.dev".into(),
            "An agent in storefront is signing in: type the code console.acme.dev asks for".into()
        )
    );
    quiet.stage = APPROVING;
    assert_eq!(
        notice_words(&quiet),
        (
            "Approve the sign-in · console.acme.dev".into(),
            "An agent in storefront is signing in: console.acme.dev waits for you to approve it"
                .into()
        )
    );
}

#[test]
fn a_request_ended_where_it_was_asked_leaves_the_list_as_cancelled_there() {
    let rx = listed(request("t-ended"));
    assert!(ended("t-ended"));
    let answer = rx.try_recv().unwrap();
    assert!(matches!(answer.decision, Decision::Cancel));
    assert_eq!(answer.from, From::Asker);
    assert_eq!(stage_of("t-ended"), None);
    assert!(!ended("t-ended"), "already gone");
}

#[test]
fn a_paired_servers_notice_names_the_server() {
    let mut req = request("t-server");
    req.machine = "build-box".into();
    let (_, line) = notice_words(&req);
    assert!(
        line.starts_with("Codex in storefront on build-box"),
        "{line}"
    );
}

fn found(owner: &str, shared: bool, saved_by: &str) -> crate::logins::Found {
    crate::logins::Found {
        login: crate::logins::Login {
            id: "l".into(),
            site: "console.acme.dev".into(),
            asks: vec![],
            username: "dev".into(),
            rule: Rule::Ask,
            code: Code::None,
            owner: saved_by.into(),
            with: vec![owner.into()],
            saved: 0,
            item: String::new(),
        },
        shared,
        owner: owner.into(),
    }
}

#[test]
fn a_login_another_project_shared_is_named_shared_and_isnt_its_to_change() {
    let theirs = found("docs", true, "shop");
    assert!(!theirs.mine());
    assert!(LoginCard::of(&theirs, "console.acme.dev", 0).shared);
    for own in [found("shop", true, "shop"), found("shop", false, "")] {
        assert!(own.mine());
        assert!(!LoginCard::of(&own, "console.acme.dev", 0).shared);
    }
}

#[test]
fn waiting_stops_once_whoever_asked_has_gone() {
    let (tx, rx) = channel();
    let tick = Duration::from_millis(20);
    let mut asked = 0;
    let gone = answer_while(&rx, Duration::from_secs(60), tick, || {
        asked += 1;
        asked < 3
    });
    assert!(gone.is_none());
    assert_eq!(asked, 3, "asked each tick until they'd gone");

    tx.send(mac(Decision::Deny)).unwrap();
    let answered = answer_while(&rx, Duration::from_secs(60), tick, || true);
    assert!(matches!(answered.map(|a| a.decision), Some(Decision::Deny)));

    let timed_out = answer_while(&rx, Duration::from_millis(50), tick, || true);
    assert!(timed_out.is_none(), "nobody answered in time");
}

#[test]
fn allow_signs_in_with_the_account_picked_on_the_card() {
    let mut req = with_login("t-pick", true);
    let mut qa = card("qa", true);
    qa.rule = Rule::TouchId;
    let mut mine = card("mine", false);
    mine.rule = Rule::Myself;
    req.accounts = vec![card("dev", true), qa, mine];
    let rx = listed(req);
    for unknown in ["gone", "mine"] {
        assert!(take_answer("t-pick", allow(false, unknown)).is_err());
    }
    take_answer("t-pick", allow(false, "qa")).unwrap();
    assert!(matches!(
        rx.try_recv().unwrap().decision,
        Decision::Allow { login, .. } if login == "qa"
    ));
    let now = shown("t-pick");
    assert_eq!(now.stage, FILLING);
    assert_eq!(now.login.unwrap().id, "qa");
}

#[test]
fn a_new_password_is_taken_only_after_the_site_refused_the_old_one() {
    let mut req = with_login("t-password", true);
    let rx = listed(req.clone());
    assert!(take_answer("t-password", new_password("n3w")).is_err());
    assert!(ended("t-password"));
    drop(rx);

    req.accounts = vec![card("dev", true), card("qa", true)];
    req.tried(true);
    assert!(req.accounts[0].wrong_password && !req.accounts[1].wrong_password);
    let rx = listed(req);
    assert!(take_answer("t-password", allow(false, "")).is_err());
    assert!(take_answer("t-password", new_password("")).is_err());
    take_answer("t-password", new_password("n3w")).unwrap();
    assert!(matches!(
        rx.try_recv().unwrap().decision,
        Decision::NewPassword { password, .. } if password.as_str() == "n3w"
    ));
    assert_eq!(stage_of("t-password"), Some(FILLING));
}

#[test]
fn my_chrome_is_for_a_site_that_turned_the_agent_browser_away() {
    let mut req = with_login("t-chrome", false);
    let rx = listed(req.clone());
    assert!(take_answer("t-chrome", mac(Decision::MyChrome)).is_err());
    assert!(ended("t-chrome"));
    drop(rx);

    req.turned_away = true;
    let rx = listed(req);
    take_answer("t-chrome", mac(Decision::SettingUpChrome)).unwrap();
    assert_eq!(stage_of("t-chrome"), Some(ASKING), "it keeps waiting");
    take_answer("t-chrome", mac(Decision::MyChrome)).unwrap();
    assert_eq!(stage_of("t-chrome"), Some(SIGNING_IN));
    assert_eq!(rx.try_iter().count(), 2);
}

#[test]
fn never_ends_a_request_as_deny_does() {
    let rx = listed(request("t-never"));
    take_answer("t-never", mac(Decision::Never)).unwrap();
    assert!(matches!(rx.try_recv().unwrap().decision, Decision::Never));
    assert_eq!(stage_of("t-never"), None);
}

#[test]
fn a_choice_reads_as_the_card_and_older_phones_send_it() {
    let choice = |json| {
        serde_json::from_value::<Choice>(json)
            .unwrap()
            .into_decision()
    };
    assert!(matches!(
        choice(serde_json::json!({ "decision": "allow", "always": true })),
        Decision::Allow { always: true, login } if login.is_empty()
    ));
    assert!(matches!(
        choice(serde_json::json!({ "decision": "password", "password": " n3w ", "login": "dev" })),
        Decision::NewPassword { password, login } if password.as_str() == " n3w " && login == "dev"
    ));
    assert!(matches!(
        choice(serde_json::json!({ "decision": "never" })),
        Decision::Never
    ));
    assert!(matches!(
        choice(serde_json::json!({ "decision": "something newer" })),
        Decision::Deny
    ));
}
