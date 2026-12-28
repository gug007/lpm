use super::*;
use crate::agent_conversation::ToolCall;

fn snap(id: &str) -> Snap {
    Snap {
        id: id.into(),
        commit: format!("c{id}"),
        tree: format!("t{id}"),
        head: String::new(),
    }
}

pub(crate) fn turn(id: &str, session: &str, at: i64) -> Record {
    Record {
        id: id.into(),
        session: session.into(),
        key: "claude_code_s".into(),
        pane: "pane-1".into(),
        project: "proj".into(),
        dir: "/repo".into(),
        top: "/repo".into(),
        at,
        taken: at + 300,
        start: snap(&format!("{id}s")),
        end: None,
        ended: None,
        files: Some(2),
        theirs: Vec::new(),
        taken_back: Vec::new(),
        stopped: false,
        queued: false,
        undone: false,
        safety: false,
        undid: Vec::new(),
        undid_files: Vec::new(),
    }
}

fn prompt(id: &str, at: i64) -> Item {
    Item {
        id: id.into(),
        at: Some(at),
        body: Body::asked(&format!("prompt {id}"), 0),
    }
}

fn tool(id: &str, what: What, at: i64) -> Item {
    Item {
        id: id.into(),
        at: Some(at),
        body: Body::Tool(ToolCall::new(what, "Edited", "a.txt")),
    }
}

fn checkpoints(items: &[Item]) -> Vec<Option<String>> {
    items
        .iter()
        .filter_map(|item| match &item.body {
            Body::Prompt { checkpoint, .. } => Some(checkpoint.clone()),
            _ => None,
        })
        .collect()
}

fn matched_ids(turns: &[Record], items: &[Item]) -> Vec<(usize, &'static str)> {
    paired(turns, items)
        .into_iter()
        .filter(|(_, turn)| turn.offered())
        .map(|(i, turn)| (i, &*turn.id.clone().leak()))
        .collect()
}

#[test]
fn a_prompt_gets_the_turn_that_started_as_it_went_in() {
    let items = vec![prompt("p1", 10_000), tool("e1", What::Edit, 20_000)];
    let turns = vec![turn("t1", "claude/s", 9_400)];
    assert_eq!(matched_ids(&turns, &items), vec![(0, "t1")]);
}

#[test]
fn a_prompt_without_a_save_of_its_own_gets_none() {
    let items = vec![
        prompt("p1", 10_000),
        tool("e1", What::Edit, 20_000),
        prompt("p2", 30_000),
        tool("e2", What::Edit, 40_000),
    ];
    let turns = vec![turn("t1", "claude/s", 10_100)];
    assert_eq!(matched_ids(&turns, &items), vec![(0, "t1")]);
}

#[test]
fn a_save_long_before_the_prompt_is_not_its_turn() {
    let items = vec![prompt("p1", 500_000)];
    let turns = vec![turn("t1", "claude/s", 10_000)];
    assert!(matched_ids(&turns, &items).is_empty());
}

#[test]
fn a_queued_prompt_gets_the_turn_that_started_when_the_one_before_ended() {
    let items = vec![
        prompt("p1", 10_000),
        tool("e1", What::Edit, 12_000),
        prompt("p2", 15_000),
        tool("e2", What::Edit, 70_000),
    ];
    let mut queued = turn("t2", "claude/s", 60_000);
    queued.queued = true;
    let turns = vec![turn("t1", "claude/s", 10_000), queued];
    assert_eq!(matched_ids(&turns, &items), vec![(0, "t1"), (2, "t2")]);
}

#[test]
fn a_queued_prompt_taken_into_the_turn_before_is_not_offered() {
    let items = vec![
        prompt("p1", 10_000),
        prompt("p2", 15_000),
        tool("e2", What::Edit, 20_000),
    ];
    let mut queued = turn("t2", "claude/s", 60_000);
    queued.queued = true;
    queued.taken = 60_300;
    let turns = vec![turn("t1", "claude/s", 10_000), queued];
    assert_eq!(matched_ids(&turns, &items), vec![(0, "t1")]);
}

