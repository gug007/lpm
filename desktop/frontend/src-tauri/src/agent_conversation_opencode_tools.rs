//! How OpenCode's tool calls read as lines, in the words Claude's and Codex's
//! do. Sessions from OpenCode 1 keep the names and inputs its tools had.
use crate::agent_conversation::{capped, flag, list, str_of, AgentRun, ToolCall, ToolState, What};
use crate::agent_conversation_answers::{answers_line, Answer};
use crate::agent_conversation_background::AWAY;
use crate::agent_conversation_claude::tagged;
use crate::agent_conversation_codex::absolute;
use crate::agent_conversation_opencode::{cut_short, message, ms};
use crate::agent_conversation_outcome::test_summary;
use crate::agent_conversation_thought::{between, secs};
use crate::agent_conversation_todos::todos_of;
use crate::agent_conversation_tools::{
    command, exited, last_line, one_line, stopped, tried, REPORT_CHARS,
};
use serde_json::Value;

const DECLINED: &str = "declined this tool call";

/// The lines of one call: one for each file of a patch. None while the model is
/// still writing what it asks for.
pub(crate) fn calls(part: &Value, directory: &str) -> Vec<ToolCall> {
    let state = part.get("state").unwrap_or(&Value::Null);
    let input = state.get("input").unwrap_or(&Value::Null);
    if !input.is_object() {
        return Vec::new();
    }
    let mut calls = started(str_of(part, "name"), input, state, directory);
    for call in &mut calls {
        settle(call, part, state);
    }
    calls
}

fn started(name: &str, input: &Value, state: &Value, directory: &str) -> Vec<ToolCall> {
    let field = |key: &str| str_of(input, key);
    let path = [field("path"), field("filePath")]
        .into_iter()
        .find(|path| !path.is_empty())
        .unwrap_or_default();
    let file = |what, verb| ToolCall::file(what, verb, &absolute(path, directory));
    let call = match name {
        "shell" | "bash" => command(field("command"), field("description")),
        "read" => file(What::Read, "Reading").then("Read"),
        "edit" => changed(file(What::Edit, "Editing").then("Edited"), files(state).next()),
        "write" => wrote(file(What::Edit, "Writing").then("Wrote"), input, state),
        "patch" | "apply_patch" => return patched(input, state, directory),
        "grep" | "glob" => ToolCall::new(What::Search, "Searching", one_line(field("pattern")))
            .code()
            .then("Searched"),
        "list" => ToolCall::new(What::Search, "Listing", one_line(path))
            .code()
            .then("Listed"),
        "websearch" => {
            ToolCall::new(What::Search, "Searching the web", one_line(field("query")))
                .then("Searched the web")
        }
        "webfetch" => ToolCall::new(What::Other, "Fetching", one_line(field("url")))
            .code()
            .then("Fetched"),
        "subagent" | "task" => subagent(input),
        "skill" => {
            let skill = [field("id"), field("name")]
                .into_iter()
                .find(|skill| !skill.is_empty())
                .unwrap_or_default();
            ToolCall::new(What::Other, "Using skill", format!("/{skill}"))
                .code()
                .then("Used skill")
        }
        "question" => asked(input, state),
        "todowrite" => {
            let mut call = ToolCall::new(What::Other, "Updating the to-do list", "")
                .then("Updated the to-do list");
            call.todos = Some(todos_of(input));
            call
        }
        "execute" => ran_code(state),
        other => ToolCall::new(What::Other, "Using", other)
            .code()
            .then("Used"),
    };
    vec![call]
}

fn settle(call: &mut ToolCall, part: &Value, state: &Value) {
    match str_of(state, "status") {
        "completed" => {
            call.over(ToolState::Done);
            if sent_away(state) {
                call.note = AWAY.into();
                if call.agent.is_some() {
                    call.verb = "Started agent".into();
                }
            } else if call.what == What::Run {
                let detail = state.get("metadata").unwrap_or(&Value::Null);
                ended_as(call, detail, &output(state));
            } else if let Some(run) = call.agent.as_mut() {
                run.took = Some(secs(between(ms(part, "ran"), ms(part, "completed"))));
                run.report = capped(&report(&output(state)), REPORT_CHARS);
            }
        }
        "error" if cut_short(state) => {
            stopped(call);
            if message(state).is_some_and(|why| why.contains(DECLINED)) {
                call.note = "denied".into();
            }
        }
        "error" => {
            call.over(ToolState::Failed);
            tried(call);
            call.note = message(state)
                .and_then(last_line)
                .unwrap_or_else(|| "failed".into());
        }
        _ => call.state = ToolState::Running,
    }
}

