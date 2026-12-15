use super::*;
use serde_json::json;

fn done_with(name: &str, input: Value, result: Value, detail: Value) -> ToolCall {
    let mut call = started(name, &input).unwrap();
    finished(&mut call, &result, Some(&detail));
    call
}

#[test]
fn a_short_command_speaks_for_itself() {
    let call = command("npm test", "Run the tests");
    assert_eq!((call.subject.as_str(), call.code), ("npm test", true));
    let call = command("cd /Users/me/Projects/app && npm test", "Run the tests");
    assert_eq!(call.subject, "npm test");
}

#[test]
fn a_long_command_is_what_it_is_for() {
    let long = "grep -rn \"createPaymentIntent\" --include='*.ts' . | sort | uniq -c | head -40";
    let call = command(long, "Find callers of createPaymentIntent");
    assert_eq!(call.subject, "Find callers of createPaymentIntent");
    assert!(!call.code);
    let call = command("cat <<'EOF'\nhi\nEOF", "Print a greeting");
    assert_eq!(call.subject, "Print a greeting");
    assert!(command(long, "").subject.starts_with("grep -rn"));
}

#[test]
fn the_cd_a_command_opens_with_goes() {
    assert_eq!(short_command("cd /a && cd b; make"), "make");
    assert_eq!(short_command("cd /a"), "cd /a");
    assert_eq!(short_command("cd /a\nmake"), "make");
    assert_eq!(short_command("cdk deploy"), "cdk deploy");
}

#[test]
fn an_edit_counts_its_lines() {
    let call = done_with(
        "Edit",
        json!({"file_path": "/p/Form.tsx"}),
        json!({"content": "ok"}),
        json!({"structuredPatch": [{"lines": [" a", "-b", "+c", "+d"]}, {"lines": ["+e"]}]}),
    );
    assert_eq!(call.verb, "Edited");
    assert_eq!((call.added, call.removed), (Some(3), Some(1)));
    assert_eq!(call.path, "/p/Form.tsx");
}

#[test]
fn a_new_file_is_created() {
    let call = done_with(
        "Write",
        json!({"file_path": "/p/pay.ts"}),
        json!({}),
        json!({"type": "create", "structuredPatch": [], "content": "a\nb\n"}),
    );
    assert_eq!(
        (call.verb.as_str(), call.added, call.note.as_str()),
        ("Created", Some(2), "")
    );
    let call = done_with(
        "Write",
        json!({"file_path": "/p/pay.ts"}),
        json!({}),
        json!({"type": "update", "structuredPatch": [{"lines": ["+x"]}], "content": "x"}),
    );
    assert_eq!((call.verb.as_str(), call.added), ("Edited", Some(1)));
}

#[test]
fn a_failed_file_call_says_it_only_tried() {
    let failed = |name: &str| {
        let mut call = started(name, &json!({"file_path": "/p/video.json"})).unwrap();
        let text = "<tool_use_error>File has not been read yet.</tool_use_error>";
        finished(&mut call, &json!({"is_error": true, "content": text}), None);
        call.verb
    };
    assert_eq!(failed("Write"), "Tried to write");
    assert_eq!(failed("Edit"), "Tried to edit");
    assert_eq!(failed("Read"), "Tried to read");
}

