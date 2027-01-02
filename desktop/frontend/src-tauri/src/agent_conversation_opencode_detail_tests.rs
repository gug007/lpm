use super::*;
use crate::agent_conversation_image as image;
use crate::agent_opencode_store::fixture::{answer, completed, tool, Db, SESSION};

fn shown(db: &Db, id: &str) -> Vec<(String, Style, String)> {
    parts(&db.transcript().path, id)
        .unwrap()
        .unwrap()
        .into_iter()
        .map(|part| (part.label, part.style, part.text))
        .collect()
}

fn part_of(label: &str, style: Style, text: &str) -> (String, Style, String) {
    (label.into(), style, text.into())
}

#[test]
fn an_edit_opens_on_its_diff_and_before_it_is_made_on_what_it_would_change() {
    let mut db = Db::new();
    let input = json!({ "path": "add.js", "oldString": "a - b", "newString": "a + b" });
    let patch = "Index: add.js\n===\n--- add.js\n+++ add.js\n@@ -1,1 +1,1 @@\n-a - b\n+a + b\n";
    let files = json!({ "files": [{ "file": "add.js", "patch": patch, "status": "modified" }] });
    let waiting = json!({ "status": "running", "input": input, "metadata": {} });
    let calls = json!([
        tool("edit", waiting),
        tool("edit", completed(input, "", files))
    ]);
    db.put(SESSION, "msg_1", "assistant", 1, &answer(calls));
    let diff = "@@ -1,1 +1,1 @@\n-a - b\n+a + b";
    let expected = [
        part_of("File", Style::Code, "add.js"),
        part_of("", Style::Diff, diff),
    ];
    assert_eq!(shown(&db, "msg_1:0"), expected);
    assert_eq!(shown(&db, "msg_1:1"), expected);
}

#[test]
fn a_call_kept_in_a_row_of_its_own_opens_on_what_it_printed() {
    let mut db = Db::in_parts();
    db.put(SESSION, "msg_1", "assistant", 1, &answer(json!([])));
    db.put_part(
        SESSION,
        "msg_1",
        0,
        &json!({ "type": "text", "text": "On it." }),
    );
    let ran = completed(
        json!({ "command": "npm test" }),
        "4 passed\n",
        json!({ "exit": 0 }),
    );
    db.put_part(SESSION, "msg_1", 1, &tool("shell", ran));
    let expected = [
        part_of("Command", Style::Code, "npm test"),
        part_of("Output", Style::Code, "4 passed"),
    ];
    assert_eq!(shown(&db, "msg_1:1"), expected);
}

#[test]
fn a_command_opens_on_what_it_printed_and_one_sent_away_on_what_it_came_back_with() {
    let mut db = Db::new();
    let input = json!({ "command": "npm test" });
    let sent = completed(
        input.clone(),
        "Command moved to the background",
        json!({ "status": "running", "shellID": "sh_1" }),
    );
    let calls = json!([
        tool(
            "shell",
            completed(input, "4 passed\n", json!({ "exit": 0 }))
        ),
        tool("shell", sent)
    ]);
    db.put(SESSION, "msg_1", "assistant", 1, &answer(calls));
    let command = part_of("Command", Style::Code, "npm test");
    let output = part_of("Output", Style::Code, "4 passed");
    assert_eq!(shown(&db, "msg_1:0"), [command.clone(), output.clone()]);
    assert_eq!(shown(&db, "msg_1:1"), [command.clone()]);
    let back = json!({
        "text": "<shell id=\"sh_1\" state=\"completed\" command=\"npm test\">\n4 passed\n</shell>",
        "metadata": { "source": "shell", "shellID": "sh_1", "jobID": "sh_1", "state": "completed" },
    });
    db.put(SESSION, "msg_2", "synthetic", 2, &back);
    assert_eq!(shown(&db, "msg_1:1"), [command, output]);
}

#[test]
fn an_entry_that_is_gone_has_no_parts() {
    let mut db = Db::new();
    db.put(
        SESSION,
        "msg_1",
        "assistant",
        1,
        &answer(json!([{ "type": "text", "text": "Hi" }])),
    );
    db.put("ses_2", "msg_9", "assistant", 1, &answer(json!([])));
    let path = db.transcript().path;
    assert_eq!(parts(&path, "msg_1:0").unwrap(), Some(Vec::new()));
    assert_eq!(parts(&path, "msg_1:4").unwrap(), None);
    assert_eq!(parts(&path, "msg_9:0").unwrap(), None);
}

#[test]
fn a_picture_comes_by_its_place_among_the_pictures() {
    let mut db = Db::new();
    let files = json!([
        { "mime": "text/plain", "data": "bm8=" },
        { "mime": "image/png", "data": "aGk=" },
    ]);
    db.put(
        SESSION,
        "msg_1",
        "user",
        1,
        &json!({ "text": "Like this", "files": files }),
    );
    let picture = image::read(&db.transcript(), "msg_1", 0).unwrap().unwrap();
    assert_eq!(
        (picture.mime.as_str(), picture.data.as_str()),
        ("image/png", "aGk=")
    );
    assert_eq!(image::read(&db.transcript(), "msg_1", 1).unwrap(), None);
}

#[test]
fn a_long_prompt_is_read_whole() {
    let mut db = Db::new();
    let long = format!("Count the log:\n{}the end", "10:00 saved\n".repeat(900));
    db.put(SESSION, "msg_1", "user", 1, &json!({ "text": long }));
    let whole = crate::agent_conversation_detail::read(&db.transcript(), "msg_1", 6_000);
    assert_eq!(whole.unwrap().unwrap()[0].text, long);
}
