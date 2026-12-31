//! Entries from before a reader's list: kept current once it says it holds them,
//! and paged back to as the list would have them.
use super::*;
use crate::agent_checkpoint_store::tests::turn;
use crate::agent_conversation_kept::Kept;
use std::path::PathBuf;

const LONG_AGO: &str = "2026-01-01T00:00:00Z";
const LATER: &str = "2099-01-01T00:00:00Z";
/// Turns saved in these tests are dated by this: the checkpoint store lets go of
/// week-old ones whenever another test saves one of its own.
const LATER_MS: i64 = 4_070_908_800_000;

struct Chat {
    _dir: tempfile::TempDir,
    path: PathBuf,
    session: AgentSession,
}

impl Chat {
    fn new(session: &str) -> Self {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("s.jsonl");
        std::fs::write(&path, "").unwrap();
        Self {
            _dir: dir,
            path,
            session: AgentSession {
                provider: "claude".into(),
                session_id: session.into(),
            },
        }
    }

    fn write(&self, records: impl IntoIterator<Item = Value>) {
        let mut all = std::fs::read_to_string(&self.path).unwrap();
        for record in records {
            all.push_str(&format!("{record}\n"));
        }
        std::fs::write(&self.path, all).unwrap();
    }

    fn transcript(&self) -> Transcript {
        Transcript {
            provider: AgentProvider::Claude,
            path: self.path.clone(),
        }
    }

    /// A reader's watch, sent the newest `limit` entries.
    fn watch(&self, limit: usize) -> Feed {
        let mut feed = Feed::new("t".into(), "app".into(), limit);
        feed.session = Some(self.session.clone());
        feed.reader = Some(Reader::open(self.transcript(), limit).unwrap());
        feed.reach_rewound();
        let (frame, sent) = feed.frame().unwrap();
        assert_eq!(frame["reset"], json!(true));
        feed.sent(sent);
        feed
    }

    fn next(&self, feed: &mut Feed) -> Option<Value> {
        feed.read(Some(self.session.clone()));
        let (frame, sent) = feed.frame()?;
        feed.sent(sent);
        Some(frame)
    }

    fn page(&self, before: &str, limit: usize) -> Value {
        page_in(
            self.transcript(),
            "app",
            Some(&self.session),
            before,
            None,
            limit,
        )
        .unwrap()
    }
}

fn prompt(id: &str) -> Value {
    prompt_at(id, LONG_AGO)
}

fn prompt_at(id: &str, at: &str) -> Value {
    json!({"type": "user", "uuid": id, "timestamp": at, "message": {"content": id}})
}

fn says(id: &str) -> Value {
    json!({"type": "assistant", "uuid": id, "message": {"content": [{"type": "text", "text": id}]}})
}

fn sent_off(id: &str, at: &str) -> [Value; 2] {
    let input = json!({"description": "Audit", "prompt": "Audit it", "run_in_background": true});
    [
        json!({"type": "assistant", "uuid": format!("{id}-u"), "timestamp": at, "message": {
            "content": [{"type": "tool_use", "id": id, "name": "Agent", "input": input}],
        }}),
        json!({"type": "user", "uuid": format!("{id}-r"), "toolUseResult": {"isAsync": true, "status": "async_launched"},
            "message": {"content": [{"type": "tool_result", "tool_use_id": id, "content": "launched"}]}}),
    ]
}

fn came_back(id: &str) -> Value {
    let said = format!(
        "<task-notification>\n<task-id>a1</task-id>\n<tool-use-id>{id}</tool-use-id>\n<status>completed</status>\n<summary>Agent \"Audit\" finished</summary>\n<result>All good</result>\n</task-notification>"
    );
    json!({"type": "user", "uuid": format!("{id}-n"), "origin": {"kind": "task-notification"},
        "message": {"content": said}})
}

fn texts(from: usize, to: usize) -> impl Iterator<Item = Value> {
    (from..to).map(|n| says(&format!("m{n}")))
}

