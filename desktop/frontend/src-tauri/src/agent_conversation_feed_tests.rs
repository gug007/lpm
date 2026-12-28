use super::*;
use crate::agent_conversation::Body;
use crate::agent_screen_mode::Mode;

fn item(id: &str, text: &str) -> Item {
    Item {
        id: id.into(),
        at: None,
        body: Body::Text {
            text: text.into(),
            media: Vec::new(),
        },
    }
}

fn session(id: &str) -> Option<AgentSession> {
    Some(AgentSession {
        provider: "claude".into(),
        session_id: id.into(),
    })
}

fn sent(id: &str, items: &[Item]) -> Sent {
    Sent {
        older: Arc::default(),
        session: session(id),
        items: std::sync::Arc::new(items.to_vec()),
        error: None,
        usage: None,
        held: None,
        mode: None,
        pins: None,
        videos: None,
        agent_videos: Vec::new(),
    }
}

fn ids(items: &[Item]) -> Vec<&str> {
    items.iter().map(|item| item.id.as_str()).collect()
}

#[test]
fn only_changed_and_new_entries_are_sent() {
    let before = sent("s", &[item("a", "1"), item("b", "running")]);
    let now = sent("s", &[item("a", "1"), item("b", "done"), item("c", "3")]);
    assert_eq!(ids(&changes(&before, &now).unwrap()), ["b", "c"]);
    assert!(changes(&now, &now).unwrap().is_empty());
}

#[test]
fn a_list_that_is_not_the_same_one_further_on_is_sent_again() {
    let before = sent("s", &[item("a", "1"), item("b", "2")]);
    assert!(changes(&before, &sent("other", &[item("a", "1"), item("b", "2")])).is_none());
    assert!(changes(&before, &sent("s", &[item("a", "1")])).is_none());
    assert!(changes(&before, &sent("s", &[item("a", "1"), item("x", "2")])).is_none());
    assert!(changes(&sent("s", &[]), &before).is_none());
}

#[test]
fn the_newest_entries_fit_the_limit_and_the_budget() {
    let items = [item("a", "1"), item("b", "2"), item("c", "3")];
    assert_eq!(newest(&items, 2, 1 << 20), 1);
    assert_eq!(newest(&items, 10, 1 << 20), 0);
    assert_eq!(newest(&items, 10, 1), 2);
    assert_eq!(newest(&[], 10, 1), 0);
}

#[test]
fn a_page_goes_back_to_an_entry_and_a_few_before_it() {
    let items: Vec<Item> = (0..300).map(|i| item(&format!("m{i}"), "words")).collect();
    let limit = back_to(&items, "m100").unwrap();
    assert_eq!(newest(&items, limit, 1 << 20), 100 - BEFORE_UNTIL);
    let limit = back_to(&items, "m3").unwrap();
    assert_eq!(newest(&items, limit, 1 << 20), 0);
    // What doesn't fit in one answer is asked for again from where this one starts.
    assert!(newest(&items, limit, 1 << 10) > 3);
    assert_eq!(back_to(&items, "gone"), None);
}

#[test]
fn a_terminal_without_a_session_has_an_empty_conversation() {
    let mut feed = Feed::new("t".into(), "app".into(), 10);
    feed.read(None);
    let (frame, now) = feed.frame().unwrap();
    assert_eq!(
        frame,
        json!({ "t": "conversation", "id": "t", "project": "app", "ok": true,
            "reset": true, "items": [], "more": false })
    );
    feed.sent(now);
    feed.read(None);
    assert!(feed.frame().is_none());
}

#[test]
fn the_list_keeps_its_start_as_it_grows() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("s.jsonl");
    let prompt = |id: &str| {
        format!(
            "{}\n",
            json!({"type": "user", "uuid": id, "message": {"content": id}})
        )
    };
    std::fs::write(&path, [prompt("a"), prompt("b"), prompt("c")].concat()).unwrap();
    let mut feed = Feed::new("t".into(), "app".into(), 2);
    feed.session = session("s");
    let transcript = crate::agent_conversation::Transcript {
        provider: crate::agent_session_titles::AgentProvider::Claude,
        path: path.clone(),
    };
    feed.reader = Some(Reader::open(transcript, 2).unwrap());
    let (frame, now) = feed.frame().unwrap();
    assert_eq!(ids(&now.items), ["b", "c"]);
    assert_eq!(frame["more"], json!(true));
    feed.sent(now);

    let all = [prompt("a"), prompt("b"), prompt("c"), prompt("d")].concat();
    std::fs::write(&path, all).unwrap();
    feed.read(session("s"));
    let (frame, now) = feed.frame().unwrap();
    assert_eq!(ids(&now.items), ["b", "c", "d"]);
    assert_eq!(frame["reset"], json!(false));
    assert_eq!(frame["items"].as_array().unwrap().len(), 1);
}

