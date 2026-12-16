use super::*;
use crate::agent_conversation::{ToolCall, ToolState};
use crate::agent_opencode_store::fixture::{answer, completed, items, prompt, row, tool};
use serde_json::json;

fn call(item: &Item) -> &ToolCall {
    match &item.body {
        Body::Tool(call) => call,
        body => panic!("not a call: {body:?}"),
    }
}

fn notice(item: &Item) -> (NoticeKind, &str) {
    match &item.body {
        Body::Notice { notice, text, .. } => (*notice, text),
        body => panic!("not a notice: {body:?}"),
    }
}

#[test]
fn an_answer_reads_as_what_it_said_and_did_in_order() {
    let items = items(&[
        row("msg_1", "user", prompt(" Fix the cart total \n")),
        row(
            "msg_2",
            "assistant",
            answer(json!([
                { "type": "reasoning", "text": "Rounding, I think.",
                  "time": { "created": 2_000, "completed": 9_400 } },
                { "type": "text", "text": "Looking at the total.\n" },
                tool("read", completed(json!({ "path": "src/cart.ts" }), "1: let a", json!({}))),
                { "type": "text", "text": "Fixed." },
            ])),
        ),
        row(
            "msg_3",
            "idle",
            json!({ "time": { "created": 9_000 }, "outcome": "succeeded" }),
        ),
    ]);
    let ids: Vec<&str> = items.iter().map(|item| item.id.as_str()).collect();
    assert_eq!(ids, ["msg_1", "msg_2:0", "msg_2:1", "msg_2:2", "msg_2:3"]);
    let Body::Prompt { text, turn, .. } = &items[0].body else {
        panic!()
    };
    assert_eq!(text, "Fix the cart total");
    let turn = turn.as_ref().unwrap();
    assert_eq!(
        (turn.model.as_str(), turn.effort.as_str()),
        ("big-pickle", "")
    );
    assert_eq!(turn.tokens.input_tokens, 1_000);
    assert_eq!(turn.tokens.cache_read_input_tokens, 900);
    assert_eq!(turn.tokens.output_tokens, 25);
    assert_eq!(call(&items[1]).verb, "Thought for 7s");
    assert_eq!(call(&items[1]).thinking, "Rounding, I think.");
    assert_eq!(call(&items[3]).path, "/repo/src/cart.ts");
    // Words written before a call come before it, and the last when it ended.
    let at: Vec<Option<i64>> = items.iter().map(|item| item.at).collect();
    assert_eq!(at[2..], [Some(2_500), Some(2_500), Some(8_000)]);
}

#[test]
fn a_turn_adds_up_every_answer_in_it() {
    let items = items(&[
        row("msg_1", "user", prompt("Go")),
        row("msg_2", "assistant", answer(json!([]))),
        row(
            "msg_3",
            "assistant",
            answer(json!([{ "type": "text", "text": "Done." }])),
        ),
    ]);
    let Body::Prompt {
        turn: Some(turn), ..
    } = &items[0].body
    else {
        panic!()
    };
    assert_eq!(turn.tokens.output_tokens, 50);
}

#[test]
fn nothing_shows_until_there_is_something_to_read() {
    let streaming = json!({ "status": "streaming", "input": "{\"comm" });
    let items = items(&[row(
        "msg_1",
        "assistant",
        answer(json!([
            { "type": "reasoning", "text": "", "time": { "created": 2_000 } },
            { "type": "text", "text": "" },
            tool("shell", streaming),
        ])),
    )]);
    assert_eq!(items, []);
}

#[test]
fn a_prompt_counts_its_pictures_and_no_other_file() {
    let mut data = prompt("[Image 1] like @blue.png? [Image 7] @notes.md");
    data["files"] = json!([
        { "mime": "image/png", "data": "aGk=", "name": "red.png", "mention": { "text": "[Image 1]" } },
        { "mime": "image/png", "data": "aGk=", "name": "blue.png", "mention": { "text": "@blue.png" } },
        { "mime": "text/markdown", "data": "aGk=", "name": "notes.md" },
    ]);
    let items = items(&[row("msg_1", "user", data)]);
    let Body::Prompt { text, images, .. } = &items[0].body else {
        panic!()
    };
    assert_eq!(
        (text.as_str(), *images),
        ("like @blue.png? [Image 7] @notes.md", 2)
    );
}

#[test]
fn a_stopped_turn_says_so_once_and_its_call_reads_as_stopped() {
    let mut data = answer(json!([tool(
        "shell",
        json!({
            "status": "error", "input": { "command": "sleep 40" },
            "error": { "type": "aborted", "message": "Tool execution interrupted" },
        }),
    )]));
    data["error"] = json!({ "type": "aborted", "message": "Step interrupted" });
    let items = items(&[
        row("msg_1", "assistant", data),
        row(
            "msg_2",
            "idle",
            json!({ "time": { "created": 9_000 }, "outcome": "interrupted" }),
        ),
    ]);
    assert_eq!(items.len(), 2);
    assert_eq!(
        (call(&items[0]).state, call(&items[0]).note.as_str()),
        (ToolState::Failed, "stopped")
    );
    assert_eq!(notice(&items[1]), (NoticeKind::Interrupted, "Interrupted"));
}

