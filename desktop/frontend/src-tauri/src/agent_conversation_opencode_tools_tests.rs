use super::*;
use crate::agent_opencode_store::fixture::{completed, tool};
use serde_json::json;

fn one(name: &str, state: Value) -> ToolCall {
    let mut calls = calls(&tool(name, state), "/repo");
    assert_eq!(calls.len(), 1);
    calls.remove(0)
}

fn line(call: &ToolCall) -> String {
    let counts = match (call.added, call.removed) {
        (None, None) => String::new(),
        (added, removed) => format!(" +{} -{}", added.unwrap_or(0), removed.unwrap_or(0)),
    };
    let note = if call.note.is_empty() {
        String::new()
    } else {
        format!(" ({})", call.note)
    };
    format!("{} {}{counts}{note}", call.verb, call.subject)
}

#[test]
fn calls_read_as_what_they_did() {
    let file = |status: &str| json!({ "files": [{ "file": "add.js", "patch": "", "status": status, "additions": 2, "deletions": 1 }] });
    let cases = [
        (
            "glob",
            json!({ "pattern": "*.js" }),
            "",
            json!({}),
            "Searched *.js",
        ),
        (
            "grep",
            json!({ "pattern": "add" }),
            "",
            json!({}),
            "Searched add",
        ),
        (
            "read",
            json!({ "path": "src/a.ts" }),
            "",
            json!({}),
            "Read a.ts",
        ),
        (
            "read",
            json!({ "filePath": "/repo/src/a.ts" }),
            "",
            json!({}),
            "Read a.ts",
        ),
        (
            "edit",
            json!({ "path": "add.js" }),
            "Edited add.js",
            file("modified"),
            "Edited add.js +2 -1",
        ),
        (
            "write",
            json!({ "path": "b.js", "content": "a\nb\n" }),
            "Created file successfully: b.js",
            json!({}),
            "Created b.js +2 -0",
        ),
        (
            "write",
            json!({ "path": "b.js", "content": "a\nb\n" }),
            "Wrote file successfully: b.js",
            json!({}),
            "Wrote b.js",
        ),
        (
            "webfetch",
            json!({ "url": "https://example.com" }),
            "",
            json!({}),
            "Fetched https://example.com",
        ),
        (
            "websearch",
            json!({ "query": "rust wal" }),
            "",
            json!({}),
            "Searched the web rust wal",
        ),
        (
            "skill",
            json!({ "id": "deploy" }),
            "",
            json!({}),
            "Used skill /deploy",
        ),
        (
            "linear_list_issues",
            json!({ "team": "web" }),
            "[]",
            json!({}),
            "Used linear_list_issues",
        ),
        (
            "shell",
            json!({ "command": "cd /repo && npm test" }),
            "Tests  4 passed (4)",
            json!({ "exit": 0 }),
            "Ran npm test (4 passed)",
        ),
    ];
    for (name, input, text, metadata, expected) in cases {
        assert_eq!(
            line(&one(name, completed(input, text, metadata))),
            expected,
            "{name}"
        );
    }
}

#[test]
fn a_running_call_reads_as_it_goes() {
    let call = one(
        "read",
        json!({ "status": "running", "input": { "path": "a.ts" }, "metadata": {} }),
    );
    assert_eq!((call.verb.as_str(), call.done), ("Reading", Some("Read")));
    assert_eq!(
        (call.state, call.path.as_str()),
        (ToolState::Running, "/repo/a.ts")
    );
}

#[test]
fn a_command_that_failed_says_how() {
    let mut state = completed(
        json!({ "command": "ls docs" }),
        "ls: docs: No such file or directory\n",
        json!({ "exit": 1 }),
    );
    state["content"]
        .as_array_mut()
        .unwrap()
        .push(json!({ "type": "text", "text": "Exited with code 1" }));
    assert_eq!(output(&state), "ls: docs: No such file or directory\n");
    let call = one("shell", state);
    assert_eq!(call.state, ToolState::Failed);
    assert_eq!(call.note, "exit 1 · ls: docs: No such file or directory");
    let slow = one(
        "shell",
        completed(
            json!({ "command": "sleep 99" }),
            "",
            json!({ "timeout": true }),
        ),
    );
    assert_eq!(
        (slow.state, slow.note.as_str()),
        (ToolState::Failed, "timed out")
    );
}

