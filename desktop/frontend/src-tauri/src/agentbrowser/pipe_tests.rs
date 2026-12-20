use super::*;
use std::sync::mpsc::Receiver;

const WAIT: Duration = Duration::from_secs(5);

/// Chrome's end of the pipes, played by the test.
struct FakeChrome {
    hears: BufReader<PipeReader>,
    says: Option<PipeWriter>,
}

impl FakeChrome {
    fn hear(&mut self) -> Value {
        let mut message = Vec::new();
        self.hears.read_until(0, &mut message).unwrap();
        message.pop();
        serde_json::from_slice(&message).unwrap()
    }

    fn say(&mut self, message: Value) {
        let says = self.says.as_mut().unwrap();
        says.write_all(format!("{message}\0").as_bytes()).unwrap();
    }

    /// Answer the next command with `result`.
    fn answer(&mut self, result: Value) -> Value {
        let asked = self.hear();
        let mut reply = json!({ "id": asked["id"], "result": result });
        if let Some(session) = asked.get("sessionId") {
            reply["sessionId"] = session.clone();
        }
        self.say(reply);
        asked
    }
}

fn linked() -> (Arc<Link>, FakeChrome) {
    let (hears, to_chrome) = std::io::pipe().unwrap();
    let (from_chrome, says) = std::io::pipe().unwrap();
    let chrome = FakeChrome {
        hears: BufReader::new(hears),
        says: Some(says),
    };
    (Link::over(from_chrome, to_chrome), chrome)
}

/// An agent whose connection Chrome gave the session `name`.
fn agent(link: &Arc<Link>, chrome: &mut FakeChrome, name: &str) -> (Arc<Client>, Receiver<Frame>) {
    let (out, heard) = mpsc::channel();
    let joining = link.clone();
    let joined = std::thread::spawn(move || joining.join(None, out).unwrap());
    let asked = chrome.answer(json!({ "sessionId": name }));
    assert_eq!(asked["method"], "Target.attachToBrowserTarget");
    (joined.join().unwrap(), heard)
}

fn next(heard: &Receiver<Frame>) -> Value {
    match heard.recv_timeout(WAIT).expect("a message") {
        Frame::Text(text) => serde_json::from_str(&text).unwrap(),
        Frame::Close => json!("closed"),
    }
}

fn quiet(heard: &Receiver<Frame>) -> bool {
    heard.recv_timeout(Duration::from_millis(100)).is_err()
}

#[test]
fn each_agent_gets_its_own_answers_under_its_own_ids() {
    let (link, mut chrome) = linked();
    let (one, one_hears) = agent(&link, &mut chrome, "S1");
    let (two, two_hears) = agent(&link, &mut chrome, "S2");

    link.forward(&one, r#"{"id":1,"method":"A.one","params":{"x":1}}"#);
    link.forward(&two, r#"{"id":1,"method":"A.two"}"#);
    let (first, second) = (chrome.hear(), chrome.hear());
    assert_eq!(
        (&first["sessionId"], &first["params"]["x"]),
        (&json!("S1"), &json!(1))
    );
    assert_eq!(second["sessionId"], "S2");
    assert_ne!(first["id"], second["id"]);

    chrome.say(json!({ "id": second["id"], "result": { "for": "two" }, "sessionId": "S2" }));
    chrome.say(
        json!({ "id": first["id"], "error": { "code": 1, "message": "no" }, "sessionId": "S1" }),
    );
    assert_eq!(
        next(&two_hears),
        json!({ "id": 1, "result": { "for": "two" } })
    );
    assert_eq!(
        next(&one_hears),
        json!({ "id": 1, "error": { "code": 1, "message": "no" } })
    );
}

#[test]
fn events_reach_only_the_agent_whose_page_they_came_from() {
    let (link, mut chrome) = linked();
    let (_one, one_hears) = agent(&link, &mut chrome, "S1");
    let (_two, two_hears) = agent(&link, &mut chrome, "S2");

    chrome.say(json!({ "method": "Target.attachedToTarget", "params": { "sessionId": "P1", "targetInfo": {} }, "sessionId": "S1" }));
    assert_eq!(
        next(&one_hears),
        json!({ "method": "Target.attachedToTarget", "params": { "sessionId": "P1", "targetInfo": {} } }),
        "the agent isn't told of the session its connection is"
    );
    let event = json!({ "method": "Page.loadEventFired", "params": {}, "sessionId": "P1" });
    chrome.say(event.clone());
    assert_eq!(next(&one_hears), event);
    assert!(quiet(&two_hears));

    chrome.say(json!({ "method": "Target.detachedFromTarget", "params": { "sessionId": "P1" }, "sessionId": "S1" }));
    next(&one_hears);
    chrome.say(event);
    assert!(quiet(&one_hears), "a page let go of is heard no more");
}

#[test]
fn an_agent_cant_command_another_agents_session() {
    let (link, mut chrome) = linked();
    let (_one, _) = agent(&link, &mut chrome, "S1");
    let (two, two_hears) = agent(&link, &mut chrome, "S2");
    chrome.say(json!({ "method": "Target.attachedToTarget", "params": { "sessionId": "P1" }, "sessionId": "S1" }));

    for session in ["P1", "S1", "S2", "nobody"] {
        let ask = json!({ "id": 7, "method": "Runtime.evaluate", "sessionId": session });
        link.forward(&two, &ask.to_string());
        assert_eq!(next(&two_hears)["error"]["code"], -32001, "{session}");
    }
    link.forward(&two, r#"{"id":8,"method":"Mine.now"}"#);
    assert_eq!(
        chrome.hear()["method"],
        "Mine.now",
        "nothing else got through"
    );
}

#[test]
fn an_agent_leaving_ends_its_session_and_nobody_elses() {
    let (link, mut chrome) = linked();
    let (one, one_hears) = agent(&link, &mut chrome, "S1");
    let (_two, two_hears) = agent(&link, &mut chrome, "S2");
    link.leave(&one);
    let asked = chrome.hear();
    assert_eq!(asked["method"], "Target.detachFromTarget");
    assert_eq!(asked["params"]["sessionId"], "S1");

    chrome.say(json!({ "method": "X.y", "params": {}, "sessionId": "S1" }));
    chrome.say(json!({ "method": "X.y", "params": {}, "sessionId": "S2" }));
    assert_eq!(next(&two_hears)["method"], "X.y");
    assert!(quiet(&one_hears));
}

#[test]
fn everyone_hears_that_chrome_closed() {
    let (link, mut chrome) = linked();
    let (one, one_hears) = agent(&link, &mut chrome, "S1");
    chrome.says = None;
    assert_eq!(next(&one_hears), "closed");
    assert!(link.call("Browser.getVersion", json!({}), WAIT).is_err());
    link.forward(&one, r#"{"id":1,"method":"A.b"}"#);
    assert_eq!(next(&one_hears), "closed");
}
