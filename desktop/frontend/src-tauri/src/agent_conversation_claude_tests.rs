use super::*;
use crate::agent_conversation::ToolCall;
use serde_json::json;

fn parse(records: &[Value]) -> Vec<Item> {
    let mut parser = ClaudeParser::default();
    for record in records {
        parser.feed(&record.to_string());
    }
    parser.items().to_vec()
}

fn said(uuid: &str, parent: Option<&str>, text: &str) -> Value {
    json!({
        "type": "user", "uuid": uuid, "parentUuid": parent, "origin": {"kind": "human"},
        "message": {"role": "user", "content": text},
    })
}

fn untold(text: &str) -> Value {
    json!({"type": "user", "uuid": "u", "message": {"role": "user", "content": text}})
}

fn answer(uuid: &str, parent: &str, block: Value) -> Value {
    json!({
        "type": "assistant", "uuid": uuid, "parentUuid": parent,
        "message": {"id": "m", "model": "claude", "content": [block]},
    })
}

fn text(text: &str) -> Value {
    json!({"type": "text", "text": text})
}

fn call(id: &str, name: &str, input: Value) -> Value {
    json!({"type": "tool_use", "id": id, "name": name, "input": input})
}

fn result(id: &str, content: &str, detail: Value) -> Value {
    json!({
        "type": "user", "uuid": format!("r-{id}"), "toolUseResult": detail,
        "message": {"content": [{"type": "tool_result", "tool_use_id": id, "content": content}]},
    })
}

/// What an entry reads as, for the assertions about which entries there are.
fn shown(items: &[Item]) -> Vec<String> {
    items
        .iter()
        .map(|item| match &item.body {
            Body::Prompt {
                text, images: 0, ..
            } => format!("> {text}"),
            Body::Prompt { text, images, .. } => format!("> {text} [{images}]"),
            Body::Text { text, .. } => text.clone(),
            Body::Tool(call) => format!("* {} {}", call.verb, call.subject),
            Body::Notice { text, .. } => format!("- {text}"),
            Body::Teammate { messages, .. } => messages
                .iter()
                .map(|m| format!("@{}: {}", m.from, m.text))
                .collect::<Vec<_>>()
                .join(" | "),
        })
        .collect()
}

fn only_call(items: &[Item]) -> &ToolCall {
    match &items[0].body {
        Body::Tool(call) => call,
        other => panic!("not a call: {other:?}"),
    }
}

#[test]
fn a_turn_reads_as_prompt_work_and_answer() {
    let items = parse(&[
        said("u1", None, "Fix the badge"),
        answer("a1", "u1", json!({"type": "thinking", "thinking": "hm"})),
        answer("a2", "a1", text("I'll look first.")),
        answer(
            "a3",
            "a2",
            call("t1", "Read", json!({"file_path": "/p/app/page.tsx"})),
        ),
        result(
            "t1",
            "…",
            json!({"type": "text", "file": {"numLines": 148}}),
        ),
        answer("a4", "a3", text("Done.")),
    ]);
    assert_eq!(
        shown(&items),
        [
            "> Fix the badge",
            "* Thought ",
            "I'll look first.",
            "* Read page.tsx",
            "Done."
        ]
    );
    assert_eq!(items[3].id, "t1");
}

#[test]
fn a_thought_took_from_the_record_before_it() {
    let at = |mut record: Value, ts: &str| {
        record["timestamp"] = json!(ts);
        record
    };
    let redacted = json!({"type": "redacted_thinking", "data": "…"});
    let items = parse(&[
        at(
            said("u1", None, "Why do retries double-send?"),
            "2026-12-03T10:00:00Z",
        ),
        at(
            answer(
                "a1",
                "u1",
                json!({"type": "thinking", "thinking": "Look at the queue."}),
            ),
            "2026-12-03T10:00:31Z",
        ),
        at(
            answer(
                "a2",
                "a1",
                call("t1", "Read", json!({"file_path": "/p/q.ts"})),
            ),
            "2026-12-03T10:00:32Z",
        ),
        at(result("t1", "…", json!({})), "2026-12-03T10:00:33Z"),
        at(
            answer("a3", "r-t1", redacted.clone()),
            "2026-12-03T10:00:35Z",
        ),
        at(answer("a4", "a3", redacted), "2026-12-03T10:00:47Z"),
        at(
            answer("a5", "a4", text("The retry runs twice.")),
            "2026-12-03T10:00:48Z",
        ),
    ]);
    assert_eq!(
        shown(&items),
        [
            "> Why do retries double-send?",
            "* Thought for 31s ",
            "* Read q.ts",
            "* Thought for 14s ",
            "The retry runs twice."
        ]
    );
    let Body::Tool(first) = &items[1].body else {
        panic!()
    };
    assert_eq!(first.thinking, "Look at the queue.");
    let Body::Tool(second) = &items[3].body else {
        panic!()
    };
    assert!(second.thinking.is_empty());
    assert_eq!(items[3].id, "a4");
}

