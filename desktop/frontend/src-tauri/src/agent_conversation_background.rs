//! Work Claude Code sent to the background, a subagent or a command, ends after
//! its call did: the CLI tells the session in a `<task-notification>` that
//! names the call, says how the work ended and holds what a subagent reported.
use crate::agent_conversation::{capped, first_text, flag, str_of, ToolCall};
use crate::agent_conversation_claude::tagged;
use crate::agent_conversation_teammate::unescaped;
use crate::agent_conversation_thought::secs;
use crate::agent_conversation_tools::{exited, stopped, REPORT_CHARS};
use serde_json::Value;
use std::collections::HashMap;

pub(crate) const OPEN: &str = "<task-notification";
/// The result of a subagent whose report came as a message.
const SENT: &str = "This agent's report was delivered to you as a message";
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

/// The reports subagents sent the session as messages, by the subagent. The
/// notification that follows one says only that it was sent.
#[derive(Default)]
pub(crate) struct HandedBack(HashMap<String, String>);

impl HandedBack {
    /// Keeps the report `record`, a user record or a queued one, delivers.
    pub(crate) fn take(&mut self, record: &Value) {
        if let Some((agent, report)) = handed_back(record) {
            self.0.insert(agent.into(), capped(report, REPORT_CHARS));
        }
    }
}

fn handed_back(record: &Value) -> Option<(&str, &str)> {
    let origin = record.get("origin").filter(|o| flag(o, "handback"))?;
    let report = str_of(origin, "handbackReportText").trim();
    (!report.is_empty()).then(|| (str_of(origin, "from"), report))
}

/// The whole report of subagent `agent` that `record` delivers, as a message or
/// in the notification that it ended.
pub(crate) fn report_in(record: &Value, agent: &str) -> Option<String> {
    let queued = record.get("attachment");
    if let Some((from, report)) = handed_back(queued.unwrap_or(record)) {
        return (from == agent).then(|| report.into());
    }
    let content = match queued {
        Some(queued) => queued.get("prompt"),
        None => record.get("message").and_then(|m| m.get("content")),
    };
    let text = notification(content?).filter(|text| tag(text, "task-id") == agent)?;
    let report = tag(text, "result");
    (!report.is_empty() && !report.starts_with(SENT)).then(|| written(report))
}

/// The call once the work it sent off is over: a subagent with what it
/// reported, how long it took and its steps, and work that failed or was
/// stopped as failed. One still "running" waits on work of its own.
pub(crate) fn came_back(call: &mut ToolCall, text: &str, handed: &HandedBack) {
    if let Some(run) = call.agent.as_mut() {
        let report = tag(text, "result");
        if !report.starts_with(SENT) {
            if !report.is_empty() {
                run.report = capped(&written(report), REPORT_CHARS);
            }
        } else if let Some(report) = handed.0.get(tag(text, "task-id")) {
            run.report = report.clone();
        }
        let after = text.rfind("</result>").map_or(text, |end| &text[end..]);
        let usage = tag(after, "usage");
        run.steps = tag(usage, "tool_uses").parse().ok().or(run.steps);
        run.took = tag(usage, "duration_ms")
            .parse()
            .ok()
            .map(secs)
            .or(run.took);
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
        return Some(written(said));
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

const ENTITIES: &[&str] = &["&lt;", "&gt;", "&amp;", "&quot;", "&apos;", "&#39;"];

/// A tag's text as it was written: Claude Code puts entities in place of its
/// "<", ">" and "&". Text that still has one is from a version that didn't, and
/// an entity in it is the agent's own.
fn written(text: &str) -> String {
    let bare = |at: usize| !ENTITIES.iter().any(|e| text[at..].starts_with(e));
    if text.contains(['<', '>']) || text.match_indices('&').any(|(at, _)| bare(at)) {
        text.into()
    } else {
        unescaped(text)
    }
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