#[test]
fn a_list_sent_again_holds_the_newest_entries() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("s.jsonl");
    let said = |id: &str, parent: Option<&str>| {
        let record =
            json!({"type": "user", "uuid": id, "parentUuid": parent, "message": {"content": id}});
        format!("{record}\n")
    };
    let all = [said("a", None), said("b", Some("a")), said("c", Some("b"))].concat();
    std::fs::write(&path, &all).unwrap();
    let mut feed = Feed::new("t".into(), "app".into(), 2);
    feed.session = session("s");
    feed.first = Some("a".into());
    let transcript = crate::agent_conversation::Transcript {
        provider: crate::agent_session_titles::AgentProvider::Claude,
        path: path.clone(),
    };
    feed.reader = Some(Reader::open(transcript, 9).unwrap());
    let (_, now) = feed.frame().unwrap();
    assert_eq!(ids(&now.items), ["b", "c"]);
    feed.sent(now);
    std::fs::write(&path, [all, said("d", Some("b"))].concat()).unwrap();
    feed.read(session("s"));
    let (frame, now) = feed.frame().unwrap();
    assert_eq!(frame["reset"], json!(true));
    assert_eq!(ids(&now.items), ["b", "d"]);
    assert_eq!(frame["more"], json!(true));
}

#[test]
fn a_rewound_conversation_stops_short_of_its_prompt() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("s.jsonl");
    let prompt = |id: &str| {
        format!(
            "{}\n",
            json!({"type": "user", "uuid": id, "message": {"content": id}})
        )
    };
    std::fs::write(&path, [prompt("a"), prompt("b"), prompt("c")].concat()).unwrap();
    let mut feed = Feed::new("t".into(), "app".into(), 9);
    feed.session = session("rewound");
    let transcript = crate::agent_conversation::Transcript {
        provider: crate::agent_session_titles::AgentProvider::Claude,
        path,
    };
    feed.reader = Some(Reader::open(transcript, 9).unwrap());
    let (_, now) = feed.frame().unwrap();
    feed.sent(now);
    rewound::rewound(&session("rewound").unwrap(), "b");
    feed.read(session("rewound"));
    let (frame, now) = feed.frame().unwrap();
    assert_eq!(ids(&now.items), ["a"]);
    assert_eq!(frame["reset"], json!(true));
    feed.sent(now);
    rewound::rewound(&session("rewound").unwrap(), "gone");
    feed.read(session("rewound"));
    assert!(feed.frame().is_none());
}

#[test]
fn prompts_handed_back_stay_away_once_the_conversation_goes_on_from_them() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("s.jsonl");
    let prompt = |id: &str, parent: Option<&str>, at: &str| {
        let record = json!({"type": "user", "uuid": id, "parentUuid": parent, "timestamp": at, "message": {"content": id}});
        format!("{record}\n")
    };
    let long_ago = "2026-01-01T00:00:00Z";
    let later = "2099-01-01T00:00:00Z";
    std::fs::write(
        &path,
        [
            prompt("a", None, long_ago),
            prompt("b", Some("a"), long_ago),
        ]
        .concat(),
    )
    .unwrap();
    let mut feed = Feed::new("t".into(), "app".into(), 9);
    feed.session = session("handed back");
    let transcript = crate::agent_conversation::Transcript {
        provider: crate::agent_session_titles::AgentProvider::Claude,
        path: path.clone(),
    };
    feed.reader = Some(Reader::open(transcript, 9).unwrap());
    rewound::rewound(&session("handed back").unwrap(), "b");
    feed.read(session("handed back"));
    let (_, now) = feed.frame().unwrap();
    assert_eq!(ids(&now.items), ["a"]);
    feed.sent(now);

    // Claude can make the prompt sent next a child of the one it handed back.
    let add = |record: String| {
        let all = std::fs::read_to_string(&path).unwrap();
        std::fs::write(&path, [all, record].concat()).unwrap();
    };
    add(prompt("c", Some("b"), later));
    feed.read(session("handed back"));
    let (_, now) = feed.frame().unwrap();
    assert_eq!(ids(&now.items), ["a", "c"]);
    feed.sent(now);

    rewound::rewound(&session("handed back").unwrap(), "c");
    add(prompt("d", Some("c"), later));
    feed.read(session("handed back"));
    assert_eq!(ids(&feed.frame().unwrap().1.items), ["a", "d"]);
}

