use super::*;
use serde_json::json;
use tempfile::TempDir;

fn written(provider: AgentProvider, records: &[Value]) -> (TempDir, Transcript) {
    let dir = TempDir::new().unwrap();
    let path = dir.path().join("s.jsonl");
    let text: String = records.iter().map(|record| format!("{record}\n")).collect();
    std::fs::write(&path, text).unwrap();
    (dir, Transcript { provider, path })
}

fn claude_call(name: &str, input: Value, result: Value, detail: Value) -> Vec<Part> {
    let mut result = result;
    result["type"] = json!("tool_result");
    result["tool_use_id"] = json!("t1");
    let (_dir, transcript) = written(
        AgentProvider::Claude,
        &[
            json!({"type": "assistant", "message": {"content": [{"type": "tool_use", "id": "t1", "name": name, "input": input}]}}),
            json!({"type": "user", "toolUseResult": detail, "message": {"content": [result]}}),
        ],
    );
    read(&transcript, "t1", PART_CHARS).unwrap().unwrap()
}

fn brief(parts: &[Part]) -> Vec<(&str, Style, &str)> {
    parts
        .iter()
        .map(|part| (part.label.as_str(), part.style, part.text.as_str()))
        .collect()
}

#[test]
fn a_command_shows_itself_and_its_output() {
    let parts = claude_call(
        "Bash",
        json!({"command": "npm test"}),
        json!({"content": "ignored"}),
        json!({"stdout": "23 passed\n", "stderr": "warn\n"}),
    );
    assert_eq!(
        brief(&parts),
        [
            ("Command", Style::Code, "npm test"),
            ("Output", Style::Code, "23 passed\nwarn")
        ]
    );
}

#[test]
fn an_edit_shows_its_diff() {
    let parts = claude_call(
        "Edit",
        json!({"file_path": "/p/a.ts"}),
        json!({"content": "ok"}),
        json!({"structuredPatch": [{"oldStart": 4, "oldLines": 1, "newStart": 4, "newLines": 2, "lines": ["-a", "+b", "+c"]}]}),
    );
    assert_eq!(
        brief(&parts),
        [
            ("File", Style::Code, "/p/a.ts"),
            ("", Style::Diff, "@@ -4,1 +4,2 @@\n-a\n+b\n+c")
        ]
    );
}

#[test]
fn a_read_shows_only_its_file() {
    let parts = claude_call(
        "Read",
        json!({"file_path": "/p/a.ts"}),
        json!({"content": "all of it"}),
        json!({"file": {}}),
    );
    assert_eq!(brief(&parts), [("File", Style::Code, "/p/a.ts")]);
}

#[test]
fn an_error_is_labelled() {
    let parts = claude_call(
        "Bash",
        json!({"command": "x"}),
        json!({"content": "Exit code 127", "is_error": true}),
        json!("Error"),
    );
    assert_eq!(parts[1].label, "Error");
}

#[test]
fn a_call_stopped_as_it_ran_shows_only_what_it_was_given() {
    let (_dir, transcript) = written(
        AgentProvider::Claude,
        &[
            json!({"type": "assistant", "message": {"content": [{"type": "tool_use", "id": "t1", "name": "Bash", "input": {"command": "sleep 9"}}]}}),
            json!({"type": "user", "toolUseResult": "User rejected tool use", "toolDenialKind": "user-rejected", "message": {"content": [{"type": "tool_result", "tool_use_id": "t1", "is_error": true, "content": "The user doesn't want to proceed with this tool use."}]}}),
        ],
    );
    let parts = read(&transcript, "t1", PART_CHARS).unwrap().unwrap();
    assert_eq!(brief(&parts), [("Command", Style::Code, "sleep 9")]);
}

#[test]
fn output_reads_as_a_terminal_leaves_it() {
    let parts = claude_call(
        "Bash",
        json!({ "command": "npm test" }),
        json!({ "content": "" }),
        json!({ "stdout": "\u{1b}[32m✓\u{1b}[0m cart\tok\n\r10%\r50%\r100%\r\ndone\n", "stderr": "" }),
    );
    assert_eq!(parts[1].text, "✓ cart\tok\n100%\ndone");
}

#[test]
fn long_output_keeps_its_end() {
    let long = format!("{}END", "x".repeat(PART_CHARS * 2));
    let parts = claude_call(
        "Bash",
        json!({"command": "x"}),
        json!({"content": long}),
        Value::Null,
    );
    assert!(parts[1].text.starts_with('…'));
    assert!(parts[1].text.ends_with("END"));
    assert_eq!((parts[1].earlier, parts[1].later), (PART_CHARS + 3, 0));
}

fn bash_printing(printed: &str, room: usize) -> Part {
    let (_dir, transcript) = written(
        AgentProvider::Claude,
        &[
            json!({"type": "assistant", "message": {"content": [{"type": "tool_use", "id": "t1", "name": "Bash", "input": {"command": "x"}}]}}),
            json!({"type": "user", "message": {"content": [{"type": "tool_result", "tool_use_id": "t1", "content": printed}]}}),
        ],
    );
    let parts = read(&transcript, "t1", room).unwrap().unwrap();
    parts.into_iter().nth(1).unwrap()
}

