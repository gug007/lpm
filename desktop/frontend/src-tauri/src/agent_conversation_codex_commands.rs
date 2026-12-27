//! What a command Codex ran was, and how it went.
use crate::agent_conversation::{list, str_of, ToolCall, ToolState, What};
use crate::agent_conversation_codex::settle;
use crate::agent_conversation_outcome::test_summary;
use crate::agent_conversation_ran as ran;
use crate::agent_conversation_tools::{exited, files, one_line, short_command};
use serde_json::Value;

pub(crate) fn command_run(item: &Value) -> ToolCall {
    let parsed: Vec<&Value> = list(item, "parsed_cmd").collect();
    let every = |kind: &str| !parsed.is_empty() && parsed.iter().all(|p| str_of(p, "type") == kind);
    let mut call = if every("read") {
        let paths: Vec<&str> = parsed.iter().map(|p| str_of(p, "path")).collect();
        let mut call = ToolCall::new(What::Read, "Reading", files(&paths))
            .code()
            .then("Read");
        if let [one] = paths[..] {
            call.path = absolute(one, str_of(item, "cwd"));
        }
        call
    } else if every("search") {
        ToolCall::new(
            What::Search,
            "Searching",
            one_line(str_of(parsed[0], "query")),
        )
        .code()
        .then("Searched")
    } else if every("list_files") {
        match one_line(str_of(parsed[0], "path")) {
            path if path.is_empty() => ToolCall::new(What::Search, "Listing", "files"),
            path => ToolCall::new(What::Search, "Listing", path).code(),
        }
        .then("Listed")
    } else {
        ToolCall::new(What::Run, "Running", short_command(&script(item)))
            .code()
            .then("Ran")
    };
    settle(&mut call, item);
    let tests = (call.what == What::Run && call.state != ToolState::Running)
        .then(|| test_summary(output(item)))
        .flatten();
    if let Some(tests) = tests {
        call.note = tests;
    } else if let Some(code) = item.get("exit_code").and_then(Value::as_i64) {
        if code != 0 && call.state == ToolState::Failed {
            call.note = exited(code, output(item));
        }
    } else if str_of(item, "status") == "declined" {
        call.note = "denied".into();
    }
    if let Some(ms) = ran::codex_ms(item) {
        ran::took(&mut call, ms);
    }
    call
}

/// What a command printed.
pub(crate) fn output(item: &Value) -> &str {
    ["aggregated_output", "formatted_output", "stdout"]
        .iter()
        .map(|key| str_of(item, key))
        .find(|text| !text.is_empty())
        .unwrap_or_default()
}

/// What the shell was given to run.
pub(crate) fn script(item: &Value) -> String {
    let words: Vec<&str> = list(item, "command").filter_map(Value::as_str).collect();
    match words[..] {
        [_, flag, script] if flag.starts_with('-') || flag.starts_with('/') => script.to_string(),
        _ => words.join(" "),
    }
}

/// Codex names a file as its command did, from the folder it ran in.
pub(crate) fn absolute(path: &str, cwd: &str) -> String {
    let rooted = path.starts_with(['/', '\\', '~']) || path.as_bytes().get(1) == Some(&b':');
    if rooted || cwd.is_empty() {
        return path.to_string();
    }
    format!("{}/{path}", cwd.trim_end_matches(['/', '\\']))
}