#[test]
fn a_save_finished_after_the_agent_first_acted_is_not_offered() {
    let items = vec![prompt("p1", 10_000), tool("r1", What::Run, 10_200)];
    let mut late = turn("t1", "claude/s", 10_000);
    late.taken = 10_500;
    assert!(matched_ids(&[late.clone()], &items).is_empty());
    let read = vec![prompt("p1", 10_000), tool("r1", What::Read, 10_200)];
    assert_eq!(matched_ids(&[late], &read), vec![(0, "t1")]);
}

#[test]
fn a_turn_that_changed_nothing_or_was_undone_is_not_offered() {
    let items = vec![prompt("p1", 10_000)];
    let mut nothing = turn("t1", "claude/s", 10_000);
    nothing.files = Some(0);
    assert!(matched_ids(&[nothing], &items).is_empty());
    let mut undone = turn("t1", "claude/s", 10_000);
    undone.undone = true;
    assert!(matched_ids(&[undone], &items).is_empty());
    let mut running = turn("t1", "claude/s", 10_000);
    running.files = None;
    assert!(matched_ids(&[running.clone()], &items).is_empty());
    let read = vec![prompt("p1", 10_000), tool("r1", What::Read, 11_000)];
    assert!(matched_ids(&[running.clone()], &read).is_empty());
    let edited = vec![prompt("p1", 10_000), tool("e1", What::Edit, 11_000)];
    assert_eq!(matched_ids(&[running], &edited), vec![(0, "t1")]);
}

#[test]
fn a_feed_fills_only_its_own_sessions_prompts() {
    let ours = AgentSession {
        provider: "codex".into(),
        session_id: "fill-ours".into(),
    };
    let now = crate::status::now_millis();
    change(|records| {
        records.push(turn("fill-a", "codex/fill-ours", now - 30_000));
        records.push(turn("fill-b", "codex/fill-other", now - 10_000));
    });
    let mut items = vec![prompt("p1", now - 30_000), prompt("p2", now - 10_000)];
    fill(Some(&ours), &mut items, &[]);
    assert_eq!(checkpoints(&items), vec![Some("fill-a".to_string()), None]);
}

#[test]
fn a_prompt_names_the_files_of_its_turn_undone_by_themselves() {
    let session = AgentSession {
        provider: "codex".into(),
        session_id: "fill-taken".into(),
    };
    let now = crate::status::now_millis();
    let taken = TakenBack {
        file: "src/a.ts".into(),
        path: "/work/src/a.ts".into(),
    };
    let mut some = turn("fill-some", "codex/fill-taken", now - 30_000);
    some.taken_back = vec![taken.clone()];
    let mut all = turn("fill-all", "codex/fill-taken", now - 10_000);
    all.taken_back = vec![taken];
    all.undone = true;
    change(|records| records.extend([some, all]));
    let mut items = vec![prompt("p1", now - 30_000), prompt("p2", now - 10_000)];
    fill(Some(&session), &mut items, &[]);
    assert_eq!(
        checkpoints(&items),
        vec![Some("fill-some".to_string()), None]
    );
    for item in &items {
        let Body::Prompt { undone_files, .. } = &item.body else {
            panic!("a prompt");
        };
        assert_eq!(undone_files, &["/work/src/a.ts"]);
    }
}

#[test]
fn a_prompt_names_every_file_of_a_turn_undone_whole_but_those_lpm_left() {
    let session = AgentSession {
        provider: "codex".into(),
        session_id: "fill-whole".into(),
    };
    let now = crate::status::now_millis();
    let went_back = |file: &str| TakenBack {
        file: file.into(),
        path: String::new(),
    };
    let mut whole = turn("fill-whole", "codex/fill-whole", now - 30_000);
    whole.taken_back = vec![went_back("src/a.ts"), went_back("b.ts")];
    whole.undone = true;
    change(|records| records.push(whole));
    let edit = |id: &str, path: &str, at: i64| Item {
        body: Body::Tool(ToolCall::file(What::Edit, "Edited", path)),
        ..prompt(id, at)
    };
    let mut items = vec![
        prompt("p1", now - 30_000),
        edit("e1", "/repo/src/a.ts", now - 29_000),
        edit("e2", "b.ts", now - 28_000),
        edit("e3", "b.ts", now - 27_000),
        edit("e4", "/repo/.env", now - 26_000),
        prompt("p2", now - 10_000),
        edit("e5", "src/a.ts", now - 9_000),
    ];
    let undone = |items: &[Item]| match &items[0].body {
        Body::Prompt { undone_files, .. } => undone_files.clone(),
        _ => panic!("a prompt"),
    };
    fill(Some(&session), &mut items, &[]);
    assert_eq!(undone(&items), ["/repo/src/a.ts", "b.ts"]);
    change(|records| {
        let turn = records.iter_mut().find(|r| r.id == "fill-whole").unwrap();
        turn.taken_back.clear();
        turn.undone = false;
    });
    fill(Some(&session), &mut items, &[]);
    assert!(undone(&items).is_empty());
}