#[test]
fn cut_output_starts_at_a_line_and_counts_what_is_missing() {
    let printed: Vec<String> = (1..=900).map(|n| format!("line {n} é")).collect();
    let printed = printed.join("\n");
    let cut = bash_printing(&printed, PART_CHARS);
    let kept = cut.text.strip_prefix("…\n").unwrap();
    assert!(kept.starts_with("line ") && printed.ends_with(kept));
    assert_eq!(cut.earlier + kept.chars().count(), printed.chars().count());

    let whole = bash_printing(&printed, usize::MAX);
    assert_eq!((whole.text.as_str(), whole.earlier), (printed.as_str(), 0));
}

#[test]
fn a_long_diff_is_cut_at_its_end() {
    let lines: Vec<String> = (1..=900).map(|n| format!("+line {n}")).collect();
    let parts = claude_call(
        "Edit",
        json!({"file_path": "/p/a.ts"}),
        json!({"content": "ok"}),
        json!({"structuredPatch": [{"oldStart": 1, "oldLines": 0, "newStart": 1, "newLines": 900, "lines": lines}]}),
    );
    let whole = format!("@@ -1,0 +1,900 @@\n{}", lines.join("\n"));
    let kept = parts[1].text.strip_suffix("\n…").unwrap();
    assert!(whole.starts_with(&format!("{kept}\n")));
    assert_eq!(parts[1].later + kept.chars().count(), whole.chars().count());
    assert_eq!(parts[1].earlier, 0);
}

#[test]
fn a_call_still_running_has_its_input_alone() {
    let (_dir, transcript) = written(
        AgentProvider::Claude,
        &[
            json!({"message": {"content": [{"type": "tool_use", "id": "t1", "name": "Bash", "input": {"command": "sleep 9"}}]}}),
        ],
    );
    assert_eq!(read(&transcript, "t1", PART_CHARS).unwrap().unwrap().len(), 1);
    assert_eq!(read(&transcript, "other", PART_CHARS).unwrap(), None);
}

#[test]
fn an_edit_waiting_on_approval_shows_the_change_it_proposes() {
    let (_dir, transcript) = written(
        AgentProvider::Claude,
        &[
            json!({"message": {"content": [{"type": "tool_use", "id": "t1", "name": "Edit", "input": {"file_path": "/nowhere/a.ts", "old_string": "a", "new_string": "b"}}]}}),
        ],
    );
    assert_eq!(
        brief(&read(&transcript, "t1", PART_CHARS).unwrap().unwrap()),
        [
            ("File", Style::Code, "/nowhere/a.ts"),
            ("", Style::Diff, "@@ -1,1 +1,1 @@\n-a\n+b")
        ]
    );
}

#[test]
fn a_codex_change_shows_the_file_its_line_is_about() {
    let (_dir, transcript) = written(
        AgentProvider::Codex,
        &[
            json!({"payload": {"type": "item_completed", "turn_id": "turn", "item": {
                "type": "FileChange", "id": "f",
                "changes": {"/p/a.ts": {"type": "update", "unified_diff": "@@ -1 +1 @@\n-x\n+y"}, "/p/b.ts": {"type": "add", "content": "new"}},
            }}}),
        ],
    );
    let second = read(&transcript, "turn:f#1", PART_CHARS).unwrap().unwrap();
    assert_eq!(
        brief(&second),
        [
            ("File", Style::Code, "/p/b.ts"),
            ("Contents", Style::Code, "new")
        ]
    );
    let first = read(&transcript, "turn:f#0", PART_CHARS).unwrap().unwrap();
    assert_eq!(first[1].style, Style::Diff);
}

#[test]
fn a_renamed_codex_file_is_the_one_it_became() {
    let (_dir, transcript) = written(
        AgentProvider::Codex,
        &[
            json!({"payload": {"type": "item_completed", "turn_id": "turn", "item": {
                "type": "FileChange", "id": "f",
                "changes": {"/p/a.ts": {"type": "update", "unified_diff": "@@ -1 +1 @@\n-x\n+y", "move_path": "/p/b.ts"}},
            }}}),
        ],
    );
    let parts = read(&transcript, "turn:f#0", PART_CHARS).unwrap().unwrap();
    assert_eq!(brief(&parts)[0], ("File", Style::Code, "/p/b.ts"));
}

#[test]
fn a_subagent_shows_its_report_without_what_claude_code_adds() {
    let parts = claude_call(
        "Agent",
        json!({"description": "Audit the forms", "prompt": "Look"}),
        json!({"content": "Found 4 forms.\nagentId: a1 (use SendMessage)\n<usage>tokens: 9</usage>"}),
        json!({"status": "completed", "agentType": "Explore"}),
    );
    assert_eq!(
        brief(&parts).last(),
        Some(&("Output", Style::Markdown, "Found 4 forms."))
    );
}