#[test]
fn a_fork_that_saved_nothing_shows_what_it_branched_from() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("parent.jsonl");
    let said = |id: &str, at: &str| {
        let record =
            json!({"type": "user", "uuid": id, "timestamp": at, "message": {"content": id}});
        format!("{record}\n")
    };
    let before = [
        said("a", "2026-12-03T06:42:00Z"),
        said("b", "2026-12-03T06:43:00Z"),
    ]
    .concat();
    std::fs::write(&path, [before, said("c", "2026-12-03T06:50:00Z")].concat()).unwrap();
    let mut feed = Feed::new("t".into(), "app".into(), 9);
    feed.session = session("fork");
    let transcript = crate::agent_conversation::Transcript {
        provider: crate::agent_session_titles::AgentProvider::Claude,
        path,
    };
    feed.reader = Some(Reader::open(transcript, 9).unwrap());
    feed.until = Some(1_796_280_300_000);
    let (_, now) = feed.frame().unwrap();
    assert_eq!(ids(&now.items), ["a", "b"]);
}

#[test]
fn the_context_meter_goes_out_with_the_list_and_on_its_own() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("s.jsonl");
    let records = [
        json!({"type": "user", "uuid": "a", "message": {"content": "Fix it"}}),
        json!({"type": "assistant", "uuid": "b", "message": {
            "id": "m", "model": "claude-fable-5-2", "content": [{"type": "text", "text": "Done."}],
            "usage": {"input_tokens": 10, "cache_read_input_tokens": 59_990, "output_tokens": 0},
        }}),
    ];
    let lines: String = records.iter().map(|r| format!("{r}\n")).collect();
    std::fs::write(&path, lines).unwrap();
    let id = "feed-meter-session";
    let mut feed = Feed::new("t".into(), "app".into(), 9);
    feed.session = session(id);
    let transcript = crate::agent_conversation::Transcript {
        provider: crate::agent_session_titles::AgentProvider::Claude,
        path,
    };
    feed.reader = Some(Reader::open(transcript, 9).unwrap());
    let (frame, now) = feed.frame().unwrap();
    assert_eq!(
        frame["usage"],
        json!({"used": 60_000, "window": 200_000, "left": 70})
    );
    feed.sent(now);
    assert!(feed.frame().is_none());

    crate::claude_live_model::record_statusline(&json!({
        "session_id": id, "context_window": {"remaining_percentage": 64.0}, "cost": {"total_cost_usd": 0.5},
    }));
    let (frame, now) = feed.frame().unwrap();
    assert_eq!(frame["items"], json!([]));
    assert_eq!(frame["usage"]["left"], json!(64));
    assert_eq!(frame["usage"]["cost"], json!(0.5));
    assert_eq!(ids(&now.items), ["a", "b"]);
    feed.sent(now);
    assert!(feed.frame().is_none());
}

#[test]
fn what_holds_the_agent_up_goes_out_as_it_changes() {
    let retry = |secs: u32, attempt: u32| {
        Some(Held::Retry {
            reason: "500 Server error".into(),
            secs,
            attempt,
            of: 10,
        })
    };
    let mut feed = Feed::new("t".into(), "shop".into(), 10);
    let mut next = |held: Option<Held>| {
        feed.hold(held);
        let (frame, sent) = feed.frame()?;
        feed.sent(sent);
        Some(frame["held"].clone())
    };
    assert_eq!(next(None), Some(Value::Null));
    assert_eq!(next(None), None);
    assert_eq!(next(retry(9, 5)).unwrap()["secs"], 9);
    // The reader counts the seconds down itself.
    assert_eq!(next(retry(4, 5)), None);
    assert_eq!(next(retry(17, 6)).unwrap()["attempt"], 6);
    assert_eq!(next(None), Some(Value::Null));
}