#[test]
fn a_failure_says_how() {
    let failed = |text: &str| {
        let mut call = started("Bash", &json!({"command": "npm test"})).unwrap();
        finished(&mut call, &json!({"is_error": true, "content": text}), None);
        (call.verb, call.note, call.state)
    };
    assert_eq!(
        failed("Exit code 1\nboom"),
        ("Ran".into(), "exit 1 · boom".into(), ToolState::Failed)
    );
    assert_eq!(
        failed("Exit code 1"),
        ("Ran".into(), "exit 1".into(), ToolState::Failed)
    );
    assert_eq!(
        failed("Exit code 1\ntotal 24\n-rw-r--r--  1 me  staff  417 a.json\n\u{1b}[31m(eval):1:\u{1b}[0m no matches found: *.mp4\n\n").1,
        "exit 1 · (eval):1: no matches found: *.mp4"
    );
    assert_eq!(
        failed("Exit code 1\nls: /app/docs: No such file or directory\n/app:\ntotal 16\n-rw-r--r--@ 1 me  staff  747 Dec  5 09:17 notes.js").1,
        "exit 1 · ls: /app/docs: No such file or directory"
    );
    assert_eq!(
        failed("Exit code 1\n./app/error.tsx\n./app/page.tsx\nbuild stopped").1,
        "exit 1 · build stopped"
    );
    assert_eq!(
        failed("The user doesn't want to proceed with this").1,
        "denied"
    );
    assert_eq!(
        failed("The user doesn't want to proceed with this tool use. The tool use was rejected. To tell you how to proceed, the user said:\nUse todo.txt instead\nand skip the rest").1,
        "denied · Use todo.txt instead"
    );
    assert_eq!(
        failed("<tool_use_error>File has not been read yet.</tool_use_error>").1,
        "File has not been read yet."
    );
    assert_eq!(failed("<tool_use_error></tool_use_error>").1, "failed");
    assert_eq!(
        failed(&format!("Exit code 2\n{}", "x".repeat(200))).1,
        format!("exit 2 · {}…", "x".repeat(120))
    );
}

#[test]
fn an_answered_question_shows_its_answer() {
    let call = done_with(
        "AskUserQuestion",
        json!({"questions": [{"question": "Which one?", "options": []}]}),
        json!({}),
        json!({"answers": {"Which one?": "The first"}}),
    );
    assert_eq!(
        (call.verb.as_str(), call.subject.as_str()),
        ("Asked", "Which one?")
    );
    assert_eq!(call.note, "The first");
}

#[test]
fn a_question_left_to_chat_about_says_so() {
    let mut call = started(
        "AskUserQuestion",
        &json!({"questions": [{"question": "Which one?", "options": []}]}),
    )
    .unwrap();
    let text = "The user doesn't want to proceed with this tool use. The tool use was rejected. To tell you how to proceed, the user said:\nThe user wants to clarify these questions.\n    This means they may have additional information.";
    finished(&mut call, &json!({"is_error": true, "content": text}), None);
    assert_eq!(
        (call.note.as_str(), call.state),
        ("chose to chat", ToolState::Done)
    );
}

#[test]
fn other_tools_read_as_words() {
    let shown = |name: &str, input: Value| {
        let call = started(name, &input).unwrap();
        (call.verb, call.subject, call.note)
    };
    assert_eq!(
        shown("mcp__claude-in-chrome__navigate", json!({})),
        ("Using".into(), "navigate".into(), "claude-in-chrome".into())
    );
    assert_eq!(shown("Skill", json!({"skill": "review"})).1, "/review");
    assert_eq!(shown("Grep", json!({"pattern": "fn main"})).1, "fn main");
    assert_eq!(shown("SomethingNew", json!({})).1, "SomethingNew");
    assert!(started("ToolSearch", &json!({})).is_none());
}

#[test]
fn work_sent_to_the_background_says_so() {
    let call = done_with(
        "Bash",
        json!({"command": "npm run dev"}),
        json!({}),
        json!({"stdout": "", "backgroundTaskId": "b1"}),
    );
    assert_eq!(call.note, "in the background");
    let call = done_with(
        "Agent",
        json!({"description": "Review"}),
        json!({}),
        json!({"isAsync": true}),
    );
    assert_eq!(
        (call.verb.as_str(), call.subject.as_str()),
        ("Started agent", "Review")
    );
}

fn ran(result: Value, detail: Option<Value>) -> (String, ToolState) {
    let mut call = started("Bash", &json!({"command": "npm test"})).unwrap();
    finished(&mut call, &result, detail.as_ref());
    (call.note, call.state)
}

#[test]
fn a_command_says_how_its_tests_went() {
    let passed = json!({"content": "      Tests  23 passed (23)\n"});
    assert_eq!(
        ran(passed, Some(json!({"stdout": "…"}))),
        ("23 passed".into(), ToolState::Done)
    );
    let failed = json!({"is_error": true, "content": "Exit code 1\nTests:       2 failed, 21 passed, 23 total"});
    assert_eq!(
        ran(failed, None),
        ("2 failed, 21 passed".into(), ToolState::Failed)
    );
    let failed = json!({"is_error": true, "content": "Exit code 2\nerror: no such file"});
    assert_eq!(ran(failed, None).0, "exit 2 · error: no such file");
    assert_eq!(ran(json!({"content": "built"}), None).0, "");
}

