use super::*;
use crate::agent_conversation::{AgentRun, What};
use serde_json::json;
use std::io::Write;
use std::path::Path;

fn agent_call(id: &str) -> Item {
    let mut call =
        ToolCall::new(What::Other, "Running agent", "Find the callers").then("Ran agent");
    call.agent = Some(AgentRun {
        kind: "Explore".into(),
        ..AgentRun::default()
    });
    call.state = ToolState::Running;
    Item {
        id: id.into(),
        at: None,
        body: Body::Tool(call),
    }
}

fn run(item: &Item) -> &AgentRun {
    let Body::Tool(call) = &item.body else {
        panic!()
    };
    call.agent.as_ref().unwrap()
}

fn uses(id: &str, name: &str, input: Value) -> String {
    let content = [json!({"type": "tool_use", "id": id, "name": name, "input": input})];
    json!({"type": "assistant", "isSidechain": true, "message": {"content": content}}).to_string()
        + "\n"
}

fn result(id: &str) -> String {
    let content = [json!({"type": "tool_result", "tool_use_id": id, "content": "ok"})];
    json!({"type": "user", "isSidechain": true, "message": {"content": content}}).to_string() + "\n"
}

/// A session's transcript, with a subagent's started by `call`.
fn session(dir: &Path, call: &str) -> (PathBuf, PathBuf) {
    let subagents = dir.join("s").join("subagents");
    fs::create_dir_all(&subagents).unwrap();
    let meta = json!({"agentType": "Explore", "toolUseId": call});
    fs::write(subagents.join("agent-a1.meta.json"), meta.to_string()).unwrap();
    fs::write(
        subagents.join("agent-a2.meta.json"),
        "{\"toolUseId\":\"other\"}",
    )
    .unwrap();
    (dir.join("s.jsonl"), subagents.join("agent-a1.jsonl"))
}

fn append(path: &Path, text: &str) {
    let mut file = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)
        .unwrap();
    file.write_all(text.as_bytes()).unwrap();
}

#[test]
fn a_running_subagent_shows_its_steps_and_the_newest_as_it_works() {
    let dir = tempfile::tempdir().unwrap();
    let (transcript, steps) = session(dir.path(), "toolu_1");
    let mut items = vec![agent_call("toolu_1")];
    let mut subagents = Subagents::default();
    append(
        &steps,
        &uses("t1", "Grep", json!({"pattern": "sendWebhook("})),
    );
    append(&steps, &result("t1"));
    append(&steps, &uses("t2", "ToolSearch", json!({"query": "x"})));
    subagents.fill(&transcript, &mut items);
    assert_eq!(run(&items[0]).steps, Some(2));
    assert_eq!(run(&items[0]).now, "Searched sendWebhook(");

    let line = uses("t3", "Read", json!({"file_path": "docs/retries.mdx"}));
    let (first, rest) = line.split_at(20);
    append(&steps, first);
    let mut items = vec![agent_call("toolu_1")];
    subagents.fill(&transcript, &mut items);
    assert_eq!(run(&items[0]).steps, Some(2));
    append(&steps, rest);
    subagents.fill(&transcript, &mut items);
    assert_eq!(run(&items[0]).steps, Some(3));
    assert_eq!(run(&items[0]).now, "Reading retries.mdx");
}

#[test]
fn a_running_subagent_counts_the_tokens_of_its_newest_turn() {
    let dir = tempfile::tempdir().unwrap();
    let (transcript, steps) = session(dir.path(), "toolu_1");
    let mut items = vec![agent_call("toolu_1")];
    let turn = |id: &str, read: u64, cached: u64, wrote: u64| {
        let content =
            [json!({"type": "tool_use", "id": id, "name": "Grep", "input": {"pattern": "x"}})];
        let usage = json!({"input_tokens": read, "cache_read_input_tokens": cached, "output_tokens": wrote});
        json!({"type": "assistant", "message": {"content": content, "usage": usage}}).to_string()
            + "\n"
    };
    append(&steps, &turn("t1", 10, 4_000, 90));
    append(&steps, &result("t1"));
    append(&steps, &turn("t2", 20, 9_000, 180));
    let mut subagents = Subagents::default();
    subagents.fill(&transcript, &mut items);
    assert_eq!(run(&items[0]).tokens, Some(9_200));

    let text = json!({"type": "assistant", "message": {"content": [{"type": "text", "text": "Done."}],
        "usage": {"input_tokens": 1, "cache_read_input_tokens": 9_500, "output_tokens": 40}}});
    append(&steps, &(text.to_string() + "\n"));
    subagents.fill(&transcript, &mut items);
    assert_eq!(run(&items[0]).tokens, Some(9_541));
}

#[test]
fn a_subagent_with_no_transcript_keeps_its_card() {
    let dir = tempfile::tempdir().unwrap();
    let (transcript, _) = session(dir.path(), "toolu_1");
    let mut items = vec![agent_call("toolu_2")];
    Subagents::default().fill(&transcript, &mut items);
    assert_eq!(
        run(&items[0]),
        &AgentRun {
            kind: "Explore".into(),
            ..AgentRun::default()
        }
    );
}