#[test]
fn a_call_is_running_until_its_result() {
    let started = answer("a", "u", call("t", "Bash", json!({"command": "npm test"})));
    let items = parse(std::slice::from_ref(&started));
    assert_eq!(only_call(&items).verb, "Running");
    assert_eq!(only_call(&items).state, ToolState::Running);
    assert_eq!(
        serde_json::to_value(only_call(&items)).unwrap()["past"],
        "Ran"
    );

    let items = parse(&[started, result("t", "ok", json!({"stdout": "ok"}))]);
    assert_eq!(only_call(&items).verb, "Ran");
    assert_eq!(only_call(&items).state, ToolState::Done);
    assert!(serde_json::to_value(only_call(&items))
        .unwrap()
        .get("past")
        .is_none());
}

#[test]
fn a_call_the_turn_ended_without_is_stopped() {
    let items = parse(&[
        answer("a", "u", call("t", "Bash", json!({"command": "sleep 9"}))),
        untold("[Request interrupted by user]"),
    ]);
    assert_eq!(only_call(&items).state, ToolState::Failed);
    assert_eq!(shown(&items), ["* Ran sleep 9", "- Interrupted"]);
}

#[test]
fn a_call_stopped_as_it_ran_is_stopped_and_one_refused_is_denied() {
    let refusal = "The user doesn't want to proceed with this tool use. The tool use was rejected.";
    let ended = |extra: Value| {
        let mut record = result("t", refusal, json!("User rejected tool use"));
        record["toolDenialKind"] = json!("user-rejected");
        for (key, value) in extra.as_object().unwrap() {
            record[key] = value.clone();
        }
        record["message"]["content"][0]["is_error"] = json!(true);
        let items = parse(&[
            answer("a", "u", call("t", "Bash", json!({"command": "sleep 9"}))),
            record,
            untold("[Request interrupted by user for tool use]"),
        ]);
        let call = only_call(&items);
        (call.state, call.note.clone())
    };
    assert_eq!(ended(json!({})), (ToolState::Failed, "stopped".into()));
    assert_eq!(
        ended(json!({"toolDenialBeforeRun": true})),
        (ToolState::Failed, "denied".into())
    );
    assert_eq!(
        ended(json!({"permissionDecision": {"source": "user_reject"}})),
        (ToolState::Failed, "denied".into())
    );
}

#[test]
fn a_plan_put_up_from_its_file_reads_as_the_plan() {
    let file = "/home/me/.claude/plans/a-plan.md";
    let items = parse(&[
        json!({"type": "attachment", "uuid": "p", "attachment": {"type": "plan_mode", "reminderType": "full", "planFilePath": file}}),
        answer(
            "a",
            "u",
            call(
                "w",
                "Write",
                json!({"file_path": file, "content": "# Validate clamp\n\n- [ ] guard\n"}),
            ),
        ),
        answer("b", "a", call("x", "ExitPlanMode", json!({}))),
    ]);
    let Body::Tool(proposal) = &items.last().unwrap().body else {
        panic!("not a call");
    };
    assert_eq!(proposal.plan, "# Validate clamp\n\n- [ ] guard");
}

