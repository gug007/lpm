//! Work Claude Code sent to the background, a subagent or a command, ends after
//! its call did: the CLI tells the session in a `<task-notification>` that
//! names the call, says how the work ended and holds what a subagent reported.
use crate::agent_conversation::{capped, first_text, ToolCall};
use crate::agent_conversation_claude::tagged;
use crate::agent_conversation_thought::secs;
use crate::agent_conversation_tools::{exited, stopped, REPORT_CHARS};
use serde_json::Value;

pub(crate) const OPEN: &str = "<task-notification";
/// What a call sent to the background says until it's back.
pub(crate) const AWAY: &str = "in the background";

/// The notification a user record is, when it's one.
pub(crate) fn notification(content: &Value) -> Option<&str> {
    first_text(content).filter(|text| text.starts_with(OPEN))
}

/// The call a notification is about.
pub(crate) fn call_id(text: &str) -> Option<&str> {
    tagged(text, "tool-use-id").map(str::trim)
}

/// The call once the work it sent off is over: a subagent with what it
/// reported, how long it took and its steps, and work that failed or was
/// stopped as failed. One still "running" waits on work of its own.
pub(crate) fn came_back(call: &mut ToolCall, text: &str) {
    if let Some(run) = call.agent.as_mut() {
        let report = tag(text, "result");
        if !report.is_empty() {
            run.report = capped(report, REPORT_CHARS);
        }
        let after = text.rfind("</result>").map_or(text, |end| &text[end..]);
        let usage = tag(after, "usage");
        run.steps = tag(usage, "tool_uses").parse().ok().or(run.steps);
        run.took = tag(usage, "duration_ms").parse().ok().map(secs).or(run.took);
    }
    match tag(text, "status") {
        "completed" if call.agent.is_some() && call.note == AWAY => call.note.clear(),
        "failed" => {
            stopped(call);
            call.note = exit_code(tag(text, "summary"))
                .map_or_else(|| "failed".into(), |code| exited(code, ""));
        }
        "killed" | "stopped" => stopped(call),
        _ => {}
    }
}

/// What a notification says happened, as a line: "Background command "Run the
/// tests" completed (exit code 0)". None when it says neither that nor how the
/// work ended.
pub(crate) fn summary(text: &str) -> Option<String> {
    let said = tag(text, "summary");
    if !said.is_empty() {
        return Some(said.into());
    }
    Some(match tag(text, "status") {
        "" => return None,
        "failed" => "A background task failed".into(),
        "killed" | "stopped" => "A background task was stopped".into(),
        _ => "A background task finished".into(),
    })
}

fn tag<'a>(text: &'a str, name: &str) -> &'a str {
    tagged(text, name).unwrap_or_default().trim()
}

/// "… failed with exit code 2" → "2".
fn exit_code(summary: &str) -> Option<&str> {
    let rest = &summary[summary.find("exit code ")? + "exit code ".len()..];
    let end = rest
        .find(|c: char| !c.is_ascii_digit() && c != '-')
        .unwrap_or(rest.len());
    (end > 0).then(|| &rest[..end])
}

#[cfg(test)]
#[path = "agent_conversation_background_tests.rs"]
mod tests;