#[test]
fn the_mode_goes_out_as_it_changes() {
    let mut feed = Feed::new("t".into(), "shop".into(), 10);
    let mut next = |mode: Option<Mode>| {
        feed.set_mode(mode.map(|mode| ShownMode { mode, auto: false }));
        let (frame, sent) = feed.frame()?;
        feed.sent(sent);
        Some(frame["mode"]["value"].clone())
    };
    assert_eq!(next(Some(Mode::Plan)), Some(json!("plan")));
    assert_eq!(next(Some(Mode::Plan)), None);
    assert_eq!(next(Some(Mode::AcceptEdits)), Some(json!("acceptEdits")));
    assert_eq!(next(None), Some(Value::Null));
}

#[test]
fn pins_go_out_with_the_list_and_as_they_change() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("s.jsonl");
    let record = json!({"type": "user", "uuid": "a", "message": {"content": "Fix it"}});
    std::fs::write(&path, format!("{record}\n")).unwrap();
    let mut feed = Feed::new("t".into(), "app".into(), 9);
    feed.session = session("feed-pins");
    let transcript = crate::agent_conversation::Transcript {
        provider: crate::agent_session_titles::AgentProvider::Claude,
        path,
    };
    feed.reader = Some(Reader::open(transcript, 9).unwrap());
    let (frame, now) = feed.frame().unwrap();
    assert_eq!(frame["pins"], json!([]));
    feed.sent(now);
    assert!(feed.frame().is_none());

    let pinned = session("feed-pins").unwrap();
    pins::pin(&pinned, "a", Some(1), "Fix it").unwrap();
    let (frame, now) = feed.frame().unwrap();
    assert_eq!(frame["items"], json!([]));
    assert_eq!(
        frame["pins"],
        json!([{ "id": "a", "at": 1, "label": "Fix it" }])
    );
    feed.sent(now);
    assert!(feed.frame().is_none());

    // With something else to read too, they go out in the same frame.
    pins::unpin(&pinned, "a").unwrap();
    feed.dirty = true;
    let (frame, now) = feed.frame().unwrap();
    assert_eq!(frame["reset"], json!(false));
    assert_eq!(frame["pins"], json!([]));
    feed.sent(now);
    feed.dirty = true;
    assert!(feed.frame().is_none());
}

#[test]
fn the_videos_its_agent_makes_go_out_as_they_move_on() {
    use crate::videomaking::{chat::ChatVideo, Stage};
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("s.jsonl");
    let record = json!({"type": "user", "uuid": "a", "message": {"content": "Fix it"}});
    std::fs::write(&path, format!("{record}\n")).unwrap();
    let video = |step| ChatVideo {
        id: "/v/tour".into(),
        title: "Tour".into(),
        stage: Stage::Making,
        step,
        started_at: 1,
        run_at: 2,
        now: None,
        quality: None,
        still: None,
        error: None,
        media: None,
    };
    let mut feed = Feed::new("t".into(), "app".into(), 9);
    feed.session = session("feed-films");
    let transcript = crate::agent_conversation::Transcript {
        provider: crate::agent_session_titles::AgentProvider::Claude,
        path,
    };
    feed.reader = Some(Reader::open(transcript, 9).unwrap());
    let (frame, now) = feed.frame().unwrap();
    assert_eq!(frame.get("agentVideos"), None);
    feed.sent(now);

    feed.film(vec![video(0)]);
    let (frame, now) = feed.frame().unwrap();
    assert_eq!(
        frame["agentVideos"],
        json!([{ "id": "/v/tour", "title": "Tour", "stage": "making", "step": 0, "startedAt": 1, "runAt": 2 }])
    );
    assert_eq!((&frame["reset"], &frame["items"]), (&json!(false), &json!([])));
    feed.sent(now);
    assert!(feed.frame().is_none());

    // With something else to read too, they go out in the same frame.
    feed.dirty = true;
    feed.film(vec![video(1)]);
    let (frame, now) = feed.frame().unwrap();
    assert_eq!(frame["agentVideos"][0]["step"], json!(1));
    feed.sent(now);

    // The last one gone is said too.
    feed.film(Vec::new());
    let (frame, now) = feed.frame().unwrap();
    assert_eq!(frame["agentVideos"], json!([]));
    feed.sent(now);
    assert!(feed.frame().is_none());
}