#[test]
fn a_line_too_long_to_read_at_once_is_passed_over() {
    let dir = tempfile::tempdir().unwrap();
    let (transcript, steps) = session(dir.path(), "toolu_1");
    let long =
        json!({"type": "api-request-blob", "text": "x".repeat(READ + 10)}).to_string() + "\n";
    append(&steps, &long);
    append(&steps, &uses("t1", "Bash", json!({"command": "npm test"})));
    let mut subagents = Subagents::default();
    let mut items = vec![agent_call("toolu_1")];
    for _ in 0..3 {
        subagents.fill(&transcript, &mut items);
    }
    assert_eq!(run(&items[0]).steps, Some(1));
    assert_eq!(run(&items[0]).now, "Running npm test");
}

fn away(id: &str) -> Item {
    let mut item = agent_call(id);
    if let Body::Tool(call) = &mut item.body {
        call.over(ToolState::Done);
        call.note = AWAY.into();
    }
    item
}

fn prompt(id: &str) -> Item {
    Item {
        id: id.into(),
        at: None,
        body: Body::asked(id, 0),
    }
}

#[test]
fn a_background_subagent_is_followed_past_the_turn_that_sent_it() {
    let dir = tempfile::tempdir().unwrap();
    let (transcript, steps) = session(dir.path(), "toolu_1");
    append(
        &steps,
        &uses("t1", "Read", json!({"file_path": "src/app.ts"})),
    );
    let mut items = vec![prompt("p1"), away("toolu_1"), prompt("p2")];
    let mut subagents = Subagents::default();
    subagents.fill(&transcript, &mut items);
    assert_eq!(run(&items[1]).steps, Some(1));
    assert_eq!(run(&items[1]).now, "Reading app.ts");
    assert!(!run(&items[1]).ended);
    assert!(!subagents.moved());
    append(&steps, &uses("t2", "Grep", json!({"pattern": "retry"})));
    assert!(subagents.moved());
}

#[test]
fn a_subagent_whose_meta_says_finished_has_ended() {
    let dir = tempfile::tempdir().unwrap();
    let (transcript, steps) = session(dir.path(), "toolu_1");
    append(
        &steps,
        &uses("t1", "Read", json!({"file_path": "src/app.ts"})),
    );
    let meta = json!({"toolUseId": "toolu_1", "finished": true});
    fs::write(steps.with_extension("meta.json"), meta.to_string()).unwrap();
    let mut items = vec![away("toolu_1")];
    let mut subagents = Subagents::default();
    subagents.fill(&transcript, &mut items);
    assert!(run(&items[0]).ended && !run(&items[0]).quiet);
    assert_eq!(run(&items[0]).steps, Some(1));
    append(&steps, &uses("t2", "Grep", json!({"pattern": "retry"})));
    assert!(!subagents.moved());
}

#[test]
fn a_subagent_long_quiet_with_no_transcript_has_ended() {
    let dir = tempfile::tempdir().unwrap();
    let (transcript, _) = session(dir.path(), "toolu_1");
    let long_ago = chrono::Utc::now().timestamp_millis() - 2 * 60 * 60 * 1000;
    let mut items = vec![away("toolu_2"), away("toolu_3")];
    items[0].at = Some(long_ago);
    items[1].at = Some(chrono::Utc::now().timestamp_millis());
    Subagents::default().fill(&transcript, &mut items);
    assert!(run(&items[0]).ended && run(&items[0]).quiet);
    assert!(!run(&items[1]).ended && !run(&items[1]).quiet);
}

#[test]
fn a_subagent_its_turn_waits_on_is_at_work_however_long_its_step_takes() {
    let dir = tempfile::tempdir().unwrap();
    let (transcript, _) = session(dir.path(), "toolu_1");
    let mut items = vec![agent_call("toolu_2")];
    items[0].at = Some(chrono::Utc::now().timestamp_millis() - 2 * 60 * 60 * 1000);
    let mut subagents = Subagents::default();
    subagents.fill(&transcript, &mut items);
    assert!(!run(&items[0]).ended && !run(&items[0]).quiet);
    assert!(!subagents.moved());
}

#[test]
fn a_subagent_that_went_quiet_is_at_work_again_once_it_writes() {
    let dir = tempfile::tempdir().unwrap();
    let (transcript, steps) = session(dir.path(), "toolu_1");
    append(&steps, &uses("t1", "Bash", json!({"command": "make"})));
    let long_ago = SystemTime::now() - 4 * QUIET;
    let file = File::options().append(true).open(&steps).unwrap();
    file.set_modified(long_ago).unwrap();
    let mut items = vec![away("toolu_1")];
    let mut subagents = Subagents::default();
    subagents.fill(&transcript, &mut items);
    assert!(run(&items[0]).quiet);
    assert!(!subagents.moved());
    append(&steps, &uses("t2", "Grep", json!({"pattern": "retry"})));
    assert!(subagents.moved());
    subagents.follows.get_mut("toolu_1").unwrap().looked = None;
    subagents.fill(&transcript, &mut items);
    assert!(!run(&items[0]).ended && !run(&items[0]).quiet);
    assert_eq!(run(&items[0]).steps, Some(2));
}