/// Too long for a few of them to be read with the end of the transcript.
fn long(n: usize) -> Value {
    let text = format!("{n} {}", "long ".repeat(4_000));
    json!({"type": "assistant", "uuid": format!("l{n}"), "message": {"content": [{"type": "text", "text": text}]}})
}

fn ids(items: &Value) -> Vec<String> {
    let id = |item: &Value| item["id"].as_str().unwrap().to_string();
    items.as_array().unwrap().iter().map(id).collect()
}

/// What a reader says of `items`, which it holds from before `before`.
fn kept(items: &[Value], before: &str) -> Kept {
    let mark = |item: &Value| item["v"].as_str().unwrap().to_string();
    Kept {
        from: items[0]["id"].as_str().unwrap().into(),
        before: before.into(),
        marks: items.iter().map(mark).collect(),
    }
}

#[test]
fn an_agent_back_while_its_reader_was_away_is_sent_again() {
    let chat = Chat::new("kept-away");
    chat.write([prompt("p")]);
    chat.write(sent_off("agent", LATER));
    chat.write(texts(0, 10));
    let mut first = Feed::new("t".into(), "app".into(), 80);
    first.session = Some(chat.session.clone());
    first.reader = Some(Reader::open(chat.transcript(), 80).unwrap());
    let (frame, _) = first.frame().unwrap();
    let held = frame["items"].as_array().unwrap().clone();
    assert_eq!(held[1]["note"], json!("in the background"));

    chat.write(texts(10, 14));
    chat.write([came_back("agent")]);
    // Opened again, the list starts at the newest few.
    let mut feed = chat.watch(8);
    let before = feed.first.clone().unwrap();
    let at = held.iter().position(|item| item["id"] == json!(before));
    feed.keep(&kept(&held[..at.unwrap()], &before));
    let frame = chat.next(&mut feed).unwrap();
    assert_eq!(frame["reset"], json!(false));
    assert_eq!(ids(&frame["items"]), ["agent"]);
    assert_eq!(frame["items"][0]["agent"]["report"], json!("All good"));
    assert!(chat.next(&mut feed).is_none());
}

#[test]
fn entries_paged_back_to_go_on_changing() {
    let chat = Chat::new("kept-paged");
    chat.write([prompt("p")]);
    chat.write(sent_off("agent", LATER));
    chat.write(texts(0, 10));
    let mut feed = chat.watch(4);
    assert_eq!(feed.first.as_deref(), Some("m6"));

    let page = chat.page("m6", 80);
    let paged = page["items"].as_array().unwrap();
    assert_eq!(ids(&page["items"])[..3], ["p", "agent", "m0"]);
    feed.keep(&kept(paged, "m6"));
    // The reader has them as they are: nothing is sent twice.
    assert!(chat.next(&mut feed).is_none());

    chat.write([came_back("agent")]);
    let frame = chat.next(&mut feed).unwrap();
    assert_eq!(frame["reset"], json!(false));
    assert_eq!(ids(&frame["items"])[0], "agent");
    assert_eq!(frame["items"][0].get("note"), None);
}

#[test]
fn a_turn_undone_loses_its_checkpoint_wherever_its_prompt_is() {
    let chat = Chat::new("kept-undone");
    let key = chat.session.key();
    chat.write([prompt_at("p", LATER)]);
    chat.write(texts(0, 10));
    let id = "kept-undone-turn";
    crate::agent_checkpoint_store::change(|records| records.push(turn(id, &key, LATER_MS - 500)));
    let mut feed = chat.watch(4);
    let page = chat.page("m6", 80);
    let paged = page["items"].as_array().unwrap();
    assert_eq!(paged[0]["checkpoint"], json!(id));
    feed.keep(&kept(paged, "m6"));
    assert!(chat.next(&mut feed).is_none());

    crate::agent_checkpoint_store::change(|records| {
        records.iter_mut().find(|r| r.id == id).unwrap().undone = true;
    });
    let frame = chat.next(&mut feed).unwrap();
    assert_eq!(ids(&frame["items"]), ["p"]);
    assert_eq!(frame["items"][0].get("checkpoint"), None);
}

