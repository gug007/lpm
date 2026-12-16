use super::*;

fn wait() -> Wait {
    Wait {
        device: "tw-phone".into(),
        project: "web".into(),
        terminal: "web-1".into(),
        run: "1-0".into(),
        name: "npm test".into(),
        ..Default::default()
    }
}

fn news(tab: bool) -> News {
    News {
        title: "Web".into(),
        body: "npm test succeeded after 5s.".into(),
        ts: 9,
        tab,
    }
}

#[test]
fn the_push_opens_the_tab_while_there_is_one() {
    let v: Value = serde_json::from_str(&push_payload("srv", &wait(), &news(true))).unwrap();
    assert_eq!(v["target"], "tellWhen");
    assert_eq!(v["serverId"], "srv");
    assert_eq!(v["project"], "web");
    assert_eq!(v["terminalId"], "web-1");
    assert_eq!(v["title"], "Web");
    assert_eq!(v["body"], "npm test succeeded after 5s.");
    assert_eq!(v["key"], "tellWhen:web-1");
    let v: Value = serde_json::from_str(&push_payload("srv", &wait(), &news(false))).unwrap();
    assert!(v.get("terminalId").is_none());
}

#[test]
fn frames_name_the_command_or_the_action() {
    let f = news_frame(&wait(), &news(true));
    assert_eq!(f["t"], "tellWhenDone");
    assert_eq!(f["terminal"], "web-1");
    assert!(f.get("runId").is_none());
    let action = Wait {
        terminal: String::new(),
        run_id: "r-1".into(),
        ..wait()
    };
    let f = news_frame(&action, &news(false));
    assert_eq!(f["runId"], "r-1");
    assert!(f.get("terminal").is_none());
}

#[test]
fn the_answer_says_when_it_was_already_over() {
    let armed = answer("web-1", "", Ok(None));
    assert_eq!(
        armed,
        json!({ "t": "tellWhen", "ok": true, "terminal": "web-1" })
    );
    let over = answer("", "r-1", Ok(Some(news(true))));
    assert_eq!(over["over"], true);
    assert_eq!(over["body"], "npm test succeeded after 5s.");
    assert_eq!(over["runId"], "r-1");
    let gone = answer("web-1", "", Err("That command is already over.".into()));
    assert_eq!(gone["ok"], false);
    assert_eq!(gone["error"], "That command is already over.");
}

#[test]
fn a_terminal_with_nothing_running_says_so() {
    assert_eq!(
        run_frame("tw-nothing"),
        json!({ "t": "terminalRun", "id": "tw-nothing", "run": null })
    );
}

#[test]
fn a_phone_that_cant_be_reached_isnt_counted_as_told() {
    let mut w = wait();
    w.news = Some(news(true));
    let hub = RemoteHub::default();
    assert!(!tell_on_screen(&hub, &w));
    assert!(prepare(&hub, &w).is_none(), "no phone server, no push");
}