/// How a command that printed `printed` ended: how its tests went when it ran
/// some, else what went wrong.
fn ended_as(call: &mut ToolCall, detail: &Value, printed: &str) {
    let tests = test_summary(printed);
    let code = detail.get("exit").and_then(Value::as_i64);
    let why = if flag(detail, "timeout") {
        "timed out".to_string()
    } else if let Some(signal) = detail.get("signal").and_then(Value::as_str) {
        format!("killed by {signal}")
    } else if let Some(code) = code.filter(|code| *code != 0) {
        tests.clone().unwrap_or_else(|| exited(code, printed))
    } else {
        call.note = tests.unwrap_or_default();
        return;
    };
    call.state = ToolState::Failed;
    call.note = why;
}

/// A command the person ran themselves, with `!`.
pub(crate) fn command_run(data: &Value) -> ToolCall {
    let mut call = command(str_of(data, "command"), "");
    match str_of(data, "status") {
        "running" => call.state = ToolState::Running,
        "killed" => stopped(&mut call),
        "timeout" => {
            call.over(ToolState::Failed);
            call.note = "timed out".into();
        }
        _ => {
            call.over(ToolState::Done);
            let printed = data.get("output").map_or("", |output| str_of(output, "output"));
            ended_as(&mut call, data, printed);
        }
    }
    call
}

/// The work a call sent to the background and didn't wait for, by its id.
pub(crate) fn background(part: &Value) -> Option<&str> {
    let state = part.get("state").filter(|state| sent_away(state))?;
    let detail = state.get("metadata")?;
    ["sessionID", "shellID"]
        .iter()
        .map(|key| str_of(detail, key))
        .find(|id| !id.is_empty())
}

fn sent_away(state: &Value) -> bool {
    str_of(state, "status") == "completed"
        && state
            .get("metadata")
            .is_some_and(|detail| str_of(detail, "status") == "running")
}

/// The call once the work it sent away is over.
pub(crate) fn came_back(call: &mut ToolCall, detail: &Value, text: &str) {
    call.note = String::new();
    if call.agent.is_some() {
        call.verb = "Ran agent".into();
    }
    if matches!(str_of(detail, "state"), "cancelled" | "interrupted" | "killed") {
        stopped(call);
        return;
    }
    if let Some(run) = call.agent.as_mut() {
        run.report = capped(&report(text), REPORT_CHARS);
        if str_of(detail, "state") == "error" {
            call.over(ToolState::Failed);
            call.note = "failed".into();
        }
        return;
    }
    ended_as(call, detail, &report(text));
}

/// What a turn that takes finished work up says it's about.
pub(crate) fn ended(source: &str, about: &str, detail: &Value) -> String {
    let kind = match source {
        "subagent" => "Background agent",
        _ => "Background command",
    };
    let failed = detail
        .get("exit")
        .and_then(Value::as_i64)
        .is_some_and(|code| code != 0);
    let how = match str_of(detail, "state") {
        "cancelled" | "interrupted" | "killed" => "was stopped",
        "error" => "failed",
        _ if failed => "failed",
        _ => "finished",
    };
    match one_line(about) {
        about if about.is_empty() => format!("{kind} {how}"),
        about => format!("{kind} \"{about}\" {how}"),
    }
}

/// What a call printed or returned, without the line that says how it exited.
pub(crate) fn output(state: &Value) -> String {
    let said: Vec<&str> = list(state, "content")
        .map(|part| str_of(part, "text"))
        .filter(|text| !text.trim().is_empty())
        .collect();
    let said = match said[..] {
        [ref printed @ .., how] if !printed.is_empty() && how.starts_with("Exited with code ") => {
            printed.to_vec()
        }
        _ => said,
    };
    said.join("\n")
}

/// What an agent reported, out of the tags OpenCode hands it over in.
pub(crate) fn report(text: &str) -> String {
    if let Some(inner) = tagged(text, "task_result") {
        return inner.trim().into();
    }
    let text = text.trim();
    let inner = text.strip_prefix('<').and_then(|rest| {
        let (tag, inner) = rest.split_once(">\n")?;
        let name = tag.split_whitespace().next()?;
        inner.trim_end().strip_suffix(&format!("</{name}>"))
    });
    inner.unwrap_or(text).trim().into()
}

