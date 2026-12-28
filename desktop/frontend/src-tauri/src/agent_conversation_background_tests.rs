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
    came_back(&mut call, &text, &HandedBack::default());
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
        &HandedBack::default(),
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
        &HandedBack::default(),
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
        &HandedBack::default(),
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
        &HandedBack::default(),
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

#[test]
fn a_report_sent_as_a_message_stands_in_for_the_word_that_it_was() {
    let handed = json!({"type": "user", "isMeta": true, "origin": {
        "kind": "peer", "from": "a1", "handback": true,
        "handbackReportText": format!("Three files.\n\n{}", "x".repeat(2 * REPORT_CHARS)),
    }});
    let queued = json!({"type": "attachment", "attachment": {"type": "queued_command", "origin": handed["origin"]}});
    let stub = "<result>This agent's report was delivered to you as a message from \"a1\" (its SubagentHandback call). Read it there; it is not repeated here.\n</result>\n";
    let ended = notified("t1", "completed", "Agent \"List files\" finished", stub);
    let launched = || {
        sent_off(
            "Agent",
            json!({"description": "List files"}),
            json!({"isAsync": true}),
        )
    };

    let mut reports = HandedBack::default();
    reports.take(&handed);
    let mut call = launched();
    came_back(&mut call, &ended, &reports);
    let report = call.agent.unwrap().report;
    assert!(report.starts_with("Three files."));
    assert!(report.chars().count() <= REPORT_CHARS + 1);

    let mut unknown = launched();
    came_back(&mut unknown, &ended, &HandedBack::default());
    assert_eq!(unknown.agent.unwrap().report, "");

    let whole = handed["origin"]["handbackReportText"].as_str();
    assert_eq!(report_in(&handed, "a1").as_deref(), whole);
    assert_eq!(report_in(&queued, "a1").as_deref(), whole);
    assert_eq!(report_in(&handed, "a2"), None);
    let told = |text: &str| json!({"type": "user", "message": {"content": text}});
    assert_eq!(report_in(&told(&ended), "a1"), None);
    let result = notified("t1", "completed", "", "<result>All of it.</result>\n");
    assert_eq!(
        report_in(&told(&result), "a1").as_deref(),
        Some("All of it.")
    );
}

#[test]
fn a_report_and_its_notice_read_as_they_were_written() {
    let text = notified(
        "t1",
        "completed",
        "Agent \"Check the &lt;Button&gt; tag\" finished",
        "<result>Use `&lt;Button&gt;` when `a &lt; b &amp;&amp; c`. Write &amp;lt; for a \"&lt;\".</result>\n",
    );
    let report = "Use `<Button>` when `a < b && c`. Write &lt; for a \"<\".";
    let mut call = sent_off(
        "Agent",
        json!({"description": "Check"}),
        json!({"isAsync": true}),
    );
    came_back(&mut call, &text, &HandedBack::default());
    assert_eq!(call.agent.unwrap().report, report);
    let told = json!({"type": "user", "message": {"content": text}});
    assert_eq!(report_in(&told, "a1").as_deref(), Some(report));
    assert_eq!(
        summary(&text).as_deref(),
        Some("Agent \"Check the <Button> tag\" finished")
    );
    // An older Claude Code writes them as they are.
    for report in [
        "<Button> takes &lt; as text.",
        "In `a && b`, write &amp; for each.",
        "Replaced: < -> &lt;",
    ] {
        let older = notified(
            "t1",
            "completed",
            "",
            &format!("<result>{report}</result>\n"),
        );
        let told = json!({"type": "user", "message": {"content": older}});
        assert_eq!(report_in(&told, "a1").as_deref(), Some(report));
    }
}
