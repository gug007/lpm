use super::*;
use crate::agent_conversation::ToolState;
use crate::agent_conversation_tools::{finished, started};
use serde_json::json;

fn sent_off(name: &str, input: Value, detail: Value) -> ToolCall {
    let mut call = started(name, &input).unwrap();
    finished(&mut call, &json!({"content": "launched"}), Some(&detail));
    call
}

fn notified(id: &str, status: &str, summary: &str, rest: &str) -> String {
    format!(
        "<task-notification>\n<task-id>a1</task-id>\n<tool-use-id>{id}</tool-use-id>\n<status>{status}</status>\n<summary>{summary}</summary>\n{rest}</task-notification>"
    )
}

#[test]
fn a_subagent_in_the_background_comes_back_with_its_report() {
    let mut call = sent_off(
        "Agent",
        json!({"description": "Count lines", "subagent_type": "general-purpose"}),
        json!({"isAsync": true, "status": "async_launched"}),
    );
    assert_eq!(
        (call.verb.as_str(), call.note.as_str()),
        ("Started agent", AWAY)
    );
    let text = notified(
        "t1",
        "completed",
        "Agent \"Count lines\" finished",
        "<result>- `src/notes.js`: 26\n\n**Total: 39 lines**</result>\n<usage><subagent_tokens>31903</subagent_tokens><tool_uses>3</tool_uses><duration_ms>38472</duration_ms></usage>\n",
    );
    assert_eq!(notification(&json!(text)), Some(text.as_str()));
    assert_eq!(call_id(&text), Some("t1"));
    came_back(&mut call, &text);
    let run = call.agent.clone().unwrap();
    assert_eq!(run.report, "- `src/notes.js`: 26\n\n**Total: 39 lines**");
    assert_eq!((run.took, run.steps), (Some(38), Some(3)));
    assert_eq!((call.state, call.note.as_str()), (ToolState::Done, ""));
}

#[test]
fn background_work_that_failed_or_was_stopped_says_so() {
    let command = || {
        sent_off(
            "Bash",
            json!({"command": "npm run e2e"}),
            json!({"backgroundTaskId": "b1"}),
        )
    };
    let mut failed = command();
    came_back(
        &mut failed,
        &notified(
            "t2",
            "failed",
            "Background command \"Run e2e\" failed with exit code 2",
            "",
        ),
    );
    assert_eq!(
        (failed.state, failed.note.as_str()),
        (ToolState::Failed, "exit 2")
    );
    let mut done = command();
    came_back(
        &mut done,
        &notified(
            "t2",
            "completed",
            "Background command \"Run e2e\" completed (exit code 0)",
            "",
        ),
    );
    assert_eq!((done.state, done.note.as_str()), (ToolState::Done, AWAY));
    let mut agent = sent_off(
        "Agent",
        json!({"description": "Audit"}),
        json!({"isAsync": true}),
    );
    came_back(
        &mut agent,
        &notified("t3", "killed", "Agent \"Audit\" was stopped by Claude", ""),
    );
    assert_eq!(
        (agent.state, agent.note.as_str()),
        (ToolState::Failed, "stopped")
    );
    let mut waiting = sent_off(
        "Agent",
        json!({"description": "Audit"}),
        json!({"isAsync": true}),
    );
    came_back(
        &mut waiting,
        &notified(
            "t4",
            "running",
            "Agent \"Audit\" is waiting on its own background work",
            "",
        ),
    );
    assert_eq!(
        (waiting.state, waiting.note.as_str()),
        (ToolState::Done, AWAY)
    );
}

#[test]
fn only_a_notification_reads_as_one() {
    assert_eq!(notification(&json!("hello")), None);
    assert_eq!(
        notification(&json!([{"type": "text", "text": "<task-notification>x"}])),
        Some("<task-notification>x")
    );
}