/// The files a call changed, with the lines of each.
pub(crate) fn files(state: &Value) -> impl Iterator<Item = &Value> {
    list(state.get("metadata").unwrap_or(&Value::Null), "files")
}

fn changed(mut call: ToolCall, file: Option<&Value>) -> ToolCall {
    let lines = |key: &str| {
        let count = file?.get(key)?.as_u64()?;
        usize::try_from(count).ok()
    };
    (call.added, call.removed) = (lines("additions"), lines("deletions"));
    call
}

fn wrote(mut call: ToolCall, input: &Value, state: &Value) -> ToolCall {
    let file = files(state).next();
    if file.is_some() {
        call = changed(call, file);
    }
    if output(state).starts_with("Created") {
        call = call.then("Created");
        call.added = Some(str_of(input, "content").lines().count());
        call.removed = None;
    }
    call
}

fn patched(input: &Value, state: &Value, directory: &str) -> Vec<ToolCall> {
    let done: Vec<ToolCall> = files(state)
        .map(|file| {
            let call = patch_line(str_of(file, "status"), str_of(file, "file"), directory);
            changed(call, Some(file))
        })
        .collect();
    if !done.is_empty() {
        return done;
    }
    let named: Vec<ToolCall> = str_of(input, "patchText")
        .lines()
        .filter_map(|line| {
            let (kind, path) = line.strip_prefix("*** ")?.split_once(" File: ")?;
            Some(patch_line(kind, path.trim(), directory))
        })
        .collect();
    if named.is_empty() {
        return vec![ToolCall::new(What::Edit, "Editing", "files").then("Edited")];
    }
    named
}

fn patch_line(kind: &str, path: &str, directory: &str) -> ToolCall {
    let (doing, done) = match kind {
        "added" | "Add" => ("Creating", "Created"),
        "deleted" | "Delete" => ("Deleting", "Deleted"),
        _ => ("Editing", "Edited"),
    };
    ToolCall::file(What::Edit, doing, &absolute(path, directory)).then(done)
}

fn subagent(input: &Value) -> ToolCall {
    let task = one_line(str_of(input, "description"));
    let mut call = ToolCall::new(What::Other, "Running agent", task).then("Ran agent");
    let kind = ["agent", "subagent_type"]
        .iter()
        .map(|key| str_of(input, key))
        .find(|kind| !kind.is_empty());
    call.agent = Some(AgentRun {
        kind: kind.unwrap_or_default().to_string(),
        ..AgentRun::default()
    });
    call
}

fn asked(input: &Value, state: &Value) -> ToolCall {
    let first = list(input, "questions").next();
    let question = one_line(first.map_or("", |question| str_of(question, "question")));
    let mut call = ToolCall::new(What::Other, "Asking", question).then("Asked");
    let answers = answers(input, state);
    let answers: Vec<Answer> = answers
        .iter()
        .map(|(question, answer)| {
            let text = str_of(question, "question");
            let header = str_of(question, "header").trim();
            Answer {
                question: text,
                label: if header.is_empty() { text } else { header },
                answer,
            }
        })
        .collect();
    if !answers.is_empty() {
        call.note = answers_line(&answers);
    }
    call
}

/// Each question that was asked, with what was picked for it.
pub(crate) fn answers<'a>(input: &'a Value, state: &Value) -> Vec<(&'a Value, String)> {
    let detail = state.get("metadata").unwrap_or(&Value::Null);
    list(input, "questions")
        .zip(list(detail, "answers"))
        .map(|(question, picked)| {
            let picked: Vec<&str> = picked
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(Value::as_str)
                .collect();
            (question, picked.join(", "))
        })
        .filter(|(_, picked)| !picked.is_empty())
        .collect()
}

/// A script that calls tools: it reads as the tools it called.
fn ran_code(state: &Value) -> ToolCall {
    let detail = state.get("metadata").unwrap_or(&Value::Null);
    let mut tools: Vec<&str> = Vec::new();
    for call in list(detail, "toolCalls") {
        let tool = str_of(call, "tool");
        if !tool.is_empty() && !tools.contains(&tool) {
            tools.push(tool);
        }
    }
    if tools.is_empty() {
        return ToolCall::new(What::Other, "Running a script", "").then("Ran a script");
    }
    ToolCall::new(What::Other, "Using", one_line(&tools.join(", ")))
        .code()
        .then("Used")
}

#[cfg(test)]
#[path = "agent_conversation_opencode_tools_tests.rs"]
mod tests;
