//! What one of OpenCode's tool calls was given and what came back, read when
//! its line is opened.
use crate::agent_conversation::{first_of, list, str_of};
use crate::agent_conversation_codex_commands::absolute;
use crate::agent_conversation_detail::{ending_part, part, pretty, questions, todos, Part, Style};
use crate::agent_conversation_opencode::message as why;
use crate::agent_conversation_opencode_tools::{answers, background, files, output, report};
use crate::agent_conversation_proposal::proposed;
use crate::agent_opencode_store::{Session, Store};
use serde_json::{json, Value};
use std::io;
use std::path::Path;

/// Message `id` of the session `path` names.
pub(crate) fn message(path: &Path, id: &str) -> io::Result<Option<Value>> {
    let session = Session::at(path).ok_or(io::ErrorKind::InvalidInput)?;
    let found = session.open()?.message(id).map_err(io::Error::other)?;
    Ok(found.map(|row| row.data))
}

/// The parts of entry `id`: the message it's in, its place there after a `:`,
/// and the file of a patch after a `#`.
pub(crate) fn parts(path: &Path, id: &str) -> io::Result<Option<Vec<Part>>> {
    let session = Session::at(path).ok_or(io::ErrorKind::InvalidInput)?;
    let store = session.open()?;
    read(&store, id).map_err(io::Error::other)
}

fn read(store: &Store, id: &str) -> rusqlite::Result<Option<Vec<Part>>> {
    let (whole, file) = match id.split_once('#') {
        Some((whole, file)) => (whole, file.parse().unwrap_or(0)),
        None => (id, 0),
    };
    let (message, place) = match whole.split_once(':') {
        Some((message, place)) => (message, place.parse::<usize>().ok()),
        None => (whole, None),
    };
    let Some(row) = store.message(message)? else {
        return Ok(None);
    };
    let Some(place) = place else {
        return Ok(Some(match row.kind.as_str() {
            "shell" => own_command(&row.data),
            _ => Vec::new(),
        }));
    };
    let Some(call) = list(&row.data, "content").nth(place) else {
        return Ok(None);
    };
    if str_of(call, "type") != "tool" {
        return Ok(Some(Vec::new()));
    }
    let mut parts = call_parts(call, file, &store.directory()?);
    if let Some(work) = background(call) {
        // What it was told at once is only that it's on its way.
        parts.retain(|part| part.label != OUTPUT);
        if let Some(back) = store.came_back(work)? {
            let style = match str_of(call, "name") {
                "subagent" | "task" => Style::Markdown,
                _ => Style::Code,
            };
            parts.extend(ending_part(OUTPUT, style, &report(str_of(&back, "text"))));
        }
    }
    Ok(Some(parts))
}

const OUTPUT: &str = "Output";

fn own_command(data: &Value) -> Vec<Part> {
    let printed = data
        .get("output")
        .map_or("", |output| str_of(output, "output"));
    let command = part("Command", Style::Code, str_of(data, "command"));
    command
        .into_iter()
        .chain(ending_part(OUTPUT, Style::Code, printed))
        .collect()
}

fn call_parts(call: &Value, file: usize, directory: &str) -> Vec<Part> {
    let state = call.get("state").unwrap_or(&Value::Null);
    let input = state.get("input").unwrap_or(&Value::Null);
    let field = |key: &str| str_of(input, key);
    let name = str_of(call, "name");
    let status = str_of(state, "status");
    let (over, failed) = (status == "completed", status == "error");
    let path = first_of(input, &["path", "filePath"]).unwrap_or_default();
    let mut parts: Vec<Part> = Vec::new();
    let mut style = Style::Code;
    let mut shows_output = true;
    match name {
        "shell" | "bash" => parts.extend(part("Command", Style::Code, field("command"))),
        "read" => {
            parts.extend(part("File", Style::Code, path));
            // What a file holds is a tap away in the file itself.
            shows_output = false;
        }
        "edit" | "write" | "patch" | "apply_patch" => {
            let changed = files(state).nth(file);
            let path = changed.map_or(path, |changed| str_of(changed, "file"));
            parts.extend(part("File", Style::Code, path));
            let diff = changed.map_or("", |changed| hunks(str_of(changed, "patch")));
            match part("", Style::Diff, diff) {
                Some(diff) => parts.push(diff),
                None if !failed => parts.extend(proposal(name, path, input, directory)),
                None => {}
            }
            shows_output = false;
        }
        "grep" | "glob" => parts.extend(part("Pattern", Style::Code, field("pattern"))),
        "list" => parts.extend(part("Folder", Style::Code, path)),
        "websearch" => {
            parts.extend(part("Search", Style::Markdown, field("query")));
            style = Style::Markdown;
        }
        "webfetch" => {
            parts.extend(part("Page", Style::Code, field("url")));
            style = Style::Markdown;
        }
        "subagent" | "task" => {
            parts.extend(part("Task", Style::Markdown, field("prompt")));
            if over {
                parts.extend(ending_part(
                    OUTPUT,
                    Style::Markdown,
                    &report(&output(state)),
                ));
            }
            shows_output = false;
        }
        "question" => {
            parts.extend(part("", Style::Markdown, &answered(input, state)));
            shows_output = false;
        }
        "todowrite" => {
            parts.extend(part("", Style::Markdown, &todos(input)));
            shows_output = false;
        }
        "skill" => shows_output = false,
        "execute" => parts.extend(part("Script", Style::Code, field("code"))),
        _ if input.as_object().is_some_and(|fields| !fields.is_empty()) => {
            parts.extend(part("Input", Style::Code, &pretty(input)));
        }
        _ => {}
    }
    if over && shows_output {
        parts.extend(ending_part(OUTPUT, style, &output(state)));
    }
    if failed {
        parts.extend(ending_part(OUTPUT, Style::Code, &output(state)));
        parts.extend(ending_part(
            "Error",
            Style::Code,
            why(state).unwrap_or_default(),
        ));
    }
    parts
}

/// What a call that changes a file will do: the question it waits on is about that.
fn proposal(name: &str, path: &str, input: &Value, directory: &str) -> Option<Part> {
    let path = absolute(path, directory);
    let field = |key: &str| str_of(input, key);
    match name {
        "edit" => {
            let edit = json!({
                "file_path": path,
                "old_string": field("oldString"),
                "new_string": field("newString"),
            });
            proposed("Edit", &edit)
        }
        "write" => part("Contents", Style::Code, field("content")),
        _ => part("", Style::Code, field("patchText")),
    }
}

/// A patch from its first hunk on, past the lines that name its file.
fn hunks(patch: &str) -> &str {
    match patch.starts_with("@@") {
        true => patch,
        false => patch.find("\n@@").map_or("", |at| &patch[at + 1..]),
    }
}

fn answered(input: &Value, state: &Value) -> String {
    let answers = answers(input, state);
    if answers.is_empty() {
        return questions(input);
    }
    answers
        .iter()
        .map(|(question, answer)| format!("**{}**\n{answer}", str_of(question, "question")))
        .collect::<Vec<_>>()
        .join("\n\n")
}

#[cfg(test)]
#[path = "agent_conversation_opencode_detail_tests.rs"]
mod tests;