#[test]
fn a_failed_turn_says_why_once() {
    let error =
        json!({ "type": "provider.invalid-request", "message": "Your credit balance is too low" });
    let mut data = answer(json!([]));
    data["error"] = error.clone();
    let idle = json!({ "time": { "created": 9_000 }, "outcome": "failed", "error": error });
    let both = items(&[
        row("msg_1", "assistant", data),
        row("msg_2", "idle", idle.clone()),
    ]);
    assert_eq!(both.len(), 1);
    assert_eq!(
        notice(&both[0]),
        (NoticeKind::Error, "Your credit balance is too low")
    );
    let alone = items(&[row("msg_2", "idle", idle)]);
    assert_eq!(notice(&alone[0]).0, NoticeKind::Error);
}

#[test]
fn a_request_tried_again_says_so_until_it_is_answered() {
    let mut data = answer(json!([]));
    data["retry"] = json!({
        "attempt": 3, "at": 12_000,
        "error": { "type": "provider.transport", "message": "Unable to connect." },
    });
    let waiting = items(&[row("msg_1", "assistant", data.clone())]);
    let said = "Unable to connect. Trying again, attempt 3.";
    assert_eq!(notice(&waiting[0]), (NoticeKind::Warning, said));
    data["content"] = json!([{ "type": "text", "text": "Here." }]);
    let answered = items(&[row("msg_1", "assistant", data)]);
    assert!(matches!(
        answered[..],
        [Item {
            body: Body::Text { .. },
            ..
        }]
    ));
}

#[test]
fn a_compaction_shows_once_it_is_done() {
    let state =
        |status| json!({ "time": { "created": 1_000 }, "status": status, "reason": "auto" });
    assert_eq!(items(&[row("msg_1", "compaction", state("running"))]), []);
    let done = items(&[row("msg_1", "compaction", state("completed"))]);
    assert_eq!(notice(&done[0]).0, NoticeKind::Compacted);
}

#[test]
fn a_command_the_person_ran_is_there_once() {
    let items = items(&[
        row(
            "msg_1",
            "shell",
            json!({
                "time": { "created": 1_000, "completed": 1_100 }, "shellID": "sh_1",
                "metadata": { "background": true }, "command": "npm run lint",
                "status": "exited", "exit": 2, "output": { "output": "error: 3 problems\n" },
            }),
        ),
        row(
            "msg_2",
            "synthetic",
            json!({
                "time": { "created": 1_200 }, "text": "The following shell command was run",
                "metadata": { "source": "shell", "shellID": "sh_1", "state": "completed", "exit": 2 },
            }),
        ),
    ]);
    assert_eq!(items.len(), 1);
    assert_eq!(call(&items[0]).note, "exit 2 · error: 3 problems");
}

#[test]
fn work_in_the_background_comes_back_to_its_call_and_starts_a_turn() {
    let sent = completed(
        json!({ "agent": "general", "description": "Run the tests", "background": true }),
        "The subagent is working in the background",
        json!({ "sessionID": "ses_9", "status": "running" }),
    );
    let rows = [
        row("msg_1", "user", prompt("Go")),
        row(
            "msg_2",
            "assistant",
            answer(json!([tool("subagent", sent)])),
        ),
        row(
            "msg_3",
            "synthetic",
            json!({
                "time": { "created": 9_000 }, "description": "Run the tests",
                "text": "<subagent sessionID=\"ses_9\" state=\"completed\">\nAll 12 pass.\n</subagent>",
                "metadata": { "source": "subagent", "childID": "ses_9", "state": "completed" },
            }),
        ),
        row(
            "msg_4",
            "assistant",
            answer(json!([{ "type": "text", "text": "They pass." }])),
        ),
    ];
    let away = items(&rows[..2]);
    assert_eq!(
        (call(&away[1]).verb.as_str(), call(&away[1]).note.as_str()),
        ("Started agent", "in the background")
    );
    let back = items(&rows);
    let agent = call(&back[1]);
    assert_eq!(
        (agent.verb.as_str(), agent.note.as_str()),
        ("Ran agent", "")
    );
    assert_eq!(agent.agent.as_ref().unwrap().report, "All 12 pass.");
    let said = "Background agent \"Run the tests\" finished";
    assert_eq!(notice(&back[2]), (NoticeKind::Background, said));
    assert!(
        matches!(&back[2].body, Body::Notice { turn: Some(turn), .. } if turn.tokens.output_tokens == 25)
    );
}

#[test]
fn going_back_to_a_message_leaves_what_came_before_as_it_was() {
    let mut parser = OpenCodeParser::new("/repo".into());
    let thought = |text: &str| {
        answer(json!([{ "type": "reasoning", "text": text,
            "time": { "created": 2_000, "completed": 12_000 } }]))
    };
    parser.feed(&row("msg_1", "user", prompt("Go")));
    parser.feed(&row("msg_2", "assistant", thought("First.")));
    let mark = parser.mark();
    let before = parser.items().to_vec();
    parser.feed(&row("msg_3", "assistant", thought("Second.")));
    assert_eq!(call(&parser.items()[1]).thinking, "First.\n\nSecond.");
    parser.back_to(&mark);
    assert_eq!(call(&parser.items()[1]), call(&before[1]));
    parser.feed(&row("msg_3", "assistant", thought("Third.")));
    assert_eq!(call(&parser.items()[1]).thinking, "First.\n\nThird.");
}