#[test]
fn a_copy_noted_by_an_older_lpm_still_reads() {
    let mut old = serde_json::to_value(turn("t1", "claude/s", 10_000)).unwrap();
    old["safety"] = serde_json::json!(true);
    old["undid"] = serde_json::json!(["t0"]);
    old["undidFile"] = serde_json::json!(["t0", "a.txt"]);
    old["takenBack"] = serde_json::json!([{ "file": "a.txt", "path": "a.txt" }]);
    let read: Record = serde_json::from_value(old).unwrap();
    assert_eq!(read.undid, ["t0"]);
    assert!(read.end.is_none() && read.undid_files.is_empty());
}

#[test]
fn pruning_keeps_fifty_turns_a_session_and_a_week() {
    let now = 30 * 24 * 3600 * 1000;
    let mut records: Vec<Record> = (0..55)
        .map(|n| turn(&format!("p{n}"), "claude/s", now - 1000 + n))
        .collect();
    records.insert(0, turn("old", "claude/other", now - KEEP_MS - 1));
    let gone = prune(&mut records, now);
    assert_eq!(records.len(), KEEP_TURNS);
    assert_eq!(records[0].id, "p5");
    let mut ids = gone["/repo"].clone();
    ids.sort();
    assert_eq!(ids, vec!["olds", "p0s", "p1s", "p2s", "p3s", "p4s"]);
}

#[test]
fn a_copy_another_record_still_holds_is_kept() {
    let now = 30 * 24 * 3600 * 1000;
    let mut old = turn("old", "claude/s", now - KEEP_MS - 1);
    old.end = Some(snap("shared"));
    let mut new = turn("new", "claude/s", now);
    new.start = snap("shared");
    let mut records = vec![old, new];
    let gone = prune(&mut records, now);
    assert_eq!(gone["/repo"], vec!["olds".to_string()]);
}

#[test]
fn a_turn_nothing_said_the_end_of_is_closed_once() {
    let mut records = vec![turn("1", "s", 100), turn("2", "s", 200)];
    records[0].end = Some(snap("1e"));
    let open = |records: &[Record], at: i64, agents_word: bool| {
        open_turn(records, "claude_code_s", "proj", at, agents_word).map(|r| r.id.clone())
    };
    assert_eq!(open(&records, 300, false).as_deref(), Some("2"));
    assert_eq!(open(&records, 150, false), None);
    // A stop closed it, and then the agent said it had gone on.
    records[1].end = Some(snap("2e"));
    records[1].stopped = true;
    assert_eq!(open(&records, 300, false), None);
    assert_eq!(open(&records, 300, true).as_deref(), Some("2"));
    records[1].stopped = false;
    assert_eq!(open(&records, 300, true), None);
}

#[test]
fn a_closing_terminal_names_the_agents_with_a_turn_still_open() {
    let mut ended = turn("1", "s", 100);
    ended.end = Some(snap("1e"));
    ended.key = "claude_code_ended".into();
    let mut elsewhere = turn("2", "s", 200);
    elsewhere.pane = "pane-2".into();
    elsewhere.key = "claude_code_elsewhere".into();
    let mut safety = turn("3", "s", 300);
    safety.safety = true;
    safety.key = "claude_code_safety".into();
    let records = [ended, elsewhere, safety, turn("4", "s", 400)];
    let named: Vec<_> = agents_on(&records, "pane-1").into_iter().collect();
    assert_eq!(named, [("proj".to_string(), "claude_code_s".to_string())]);
}
