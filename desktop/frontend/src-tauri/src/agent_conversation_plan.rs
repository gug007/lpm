//! The plan a Claude Code turn puts up for approval. Plan mode keeps the plan in
//! a file of its own, and the ExitPlanMode call is saved without it, or with the
//! file as it was before the writes sent alongside the call landed. Until the
//! call's result carries the plan, it is what the turn wrote to that file.
use crate::agent_conversation::{capped, list, str_of, ToolCall, Transcript};
use crate::agent_conversation_detail::each_line_with;
use crate::agent_conversation_tools::PLAN_CHARS;
use serde_json::Value;
use std::io;

#[derive(Default)]
pub(crate) struct PlanFile {
    /// Where plan mode keeps the plan, as its reminders name it.
    path: Option<String>,
    /// What the file holds after the writes read so far; `None` when one of them
    /// couldn't be followed.
    text: Option<String>,
    /// Whether the file was written since a plan was last put up.
    fresh: bool,
    /// The call that put the plan up, until its result.
    asked: Option<String>,
}

impl PlanFile {
    /// Plan mode's reminders say where the plan is kept.
    pub(crate) fn named(&mut self, attachment: &Value) {
        let Some(path) = attachment.get("planFilePath").and_then(Value::as_str) else {
            return;
        };
        if self.path.as_deref() != Some(path) {
            self.path = Some(path.to_string());
            self.text = None;
        }
    }

    pub(crate) fn started(&mut self, name: &str, id: &str, input: &Value, call: &mut ToolCall) {
        if name == "ExitPlanMode" {
            self.asked = Some(id.to_string());
            call.plan = self.put_up(&call.plan);
        } else {
            self.wrote(name, input);
        }
    }

    /// The plan as approved, from the result of the call that put it up.
    pub(crate) fn settled(&mut self, id: &str, detail: Option<&Value>, call: &mut ToolCall) {
        if self.asked.as_deref() != Some(id) {
            return;
        }
        self.asked = None;
        if let Some(plan) = approved(detail) {
            call.plan = plan;
        }
    }

    /// The plan a call given `given` puts up.
    fn put_up(&mut self, given: &str) -> String {
        let fresh = std::mem::take(&mut self.fresh);
        match self.text.as_deref().map(str::trim) {
            Some(text) if fresh && !text.is_empty() => capped(text, PLAN_CHARS),
            _ if given.is_empty() => capped(self.current().trim(), PLAN_CHARS),
            _ => given.to_string(),
        }
    }

    fn wrote(&mut self, name: &str, input: &Value) {
        let path = str_of(input, "file_path");
        if path.is_empty() || self.path.as_deref() != Some(path) {
            return;
        }
        match name {
            "Write" => self.text = Some(str_of(input, "content").to_string()),
            "Edit" => self.edit(input),
            "MultiEdit" => list(input, "edits").for_each(|edit| self.edit(edit)),
            _ => return,
        }
        self.fresh = true;
    }

    fn edit(&mut self, edit: &Value) {
        let (old, new) = (str_of(edit, "old_string"), str_of(edit, "new_string"));
        self.text = self
            .text
            .take()
            .filter(|text| !old.is_empty() && text.contains(old))
            .map(
                |text| match edit.get("replace_all").and_then(Value::as_bool) {
                    Some(true) => text.replace(old, new),
                    _ => text.replacen(old, new, 1),
                },
            );
    }

    /// The plan as the turn left it, read from its file when the writes to it
    /// couldn't be followed: it was written before this was read from.
    fn current(&self) -> String {
        match (&self.text, &self.path) {
            (Some(text), _) => text.clone(),
            (None, Some(path)) => std::fs::read_to_string(path).unwrap_or_default(),
            (None, None) => String::new(),
        }
    }
}

/// The plan in a put-up call's result, as it was approved.
pub(crate) fn approved(detail: Option<&Value>) -> Option<String> {
    let plan = detail?.get("plan")?.as_str()?.trim();
    (!plan.is_empty()).then(|| capped(plan, PLAN_CHARS))
}

/// The plan call `id` put up, read from the start of the conversation up to it.
pub(crate) fn put_up(transcript: &Transcript, id: &str) -> io::Result<String> {
    let mut plan = PlanFile::default();
    let mut found = String::new();
    each_line_with(transcript, "", |line| {
        let concerns = line.contains(id)
            || line.contains("\"planFilePath\"")
            || line.contains("\"ExitPlanMode\"")
            || plan.path.as_deref().is_some_and(|path| line.contains(path));
        let Some(record) = concerns
            .then(|| serde_json::from_str::<Value>(line).ok())
            .flatten()
        else {
            return true;
        };
        if let Some(attachment) = record.get("attachment") {
            plan.named(attachment);
        }
        let Some(message) = record.get("message") else {
            return true;
        };
        for block in list(message, "content").filter(|b| str_of(b, "type") == "tool_use") {
            let (name, input) = (
                str_of(block, "name"),
                block.get("input").unwrap_or(&Value::Null),
            );
            if str_of(block, "id") == id {
                found = plan.put_up(&capped(str_of(input, "plan").trim(), PLAN_CHARS));
                return false;
            }
            if name == "ExitPlanMode" {
                plan.fresh = false;
            } else {
                plan.wrote(name, input);
            }
        }
        true
    })?;
    Ok(found)
}

#[cfg(test)]
#[path = "agent_conversation_plan_tests.rs"]
mod tests;