#[test]
fn a_note_said_for_another_reason_stays() {
    let background = ran(
        json!({"content": "Tests  23 passed (23)"}),
        Some(json!({"backgroundTaskId": "b1"})),
    );
    assert_eq!(background.0, "in the background");
    let mut read = started("Read", &json!({"file_path": "/p/a.log"})).unwrap();
    finished(
        &mut read,
        &json!({"content": "Tests  23 passed (23)"}),
        None,
    );
    assert_eq!(read.note, "");
}

#[test]
fn a_subagent_comes_back_with_its_run() {
    let input =
        json!({"description": "Audit the forms", "subagent_type": "Explore", "prompt": "Look"});
    let content = json!([{"type": "text", "text": "Found 4 forms."}]);
    let detail = json!({
        "status": "completed", "agentType": "Explore", "content": content,
        "totalDurationMs": 185_400, "totalToolUseCount": 31, "totalTokens": 41_250,
    });
    let result = json!({"content": "Found 4 forms.\nagentId: a1 (use SendMessage)\n<usage>tokens: 9</usage>"});
    let call = done_with("Agent", input.clone(), result.clone(), detail);
    assert_eq!(call.verb, "Ran agent");
    let run = call.agent.unwrap();
    assert_eq!(
        (run.kind.as_str(), run.took, run.steps),
        ("Explore", Some(185), Some(31))
    );
    assert_eq!(run.tokens, Some(41_250));
    assert_eq!(run.report, "Found 4 forms.");
    let handed = json!({"isAsync": false, "handbackReport": {"text": "Sent back."}, "content": []});
    assert_eq!(
        done_with("Agent", input.clone(), result.clone(), handed)
            .agent
            .unwrap()
            .report,
        "Sent back."
    );
    let later = done_with(
        "Agent",
        input,
        result,
        json!({"isAsync": true, "status": "async_launched"}),
    );
    assert_eq!(
        (later.verb.as_str(), later.agent.unwrap().report.as_str()),
        ("Started agent", "")
    );
}

#[test]
fn a_subagent_report_loses_the_lines_claude_code_adds_under_it() {
    let text = "Checked the <usage> tags.\nagentId: a1 (use SendMessage)\n<usage>tokens: 9</usage>";
    let result = json!({"content": [{"type": "text", "text": text}]});
    assert_eq!(subagent_report(&result, None), "Checked the <usage> tags.");
}

#[test]
fn a_command_said_in_words_carries_the_command_while_it_runs() {
    let input = json!({
        "command": "cd /p && python3 count_chars.py x-drafts.md --max 280 --report summary",
        "description": "Count characters in X draft posts",
    });
    let mut call = started("Bash", &input).unwrap();
    assert_eq!(call.subject, "Count characters in X draft posts");
    assert_eq!(
        call.command,
        "python3 count_chars.py x-drafts.md --max 280 --report summary"
    );
    finished(&mut call, &json!({"content": "142\n275"}), None);
    assert_eq!(call.command, "");
    let short = started(
        "Bash",
        &json!({"command": "npm test", "description": "Run the tests"}),
    )
    .unwrap();
    assert_eq!(
        (short.subject.as_str(), short.command.as_str()),
        ("npm test", "")
    );
}

#[test]
fn a_proposed_plan_carries_its_markdown() {
    let call = started(
        "ExitPlanMode",
        &json!({"plan": "  # Ship it\n\n1. Build\n2. Test\n"}),
    )
    .unwrap();
    assert_eq!(call.plan, "# Ship it\n\n1. Build\n2. Test");
    assert_eq!(
        serde_json::to_value(&call).unwrap()["plan"],
        "# Ship it\n\n1. Build\n2. Test"
    );
    let read = started("Read", &json!({"file_path": "a.rs"})).unwrap();
    assert!(serde_json::to_value(&read).unwrap().get("plan").is_none());
}
