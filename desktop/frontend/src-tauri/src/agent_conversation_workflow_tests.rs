use super::*;
use crate::agent_conversation::{Body, Item, ToolState};
use crate::agent_conversation_background::{came_back, HandedBack};
use crate::agent_conversation_subagent::Subagents;
use crate::agent_conversation_tools::{finished, started as call_started};
use serde_json::json;
use std::io::Write;

const SCRIPT: &str = "export const meta = {\n  description: 'rename the old helpers',\n  name: 'zod4-migration-map',\n}\nawait agent('x')";

/// A workflow's call as the session has it once it's back, as Claude Code
/// answers one (its Workflow tool always runs in the background).
fn launched_call(input: Value, run: &str) -> ToolCall {
    let mut call = call_started("Workflow", &input).unwrap();
    let detail = json!({
        "status": "async_launched", "taskId": "w1", "taskType": "local_workflow",
        "workflowName": "zod4-migration-map", "runId": run,
        "summary": "Map the zod 4 migration",
    });
    let result = json!({"content": "Workflow launched in background. Task ID: w1"});
    finished(&mut call, &result, Some(&detail));
    call
}

fn journal(dir: &Path, run: &str, lines: &[Value]) -> PathBuf {
    let folder = dir.join("s").join("subagents").join("workflows").join(run);
    fs::create_dir_all(&folder).unwrap();
    let path = folder.join("journal.jsonl");
    let mut file = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .unwrap();
    for line in lines {
        writeln!(file, "{line}").unwrap();
    }
    path
}

fn begun(id: &str, label: &str) -> Value {
    json!({"type": "started", "key": "v2:k", "agentId": id, "label": label, "phase": "Map"})
}

fn done(id: &str) -> Value {
    json!({"type": "result", "key": "v2:k", "agentId": id, "result": {"files": 12}})
}

#[test]
fn a_workflow_is_named_as_its_call_its_script_or_its_file_names_it() {
    let named = |input: Value| call_started("Workflow", &input).unwrap().subject;
    assert_eq!(named(json!({"name": "nightly-audit"})), "nightly-audit");
    assert_eq!(named(json!({"script": SCRIPT})), "zod4-migration-map");
    assert_eq!(
        named(json!({"scriptPath": "/s/workflows/scripts/zod4-migration-map-wf_0e267f78-e9f.js"})),
        "zod4-migration-map"
    );
    assert_eq!(named(json!({"script": "await agent('x')"})), "");
}

#[test]
fn a_workflow_is_an_agent_at_work_in_the_background_once_launched() {
    let running = call_started("Workflow", &json!({"script": SCRIPT})).unwrap();
    assert_eq!(running.verb, "Running workflow");
    assert_eq!(running.agent.as_ref().unwrap().kind, KIND);

    let call = launched_call(json!({"script": SCRIPT}), "wf_0e267f78-e9f");
    assert_eq!(
        (
            call.verb.as_str(),
            call.subject.as_str(),
            call.note.as_str()
        ),
        ("Started workflow", "zod4-migration-map", AWAY)
    );
    assert_eq!(call.state, ToolState::Done);
    let run = call.agent.unwrap();
    assert_eq!(
        (run.kind.as_str(), run.workflow.as_str()),
        (KIND, "wf_0e267f78-e9f")
    );
}

#[test]
fn a_run_that_names_more_than_its_own_folder_is_not_followed() {
    let call = launched_call(json!({"script": SCRIPT}), "../../elsewhere");
    assert_eq!(call.agent.unwrap().workflow, "");
}

#[test]
fn a_workflow_comes_back_when_the_session_hears_it_ended() {
    let mut call = launched_call(json!({"script": SCRIPT}), "wf_1");
    let text = "<task-notification>\n<task-id>w1</task-id>\n<tool-use-id>t1</tool-use-id>\n<status>completed</status>\n<summary>Dynamic workflow \"Map the zod 4 migration\" completed</summary>\n<result>12 files to change</result>\n</task-notification>";
    came_back(&mut call, text, &HandedBack::default());
    assert_eq!(call.note, "");
    assert_eq!(call.agent.unwrap().report, "12 files to change");
}

#[test]
fn a_run_says_how_many_agents_are_at_work_and_back_and_the_newest_at_work() {
    let dir = tempfile::tempdir().unwrap();
    let transcript = dir.path().join("s.jsonl");
    let path = journal(
        dir.path(),
        "wf_1",
        &[
            json!({"type": "launched"}),
            begun("a1", "map-schemas"),
            begun("a2", "map-routes"),
        ],
    );
    let mut run = Run::default();
    run.look(&transcript, "wf_1", None, &mut Runner::default());
    assert_eq!(run.now(), "2 working · map-routes");
    assert!(!run.moved());

    let mut file = fs::OpenOptions::new().append(true).open(&path).unwrap();
    writeln!(file, "{}", done("a2")).unwrap();
    assert!(run.moved());
    run.look(&transcript, "wf_1", None, &mut Runner::default());
    assert_eq!(run.now(), "1 working, 1 back · map-schemas");

    journal(dir.path(), "wf_1", &[done("a1")]);
    run.look(&transcript, "wf_1", None, &mut Runner::default());
    assert_eq!(run.now(), "2 back");
    assert!(!run.ended);
}

#[test]
fn a_run_with_no_journal_long_after_its_call_has_ended() {
    let dir = tempfile::tempdir().unwrap();
    let mut run = Run::default();
    run.look(
        &dir.path().join("s.jsonl"),
        "wf_1",
        Some(0),
        &mut Runner::default(),
    );
    assert!(run.ended);
    assert_eq!(run.now(), "");
}

#[test]
fn a_workflow_away_is_followed_through_its_journal() {
    let dir = tempfile::tempdir().unwrap();
    journal(dir.path(), "wf_1", &[begun("a1", "map-schemas")]);
    let mut items = vec![Item {
        id: "t1".into(),
        at: None,
        body: Body::Tool(launched_call(json!({"script": SCRIPT}), "wf_1")),
    }];
    let mut subagents = Subagents::default();
    subagents.fill(&dir.path().join("s.jsonl"), &mut items);
    let Body::Tool(call) = &items[0].body else {
        panic!()
    };
    let run = call.agent.as_ref().unwrap();
    assert_eq!(run.now, "1 working · map-schemas");
    assert!(!run.ended);
}

#[test]
fn a_workflow_that_went_quiet_is_at_work_again_once_its_run_writes() {
    let dir = tempfile::tempdir().unwrap();
    let path = journal(dir.path(), "wf_1", &[begun("a1", "map-schemas")]);
    let long_ago = SystemTime::now() - std::time::Duration::from_secs(3600);
    let file = fs::File::options().append(true).open(&path).unwrap();
    file.set_modified(long_ago).unwrap();
    let transcript = dir.path().join("s.jsonl");
    let mut run = Run::default();
    let mut runner = Runner::default();
    run.look(&transcript, "wf_1", None, &mut runner);
    assert!(run.ended && !run.moved());

    fs::write(path.with_file_name("agent-a1.jsonl"), "{}\n").unwrap();
    assert!(run.moved());
    run.looked = None;
    run.look(&transcript, "wf_1", None, &mut runner);
    assert!(!run.ended);
    assert_eq!(run.now(), "1 working · map-schemas");
}