#[test]
fn a_call_turned_down_is_denied_and_one_that_broke_says_why() {
    let error = |kind: &str, message: &str| json!({ "status": "error", "input": { "path": "a.ts" }, "error": { "type": kind, "message": message } });
    let denied = one("edit", error("aborted", "The user declined this tool call"));
    assert_eq!(
        (denied.state, denied.note.as_str()),
        (ToolState::Failed, "denied")
    );
    let broke = one("edit", error("tool", "oldString not found"));
    assert_eq!(line(&broke), "Tried to edit a.ts (oldString not found)");
}

#[test]
fn a_patch_is_a_line_for_each_file() {
    let files = json!({ "files": [
        { "file": "a.ts", "patch": "", "status": "modified", "additions": 3, "deletions": 1 },
        { "file": "b.ts", "patch": "", "status": "added", "additions": 9, "deletions": 0 },
        { "file": "c.ts", "patch": "", "status": "deleted", "additions": 0, "deletions": 4 },
    ] });
    let patch =
        "*** Begin Patch\n*** Update File: a.ts\n@@\n-a\n+b\n*** Add File: b.ts\n+x\n*** End Patch";
    let done = calls(
        &tool("patch", completed(json!({ "patchText": patch }), "", files)),
        "/repo",
    );
    let lines: Vec<String> = done.iter().map(line).collect();
    assert_eq!(
        lines,
        [
            "Edited a.ts +3 -1",
            "Created b.ts +9 -0",
            "Deleted c.ts +0 -4"
        ]
    );
    let running = json!({ "status": "running", "input": { "patchText": patch } });
    let lines: Vec<String> = calls(&tool("patch", running), "/repo")
        .iter()
        .map(line)
        .collect();
    assert_eq!(lines, ["Editing a.ts", "Creating b.ts"]);
}

#[test]
fn an_agent_hands_back_its_report_without_the_tags() {
    let text = "<subagent sessionID=\"ses_9\" state=\"completed\">\n**6 files**\n</subagent>";
    let input = json!({ "agent": "general", "description": "Count files", "prompt": "Count" });
    let call = one(
        "subagent",
        completed(
            input,
            text,
            json!({ "sessionID": "ses_9", "status": "completed" }),
        ),
    );
    let run = call.agent.unwrap();
    assert_eq!(
        (run.kind.as_str(), run.took, run.report.as_str()),
        ("general", Some(2), "**6 files**")
    );
    assert_eq!(
        report("task_id: ses_9\n\n<task_result>\nDone.\n</task_result>"),
        "Done."
    );
    assert_eq!(report("a <b> c"), "a <b> c");
}

#[test]
fn a_question_says_what_was_picked() {
    let input = json!({ "questions": [
        { "question": "Which colour?", "header": "Colour", "options": [] },
        { "question": "Which toppings?", "header": "Toppings", "options": [] },
    ] });
    let call = one(
        "question",
        completed(
            input,
            "",
            json!({ "answers": [["Green"], ["Cheese", "Olives"]] }),
        ),
    );
    assert_eq!(
        line(&call),
        "Asked Which colour? (Colour: Green · Toppings: Cheese, Olives)"
    );
}

#[test]
fn a_to_do_list_comes_whole() {
    let input = json!({ "todos": [
        { "content": "Read", "status": "completed", "priority": "high" },
        { "content": "Write", "status": "in_progress", "priority": "low" },
    ] });
    let todos = one("todowrite", completed(input, "", json!({})))
        .todos
        .unwrap();
    assert_eq!(
        todos
            .iter()
            .map(|todo| todo.text.as_str())
            .collect::<Vec<_>>(),
        ["Read", "Write"]
    );
}

#[test]
fn a_script_reads_as_the_tools_it_called() {
    let calls = json!({ "toolCalls": [
        { "tool": "linear.list", "status": "completed" },
        { "tool": "linear.list", "status": "completed" },
        { "tool": "read", "status": "completed" },
    ] });
    let input = json!({ "code": "await tools.linear.list()" });
    assert_eq!(
        line(&one("execute", completed(input.clone(), "", calls))),
        "Used linear.list, read"
    );
    assert_eq!(
        line(&one("execute", completed(input, "", json!({})))).trim(),
        "Ran a script"
    );
}