#[test]
fn an_earlier_page_names_the_files_undone_of_a_turn_that_goes_on_after_it() {
    let chat = Chat::new("page-undone");
    let key = chat.session.key();
    chat.write([prompt_at("p", LATER)]);
    chat.write(texts(0, 4));
    chat.write([
        json!({"type": "assistant", "uuid": "edit-u", "message": {"content": [
            {"type": "tool_use", "id": "edit", "name": "Edit",
                "input": {"file_path": "/repo/src/a.ts", "old_string": "a", "new_string": "b"}},
        ]}}),
    ]);
    chat.write(texts(4, 8));
    let mut undone = turn("page-undone-turn", &key, LATER_MS - 500);
    undone.undone = true;
    undone.taken_back = vec![crate::agent_checkpoint_store::TakenBack {
        file: "src/a.ts".into(),
        path: String::new(),
    }];
    crate::agent_checkpoint_store::change(|records| records.push(undone));
    let page = chat.page("m2", 80);
    assert_eq!(ids(&page["items"]), ["p", "m0", "m1"]);
    assert_eq!(page["items"][0]["undoneFiles"], json!(["/repo/src/a.ts"]));
}

#[test]
fn a_list_that_moved_on_leaves_what_the_reader_said() {
    let chat = Chat::new("kept-moved-on");
    chat.write([prompt("p")]);
    chat.write(texts(0, 10));
    let mut feed = chat.watch(4);
    let page = chat.page("m6", 3);
    let paged = page["items"].as_array().unwrap();
    // Said of the list before this one.
    feed.keep(&kept(paged, "m5"));
    // Gone from the conversation since.
    let mut gone = kept(paged, "m6");
    gone.from = "gone".into();
    feed.keep(&gone);
    assert_eq!(feed.first.as_deref(), Some("m6"));
    assert!(chat.next(&mut feed).is_none());
}

#[test]
fn a_feed_reads_further_back_for_what_its_reader_holds() {
    let chat = Chat::new("kept-further");
    chat.write([prompt("p")]);
    chat.write((0..80).map(long));
    let mut feed = chat.watch(4);
    assert!(feed.reader.as_ref().unwrap().partial());
    let mut paged = chat.page("l76", 80)["items"].as_array().unwrap().clone();
    while paged[0]["id"] != json!("p") {
        let before = paged[0]["id"].as_str().unwrap().to_string();
        let earlier = chat.page(&before, 80);
        paged.splice(0..0, earlier["items"].as_array().unwrap().iter().cloned());
    }
    feed.keep(&kept(&paged, "l76"));
    assert_eq!(feed.back.as_deref(), Some("p"));
    assert!(chat.next(&mut feed).is_none());
}

#[test]
fn a_running_command_has_only_the_list_looked_at_again() {
    let chat = Chat::new("kept-running");
    chat.write([prompt("p")]);
    chat.write(sent_off("agent", LATER));
    chat.write(texts(0, 10));
    let runs = json!({"type": "assistant", "uuid": "run-u", "timestamp": LATER, "message": {
        "content": [{"type": "tool_use", "id": "run", "name": "Bash", "input": {"command": "make"}}],
    }});
    chat.write([runs]);
    let mut feed = chat.watch(4);
    let before = feed.first.clone().unwrap();
    let page = chat.page(&before, 80);
    feed.keep(&kept(page["items"].as_array().unwrap(), &before));
    assert!(chat.next(&mut feed).is_none());

    feed.dirty = true;
    let looked_at = feed.entries();
    assert!(looked_at.older.is_none());
    assert_eq!(looked_at.items.len(), 4);
    assert!(feed.frame().is_none());

    chat.write([came_back("agent")]);
    let frame = chat.next(&mut feed).unwrap();
    assert_eq!(frame["reset"], json!(false));
    assert_eq!(ids(&frame["items"])[0], "agent");
}

