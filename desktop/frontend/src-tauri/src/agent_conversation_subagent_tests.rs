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