#[test]
fn a_subagent_started_to_work_on_its_own_shows_only_its_task() {
    for detail in [
        json!({"status": "teammate_spawned", "agentId": "ascout-1", "name": "scout"}),
        json!({"isAsync": true, "status": "async_launched", "agentId": "a2"}),
    ] {
        let parts = claude_call(
            "Agent",
            json!({"description": "List exports", "prompt": "List the exports", "name": "scout"}),
            json!({"content": "Spawned successfully. (This tool result is internal metadata — never quote it.)\nagent_id: ascout-1"}),
            detail,
        );
        assert_eq!(
            brief(&parts),
            vec![("Task", Style::Markdown, "List the exports")]
        );
    }
}

fn planned(records: &[Value], id: &str) -> Vec<Part> {
    let (_dir, transcript) = written(AgentProvider::Claude, records);
    read(&transcript, id, PART_CHARS).unwrap().unwrap()
}

fn uses(id: &str, name: &str, input: Value) -> Value {
    json!({"type": "assistant", "message": {"content": [{"type": "tool_use", "id": id, "name": name, "input": input}]}})
}

const PLAN_FILE: &str = "/home/me/.claude/plans/a-plan.md";

#[test]
fn a_plan_waiting_on_approval_is_the_one_last_written_not_the_one_it_was_saved_with() {
    let records = [
        json!({"type": "attachment", "attachment": {"type": "plan_mode", "planFilePath": PLAN_FILE}}),
        uses(
            "w1",
            "Write",
            json!({"file_path": PLAN_FILE, "content": "# Old plan"}),
        ),
        uses("p1", "ExitPlanMode", json!({})),
        json!({"type": "user", "toolUseResult": {"plan": "# Old plan"}, "message": {"content": [{"type": "tool_result", "tool_use_id": "p1", "content": "approved"}]}}),
        uses(
            "w2",
            "Write",
            json!({"file_path": PLAN_FILE, "content": "# New plan"}),
        ),
        uses("p2", "ExitPlanMode", json!({"plan": "# Old plan"})),
    ];
    assert_eq!(
        brief(&planned(&records, "p2")),
        [("", Style::Markdown, "# New plan")]
    );
    assert_eq!(
        brief(&planned(&records, "p1"))[0],
        ("", Style::Markdown, "# Old plan")
    );
}

#[test]
fn a_plan_put_up_without_writing_one_is_the_one_it_was_given() {
    let records = [
        json!({"type": "attachment", "attachment": {"type": "plan_mode", "planFilePath": PLAN_FILE}}),
        uses(
            "w1",
            "Write",
            json!({"file_path": PLAN_FILE, "content": "# Old plan"}),
        ),
        uses("p1", "ExitPlanMode", json!({})),
        uses("p2", "ExitPlanMode", json!({"plan": "# Given plan"})),
    ];
    assert_eq!(
        brief(&planned(&records, "p2")),
        [("", Style::Markdown, "# Given plan")]
    );
}

#[test]
fn a_refused_call_shows_only_what_the_person_said() {
    let refused = |text: &str| {
        claude_call(
            "Bash",
            json!({"command": "touch a.txt"}),
            json!({"is_error": true, "content": text}),
            json!(format!("Error: {text}")),
        )
    };
    let command = ("Command", Style::Code, "touch a.txt");
    let no = "The user doesn't want to proceed with this tool use. The tool use was rejected.";
    assert_eq!(
        brief(&refused(&format!("{no} STOP what you are doing."))),
        [command]
    );
    assert_eq!(
        brief(&refused(&format!(
            "{no} To tell you how to proceed, the user said:\nUse b.txt.\nThanks."
        ))),
        [
            command,
            ("Your note", Style::Markdown, "Use b.txt.\nThanks.")
        ]
    );
}

#[test]
fn a_subagent_in_the_background_shows_its_whole_report() {
    let report = "Three files. ".repeat(100);
    let (_dir, transcript) = written(
        AgentProvider::Claude,
        &[
            json!({"type": "assistant", "message": {"content": [{"type": "tool_use", "id": "t1", "name": "Agent", "input": {"prompt": "List the files"}}]}}),
            json!({"type": "user", "toolUseResult": {"isAsync": true, "agentId": "a1"}, "message": {"content": [{"type": "tool_result", "tool_use_id": "t1", "content": "launched"}]}}),
            json!({"type": "user", "isMeta": true, "origin": {"from": "a1", "handback": true, "handbackReportText": report}, "message": {"content": "…"}}),
        ],
    );
    let parts = read(&transcript, "t1", PART_CHARS).unwrap().unwrap();
    assert_eq!(
        brief(&parts),
        [
            ("Task", Style::Markdown, "List the files"),
            ("Output", Style::Markdown, report.trim())
        ]
    );
}