#[test]
fn a_subagent_sent_to_the_background_comes_back_into_its_card() {
    let notified = "<task-notification>\n<task-id>a1</task-id>\n<tool-use-id>t</tool-use-id>\n<status>completed</status>\n<summary>Agent \"Count\" finished</summary>\n<result>Total: 39 lines</result>\n</task-notification>";
    let after_the_turn = json!({"type": "user", "uuid": "n", "origin": {"kind": "task-notification"}, "message": {"content": notified}});
    let during_it = json!({
        "type": "attachment", "uuid": "n",
        "attachment": {"type": "queued_command", "commandMode": "task-notification", "prompt": notified, "origin": {"kind": "task-notification"}},
    });
    for (told, line) in [
        (after_the_turn, Some("- Agent \"Count\" finished")),
        (during_it, None),
    ] {
        let items = parse(&[
            said("p", None, "count the lines"),
            answer(
                "a",
                "p",
                call("t", "Agent", json!({"description": "Count"})),
            ),
            result("t", "Async agent launched", json!({"isAsync": true})),
            told,
        ]);
        let mut expected = vec!["> count the lines", "* Started agent Count"];
        expected.extend(line);
        assert_eq!(shown(&items), expected);
        let Body::Tool(call) = &items[1].body else {
            panic!("not a call")
        };
        assert_eq!(call.agent.as_ref().unwrap().report, "Total: 39 lines");
        assert_eq!(call.note, "");
    }
}

#[test]
fn background_work_done_while_the_agent_waited_opens_a_turn_of_its_own() {
    let notified = "<task-notification>\n<task-id>b1</task-id>\n<tool-use-id>t</tool-use-id>\n<status>completed</status>\n<summary>Background command \"Sleep\" completed (exit code 0)</summary>\n</task-notification>";
    let items = parse(&[
        said("p1", None, "sleep in the background"),
        answer(
            "a1",
            "p1",
            call(
                "t",
                "Bash",
                json!({"command": "sleep 25", "run_in_background": true}),
            ),
        ),
        result(
            "t",
            "Command running in background",
            json!({"backgroundTaskId": "b1"}),
        ),
        answer("a2", "r-t", text("Started.")),
        said("p2", Some("a2"), "What is 2+2?"),
        answer("a3", "p2", text("4")),
        json!({"type": "user", "uuid": "n", "parentUuid": "a3", "origin": {"kind": "task-notification"}, "message": {"content": notified}}),
        answer("a4", "n", call("c", "Bash", json!({"command": "cat out"}))),
        result("c", "slept", json!({})),
        answer("a5", "r-c", text("It printed slept.")),
    ]);
    assert_eq!(
        shown(&items),
        [
            "> sleep in the background",
            "* Ran sleep 25",
            "Started.",
            "> What is 2+2?",
            "4",
            "- Background command \"Sleep\" completed (exit code 0)",
            "* Ran cat out",
            "It printed slept.",
        ]
    );
    assert!(matches!(
        items[5].body,
        Body::Notice {
            notice: NoticeKind::Background,
            ..
        }
    ));
    let summary =
        |text: &str| background::summary(&format!("<task-notification>{text}</task-notification>"));
    assert_eq!(
        summary("<status>failed</status>").as_deref(),
        Some("A background task failed")
    );
    assert_eq!(summary("done"), None);
}

#[test]
fn only_what_a_person_said_is_a_prompt() {
    let items = parse(&[
        untold("<task-notification>done</task-notification>"),
        untold("<system-reminder>be brief</system-reminder>"),
        untold("<local-command-stdout>Set model</local-command-stdout>"),
        untold("Caveat: the messages below"),
        untold("a real one"),
        json!({"type": "user", "uuid": "m", "isMeta": true, "message": {"content": "skill body"}}),
        json!({"type": "user", "uuid": "n", "origin": {"kind": "peer"}, "message": {"content": "from an agent"}}),
        json!({"type": "user", "uuid": "c", "isCompactSummary": true, "message": {"content": "summary"}}),
        json!({"type": "user", "uuid": "s", "isSidechain": true, "message": {"content": "subagent"}}),
    ]);
    assert_eq!(shown(&items), ["> a real one"]);
}