#[test]
fn a_prompt_taken_back_while_its_reader_was_away_starts_the_list_over() {
    let chat = Chat::new("kept-then-rewound");
    chat.write([prompt("p"), says("done"), prompt("q")]);
    chat.write(texts(0, 10));
    let mut feed = chat.watch(4);
    let page = chat.page("m6", 3);
    let paged = page["items"].as_array().unwrap();
    assert_eq!(ids(&page["items"]), ["m3", "m4", "m5"]);
    feed.keep(&kept(paged, "m6"));
    assert_eq!(feed.back.as_deref(), Some("m3"));
    rewound::rewound(&chat.session, "q");
    let frame = chat.next(&mut feed).unwrap();
    assert_eq!(frame["reset"], json!(true));
    assert_eq!(ids(&frame["items"]), ["p", "done"]);
    assert!(feed.back.is_none());
}

#[test]
fn an_agent_quiet_for_long_is_over_on_an_earlier_page_too() {
    let chat = Chat::new("page-quiet");
    chat.write([prompt("p")]);
    chat.write(sent_off("agent", LONG_AGO));
    chat.write(texts(0, 10));
    let page = chat.page("m0", 80);
    assert_eq!(page["items"][1]["agent"]["ended"], json!(true));
}

#[test]
fn a_long_turn_gone_back_over_leaves_a_list_that_holds_only_its_end() {
    let chat = Chat::new("kept-rewound-far");
    chat.write([prompt("p"), says("done"), prompt("q")]);
    chat.write((0..80).map(long));
    let mut feed = chat.watch(4);
    assert!(feed.reader.as_ref().unwrap().partial());
    rewound::rewound(&chat.session, "q");
    let frame = chat.next(&mut feed).unwrap();
    assert_eq!(frame["reset"], json!(true));
    assert_eq!(ids(&frame["items"]), ["p", "done"]);
}

#[test]
fn a_long_turn_asked_since_is_read_from_its_end_alone() {
    let chat = Chat::new("rewound-then-long");
    chat.write([prompt("p")]);
    rewound::rewound(&chat.session, "p");
    chat.write([
        json!({"type": "user", "uuid": "q", "timestamp": LATER, "message": {"content": "q"}}),
    ]);
    chat.write((0..80).map(long).map(|mut said| {
        said["timestamp"] = json!(LATER);
        said
    }));
    let mut feed = chat.watch(4);
    feed.reach_rewound();
    assert!(feed.reader.as_ref().unwrap().partial());
    let session = Some(&chat.session);
    let end = feed.reader.as_ref().unwrap().items();
    assert!(!rewound::may_start_inside(session, end));
    assert!(chat.next(&mut feed).is_none());
}

#[test]
fn the_end_of_a_turn_gone_back_over_stays_out_once_another_was_asked() {
    let chat = Chat::new("rewound-far-then-asked");
    chat.write([prompt("p"), says("done"), prompt("q")]);
    chat.write((0..80).map(long));
    rewound::rewound(&chat.session, "q");
    chat.write([
        json!({"type": "user", "uuid": "r", "timestamp": LATER, "message": {"content": "r"}}),
        says("answer"),
    ]);
    let feed = chat.watch(4);
    let sent = feed.sent.as_ref().unwrap();
    let list: Vec<&str> = sent.items.iter().map(|item| item.id.as_str()).collect();
    assert_eq!(list, ["p", "done", "r", "answer"]);
    let page = chat.page("done", 80);
    assert_eq!(ids(&page["items"]), ["p"]);
}

#[test]
fn a_prompt_taken_back_is_not_on_an_earlier_page() {
    let chat = Chat::new("page-taken-back");
    let asked = |id: &str, parent: Option<&str>, at: &str| json!({"type": "user", "uuid": id, "parentUuid": parent, "timestamp": at, "message": {"content": id}});
    chat.write([asked("alpha", None, LONG_AGO)]);
    rewound::rewound(&chat.session, "alpha");
    chat.write([asked("beta", Some("alpha"), LATER)]);
    chat.write([
        json!({"type": "assistant", "uuid": "done", "parentUuid": "beta",
        "message": {"content": [{"type": "text", "text": "Done."}]}}),
    ]);
    let page = chat.page("done", 80);
    assert_eq!(ids(&page["items"]), ["beta"]);
    assert_eq!(page["more"], json!(false));
}