#[test]
fn a_subagent_whose_claude_is_gone_was_left_behind() {
    let config = tempfile::tempdir().unwrap();
    let project = config.path().join("projects").join("-shop");
    fs::create_dir_all(&project).unwrap();
    let (transcript, steps) = session(&project, "toolu_1");
    append(&steps, &uses("t1", "Bash", json!({"command": "make"})));
    let sessions = config.path().join("sessions");
    fs::create_dir_all(&sessions).unwrap();
    let later = chrono::Utc::now().timestamp_millis() + 60_000;
    let claude = json!({"pid": std::process::id(), "sessionId": "s", "startedAt": later});
    fs::write(sessions.join("1.json"), claude.to_string()).unwrap();
    let mut items = vec![away("toolu_1"), agent_call("toolu_1")];
    let mut subagents = Subagents::default();
    subagents.fill(&transcript, &mut items);
    assert!(run(&items[0]).ended && run(&items[0]).quiet);
    assert!(!run(&items[1]).ended && !run(&items[1]).quiet);
    assert!(!subagents.moved());
    let file = File::options().append(true).open(&steps).unwrap();
    file.set_modified(SystemTime::now() + Duration::from_secs(120))
        .unwrap();
    assert!(subagents.moved());
    subagents.follows.get_mut("toolu_1").unwrap().looked = None;
    subagents.fill(&transcript, &mut items);
    assert!(!run(&items[0]).ended && !run(&items[0]).quiet);
}

#[test]
fn a_subagent_back_is_let_go() {
    let dir = tempfile::tempdir().unwrap();
    let (transcript, steps) = session(dir.path(), "toolu_1");
    let mut subagents = Subagents::default();
    subagents.fill(&transcript, &mut [away("toolu_1")]);
    append(
        &steps,
        &uses("t1", "Read", json!({"file_path": "src/app.ts"})),
    );
    assert!(subagents.moved());
    let mut back = agent_call("toolu_1");
    if let Body::Tool(call) = &mut back.body {
        call.over(ToolState::Done);
    }
    let mut back = [back];
    subagents.fill(&transcript, &mut back);
    subagents.keep(&back);
    append(&steps, &uses("t2", "Grep", json!({"pattern": "retry"})));
    assert!(!subagents.moved());
}

/// A transcript of more than one read's worth of steps, its last line torn.
fn long_steps(steps: &Path) -> u64 {
    let line = uses("t", "Bash", json!({"command": "x".repeat(READ / 4)}));
    let count = 9;
    append(steps, &line.repeat(count));
    append(steps, "{\"type\":\"assis");
    let file = File::options().append(true).open(steps).unwrap();
    file.set_modified(SystemTime::now() - 4 * QUIET).unwrap();
    count as u64
}

#[test]
fn a_subagent_is_read_to_its_end_the_first_time_and_then_over_a_few_looks() {
    let dir = tempfile::tempdir().unwrap();
    let (transcript, steps) = session(dir.path(), "toolu_1");
    let count = long_steps(&steps);
    let mut items = vec![away("toolu_1")];
    let mut subagents = Subagents::default();
    subagents.fill(&transcript, &mut items);
    assert!(run(&items[0]).quiet);
    assert_eq!(run(&items[0]).steps, Some(count));
    assert!(
        !subagents.moved(),
        "a torn last line isn't looked for again"
    );

    append(&steps, "\"}\n");
    long_steps(&steps);
    let mut looks = 0;
    while run(&items[0]).steps != Some(count * 2) {
        assert!(subagents.moved() && looks < 10);
        subagents.fill(&transcript, &mut items);
        looks += 1;
    }
    assert!(looks > 1);
}

#[test]
fn a_teammate_is_found_by_the_id_its_call_came_back_with() {
    let dir = tempfile::tempdir().unwrap();
    let subagents = dir.path().join("s").join("subagents");
    fs::create_dir_all(&subagents).unwrap();
    let meta = json!({"agentType": "scout", "name": "scout", "taskKind": "in_process_teammate"});
    fs::write(
        subagents.join("agent-ascout-1f2e.meta.json"),
        meta.to_string(),
    )
    .unwrap();
    let steps = subagents.join("agent-ascout-1f2e.jsonl");
    append(
        &steps,
        &uses("t1", "Read", json!({"file_path": "src/app.ts"})),
    );
    let transcript = dir.path().join("s.jsonl");
    let spawned = json!({
        "type": "user",
        "message": {"content": [{"type": "tool_result", "tool_use_id": "toolu_9", "content": "Spawned successfully."}]},
        "toolUseResult": {"status": "teammate_spawned", "agentId": "ascout-1f2e", "name": "scout"},
    });
    append(&transcript, &(spawned.to_string() + "\n"));
    assert_eq!(find(&transcript, "toolu_9"), Some(steps));
    assert_eq!(find(&transcript, "toolu_8"), None);
}