#[test]
fn what_teammates_send_opens_a_turn_of_its_own() {
    let delivery = "Another Claude session sent a message:\n<teammate-message teammate_id=\"ios-port\" color=\"blue\">\n{\"type\":\"idle_notification\",\"from\":\"ios-port\",\"idleReason\":\"available\",\"result\":\"Tests pass.\"}\n</teammate-message>\n\nThis came from another Claude session.";
    let items = parse(&[
        said("u1", None, "Port it"),
        answer("a1", "u1", call("t", "Bash", json!({"command": "sleep 9"}))),
        json!({"type": "user", "uuid": "w", "parentUuid": "a1", "message": {"role": "user", "content": delivery}}),
        answer("a2", "w", text("iOS is done.")),
    ]);
    assert_eq!(
        shown(&items),
        [
            "> Port it",
            "* Ran sleep 9",
            "@ios-port: Tests pass.",
            "iOS is done."
        ]
    );
    let Body::Teammate { turn, .. } = &items[2].body else {
        panic!("not a teammate's: {:?}", items[2]);
    };
    assert_eq!(turn.as_ref().map(|t| t.model.as_str()), Some("claude"));
}

#[test]
fn a_command_reads_as_it_was_typed() {
    let items = parse(&[
        untold("<command-message>review</command-message>\n<command-name>/review</command-name>\n<command-args>the diff</command-args>"),
        untold("<command-name>/clear</command-name>\n<command-message>clear</command-message>"),
        untold("<bash-input>git status</bash-input>"),
        untold("Look:\n<pasted_content id=\"12\">\nTypeError\n</pasted_content id=\"12\">\nand fix it"),
    ]);
    assert_eq!(
        shown(&items),
        [
            "> /review the diff",
            "> /clear",
            "> ! git status",
            "> Look:\nTypeError\nand fix it"
        ]
    );
}

#[test]
fn a_prompt_of_blocks_keeps_its_words_and_counts_its_images() {
    let items = parse(&[json!({
        "type": "user", "uuid": "u", "origin": {"kind": "human"},
        "message": {"content": [
            {"type": "text", "text": "[Image #1] What's wrong here? [Image #x]"},
            {"type": "image", "source": {}},
            {"type": "text", "text": "<system-reminder>x</system-reminder>"},
        ]},
    })]);
    assert_eq!(shown(&items), ["> What's wrong here? [Image #x] [1]"]);
}

#[test]
fn a_prompt_typed_mid_turn_lands_in_it() {
    let queued = |origin: &str, mode: &str| {
        json!({
            "type": "attachment", "uuid": "q",
            "attachment": {"type": "queued_command", "commandMode": mode, "prompt": "also the docs", "origin": {"kind": origin}},
        })
    };
    let running = answer("a", "u", call("t", "Bash", json!({"command": "npm test"})));
    let items = parse(&[
        running,
        queued("task-notification", "task-notification"),
        queued("peer", "prompt"),
        queued("human", "prompt"),
    ]);
    assert_eq!(shown(&items), ["* Running npm test", "> also the docs"]);
}

#[test]
fn going_back_to_a_prompt_takes_away_what_followed_it() {
    let records = [
        said("u1", None, "one"),
        answer("a1", "u1", text("first")),
        said("u2", Some("a1"), "two"),
        answer("a2", "u2", text("second")),
        answer("a3", "a2", call("t2", "Bash", json!({"command": "ls"}))),
        said("u3", Some("a1"), "two, but better"),
    ];
    assert_eq!(
        shown(&parse(&records)),
        ["> one", "first", "> two, but better"]
    );
}

#[test]
fn a_prompt_with_no_parent_after_others_starts_over() {
    let records = [
        said("u1", None, "one, taken back before any answer"),
        json!({"type": "attachment", "uuid": "t1", "parentUuid": "u1"}),
        said("u2", None, "two"),
        answer("a2", "u2", text("second")),
    ];
    assert_eq!(shown(&parse(&records)), ["> two", "second"]);
}

#[test]
fn a_prompt_can_follow_a_record_that_shows_nothing() {
    let records = [
        said("u1", None, "one"),
        json!({"type": "system", "subtype": "turn_duration", "uuid": "s1", "parentUuid": "u1"}),
        said("u2", Some("s1"), "two"),
        answer("a2", "u2", text("second")),
        said("u3", Some("s1"), "three"),
    ];
    assert_eq!(shown(&parse(&records)), ["> one", "> three"]);
}

#[test]
fn an_unknown_parent_takes_nothing_away() {
    let records = [
        said("u2", Some("gone"), "two"),
        said("u3", Some("a2"), "three"),
    ];
    assert_eq!(shown(&parse(&records)), ["> two", "> three"]);
}

#[test]
fn what_the_cli_says_in_the_agents_voice_is_a_notice_or_nothing() {
    let synthetic = |uuid: &str, text: &str, error: bool| {
        json!({
            "type": "assistant", "uuid": uuid, "isApiErrorMessage": error,
            "message": {"model": "<synthetic>", "content": [{"type": "text", "text": text}]},
        })
    };
    let items = parse(&[
        synthetic("a", "No response requested.", false),
        synthetic("b", "API Error: overloaded\nmore", true),
        json!({"type": "system", "subtype": "compact_boundary", "uuid": "s"}),
        json!({"type": "system", "subtype": "turn_duration", "uuid": "d"}),
    ]);
    assert_eq!(
        shown(&items),
        ["- API Error: overloaded", "- Conversation compacted"]
    );
}

#[test]
fn a_compaction_belongs_to_the_prompt_after_the_turn_it_follows() {
    let at = |mut record: Value, time: &str| {
        record["timestamp"] = json!(format!("2026-12-05T15:{time}Z"));
        record
    };
    let boundary = json!({"type": "system", "subtype": "compact_boundary", "uuid": "b", "parentUuid": null, "compactMetadata": {"trigger": "manual"}});
    let summary = json!({"type": "user", "uuid": "s", "parentUuid": "b", "isCompactSummary": true, "message": {"role": "user", "content": "This session is being continued"}});
    let caveat = json!({"type": "user", "uuid": "m", "parentUuid": "s", "isMeta": true, "message": {"role": "user", "content": "<local-command-caveat>Caveat</local-command-caveat>"}});
    let command = json!({"type": "user", "uuid": "c", "parentUuid": "m", "message": {"role": "user", "content": "<command-name>/compact</command-name>\n            <command-message>compact</command-message>\n            <command-args></command-args>"}});
    let items = parse(&[
        at(said("u1", None, "Fix it"), "25:00.000"),
        at(answer("a1", "u1", text("Fixed.")), "25:01.000"),
        at(boundary.clone(), "34:18.562"),
        at(summary, "34:18.466"),
        at(caveat, "34:03.353"),
        at(command.clone(), "34:03.353"),
        at(
            json!({"type": "system", "subtype": "compact_boundary", "uuid": "b2"}),
            "40:18.000",
        ),
        at(
            json!({"type": "user", "uuid": "c2", "parentUuid": "b2", "message": command["message"]}),
            "40:03.000",
        ),
    ]);
    assert_eq!(
        shown(&items),
        [
            "> Fix it",
            "Fixed.",
            "> /compact",
            "- Conversation compacted",
            "> /compact",
            "- Conversation compacted"
        ]
    );
    assert_eq!(items[1].at, Some(1_796_484_301_000));

    let items = parse(&[
        said("u1", None, "Fix it"),
        answer("a1", "u1", text("Fixed.")),
        boundary.clone(),
        said("u2", Some("b"), "Now the docs"),
        answer("a2", "u2", text("Done.")),
    ]);
    assert_eq!(
        shown(&items),
        [
            "> Fix it",
            "Fixed.",
            "> Now the docs",
            "- Conversation compacted",
            "Done."
        ]
    );

    let items = parse(&[
        said("u1", None, "Fix it"),
        answer(
            "a1",
            "u1",
            call("t", "Bash", json!({"command": "npm test"})),
        ),
        result("t", "ok", json!({})),
        boundary,
        answer("a2", "a1", text("Fixed.")),
    ]);
    assert_eq!(
        shown(&items),
        [
            "> Fix it",
            "* Ran npm test",
            "- Conversation compacted",
            "Fixed."
        ]
    );
}

#[test]
fn a_compaction_asked_for_after_a_command_belongs_to_the_compact() {
    let local = |uuid: &str, name: &str| json!({"type": "system", "subtype": "local_command", "uuid": uuid, "content": format!("<command-name>{name}</command-name>")});
    let compact = |uuid: &str| json!({"type": "user", "uuid": uuid, "message": {"role": "user", "content": "<command-name>/compact</command-name>\n<command-args>keep the prices</command-args>"}});
    let boundary =
        |uuid: &str| json!({"type": "system", "subtype": "compact_boundary", "uuid": uuid});
    let items = parse(&[
        said("u1", None, "Fix it"),
        answer("a1", "u1", text("Fixed.")),
        local("x", "/context"),
        boundary("b"),
        compact("c"),
        compact("c2"),
    ]);
    assert_eq!(
        shown(&items),
        [
            "> Fix it",
            "Fixed.",
            "> /context",
            "> /compact keep the prices",
            "- Conversation compacted",
            "> /compact keep the prices"
        ]
    );
}

#[test]
fn a_command_the_cli_runs_itself_reads_as_typed() {
    let local = |uuid: &str, content: &str| json!({"type": "system", "subtype": "local_command", "uuid": uuid, "content": content});
    let items = parse(&[
        said("u1", None, "Fix it"),
        answer("a1", "u1", text("Fixed.")),
        local("c1", "<command-name>/context</command-name>\n            <command-message>context</command-message>\n            <command-args></command-args>"),
        local("c2", "<local-command-stdout> \u{1b}[1mContext usage\u{1b}[22m</local-command-stdout>"),
    ]);
    assert_eq!(shown(&items), ["> Fix it", "Fixed.", "> /context"]);
}

#[test]
fn an_unknown_command_reads_as_typed_and_says_the_cli_did_not_know_it() {
    let warning = |uuid: &str, content: &str| json!({"type": "system", "subtype": "informational", "level": "warning", "uuid": uuid, "content": content});
    let items = parse(&[
        said("u1", None, "Fix it"),
        answer("a1", "u1", text("Fixed.")),
        warning("w1", "Unknown command: /notarealcommand"),
        warning("w2", "Args from unknown skill: hello there"),
        warning("w3", "Unknown command: /contxt. Did you mean /context?"),
        warning("w5", "Something else entirely"),
        warning("w4", "Args from unknown skill: not after a command"),
    ]);
    assert_eq!(
        shown(&items),
        [
            "> Fix it",
            "Fixed.",
            "> /notarealcommand hello there",
            "- Unknown command: /notarealcommand",
            "> /contxt",
            "- Unknown command: /contxt. Did you mean /context?",
        ]
    );
    let ids: std::collections::HashSet<_> = items.iter().map(|item| &item.id).collect();
    assert_eq!(ids.len(), items.len());
}

#[test]
fn a_prompt_a_hook_refused_says_why() {
    let note = |uuid: &str, why: &str| json!({"type": "system", "subtype": "informational", "uuid": uuid, "content": format!("UserPromptSubmit operation blocked by hook:\n[check.sh]: {why}\n\n\nOriginal prompt: the key is 123")});
    let items = parse(&[
        said("u1", None, "Fix it"),
        answer("a1", "u1", text("Fixed.")),
        note("w1", "No secrets here"),
        note("w2", "No stderr output"),
    ]);
    assert_eq!(
        shown(&items),
        [
            "> Fix it",
            "Fixed.",
            "- Blocked by a hook: No secrets here",
            "- Blocked by a hook",
        ]
    );
}

#[test]
fn a_huge_prompt_is_cut() {
    let items = parse(&[untold(&"x".repeat(PROMPT_CHARS + 10))]);
    match &items[0].body {
        Body::Prompt { text, .. } => assert_eq!(text.chars().count(), PROMPT_CHARS + 1),
        other => panic!("{other:?}"),
    }
}

#[test]
fn an_entry_is_at_the_time_it_was_written_and_a_call_at_its_start() {
    let at = |mut record: Value, time: &str| {
        record["timestamp"] = json!(time);
        record
    };
    let items = parse(&[
        at(said("u", None, "Test it"), "2026-11-30T13:04:21.343Z"),
        at(
            answer("a", "u", call("t", "Bash", json!({"command": "npm test"}))),
            "2026-11-30T13:04:22Z",
        ),
        at(result("t", "ok", json!({})), "2026-11-30T13:05:00Z"),
        answer("b", "a", text("Done.")),
    ]);
    let times: Vec<_> = items.iter().map(|item| item.at).collect();
    assert_eq!(
        times,
        [Some(1_796_043_861_343), Some(1_796_043_862_000), None]
    );
    assert_eq!(only_call(&items[1..]).state, ToolState::Done);
}

#[test]
fn a_thought_after_a_queued_prompt_leaves_out_the_step_it_waited_for() {
    let at = |mut record: Value, ts: &str| {
        record["timestamp"] = json!(ts);
        record
    };
    let thinking = json!({"type": "thinking", "thinking": "Now the second one."});
    let queued = json!({
        "type": "attachment", "uuid": "q", "parentUuid": "r-t1",
        "attachment": {"type": "queued_command", "commandMode": "prompt", "prompt": "And then?"},
    });
    let sleep = call("t1", "Bash", json!({"command": "sleep 30"}));
    let items = parse(&[
        at(said("u1", None, "Wait a bit"), "2026-12-03T10:00:00Z"),
        at(answer("a1", "u1", sleep), "2026-12-03T10:00:01Z"),
        at(result("t1", "", json!({})), "2026-12-03T10:00:31Z"),
        at(queued, "2026-12-03T10:00:05Z"),
        at(answer("a2", "q", thinking), "2026-12-03T10:00:34Z"),
    ]);
    let thought = items.iter().find_map(|item| match &item.body {
        Body::Tool(call) if !call.thinking.is_empty() => Some(call),
        _ => None,
    });
    let line = thought.map(|call| format!("{} {}", call.verb, call.subject));
    assert!(
        line.as_deref().is_some_and(|l| l.contains("3s")),
        "{line:?}"
    );
}

#[test]
fn a_turn_background_work_starts_says_what_it_ran_on() {
    let notified = "<task-notification><tool-use-id>t</tool-use-id><status>completed</status><summary>Background command \"Sleep\" completed</summary></task-notification>";
    let mut reply = answer("a2", "n", text("It's done."));
    reply["message"]["model"] = json!("claude-opus-5-5");
    reply["effort"] = json!("high");
    let items = parse(&[
        said("p1", None, "sleep in the background"),
        answer("a1", "p1", text("Started.")),
        json!({"type": "user", "uuid": "n", "parentUuid": "a1", "message": {"content": notified}}),
        reply,
    ]);
    let Body::Notice {
        turn: Some(turn), ..
    } = &items[2].body
    else {
        panic!("{:?}", items[2].body);
    };
    assert_eq!(
        (turn.model.as_str(), turn.effort.as_str()),
        ("claude-opus-5-5", "high")
    );
}

#[test]
fn a_limit_claude_waited_out_says_it_went_on() {
    let informational = |text: &str| json!({"type": "system", "subtype": "informational", "uuid": text, "content": text});
    let limit = json!({
        "type": "assistant", "uuid": "e", "isApiErrorMessage": true,
        "message": {"model": "<synthetic>", "content": [text("You've hit your 5-hour limit · resets 4am")]},
    });
    let resumed = |records: &[Value]| -> Vec<bool> {
        let items = parse(records);
        let errors = items.iter().filter_map(|item| match item.body {
            Body::Notice { resumed, .. } => Some(resumed),
            _ => None,
        });
        errors.collect()
    };
    let armed = informational("Usage limit reached · set to continue automatically at 4am");
    let mut records = vec![said("p", None, "Test the cart"), limit, armed];
    assert_eq!(resumed(&records), [false]);
    let cancelled =
        informational("Automatic continue cancelled · /rate-limit-options to wait again");
    assert_eq!(resumed(&[&records[..], &[cancelled]].concat()), [false]);
    records.push(informational(
        "Usage limit reset · Continuing automatically",
    ));
    records.push(answer("a", "e", text("All tested.")));
    assert_eq!(resumed(&records), [true]);
}
