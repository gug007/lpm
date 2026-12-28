//! Messages from the other Claude sessions on a team (Claude Code's teammates).
//! Claude writes each delivery as a user record of its own:
//!
//! ```text
//! Another Claude session sent a message:
//! <teammate-message teammate_id="ios-port" color="blue" summary="Port done">
//! {"type":"idle_notification","from":"ios-port","idleReason":"available","result":"…"}
//! </teammate-message>
//!
//! This came from another Claude session — not typed by your user, …
//! ```
//!
//! with one or more messages, each markdown or a JSON notice, and a note to the
//! model after them that the list leaves out.
use crate::agent_conversation::{capped, first_text, str_of, ToolCall, TEXT_CHARS};
use crate::agent_conversation_background::AWAY;
use crate::agent_conversation_tools::{stopped, REPORT_CHARS};
use crate::agentapprove::capitalized;
use serde::Serialize;
use serde_json::Value;

pub(crate) const OPENING: &str = "Another Claude session sent a message:";
pub(crate) const OPEN: &str = "<teammate-message";
const CLOSE: &str = "</teammate-message>";

#[derive(Debug, Clone, PartialEq, Serialize)]
pub(crate) struct TeammateMessage {
    /// The sender's name on the team: "ios-port".
    pub(crate) from: String,
    /// The color Claude gave the sender: "blue", "green", …
    #[serde(skip_serializing_if = "String::is_empty")]
    pub(crate) color: String,
    /// The sender's own line on what the message is about.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub(crate) summary: String,
    pub(crate) state: TeammateState,
    /// Markdown: what it wrote, the report it finished with, or why it stopped.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub(crate) text: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum TeammateState {
    /// Written to this session.
    Message,
    /// Its turn is over, and it reports how it went.
    Finished,
    /// It stopped on an error.
    Failed,
    /// Its turn is over, with nothing to say.
    Idle,
}

/// The messages a user record delivers, when teammates sent it.
pub(crate) fn delivered(content: &Value) -> Option<Vec<TeammateMessage>> {
    let text = first_text(content)?;
    if !text.starts_with(OPENING) && !text.starts_with(OPEN) {
        return None;
    }
    let mut messages = Vec::new();
    let mut rest = text;
    while let Some(at) = rest.find(OPEN) {
        let after = &rest[at + OPEN.len()..];
        let Some(end) = tag_end(after) else {
            break;
        };
        let inside = &after[end + 1..];
        let (body, next) = match inside.find(CLOSE) {
            Some(close) => (&inside[..close], &inside[close + CLOSE.len()..]),
            None => (inside, ""),
        };
        messages.push(message(&after[..end], body.trim()));
        rest = next;
    }
    (!messages.is_empty()).then_some(messages)
}

/// Where the opening tag ends: its first `>` outside a quoted value.
fn tag_end(tag: &str) -> Option<usize> {
    let mut quoted = false;
    tag.char_indices().find_map(|(at, c)| {
        match c {
            '"' => quoted = !quoted,
            '>' if !quoted => return Some(at),
            _ => {}
        }
        None
    })
}

fn message(attributes: &str, body: &str) -> TeammateMessage {
    let attribute = |name: &str| attribute(attributes, name).unwrap_or_default();
    let mut message = TeammateMessage {
        from: attribute("teammate_id"),
        color: attribute("color"),
        summary: attribute("summary"),
        state: TeammateState::Message,
        text: String::new(),
    };
    match serde_json::from_str::<Value>(body) {
        Ok(notice @ Value::Object(_)) => message.notice(&notice),
        _ => message.text = capped(body, TEXT_CHARS),
    }
    message
}

impl TeammateMessage {
    /// A notice Claude wrote on the sender's behalf. An idle one's `summary` is
    /// of the last message it sent anyone, so it isn't this one's.
    fn notice(&mut self, notice: &Value) {
        if self.from.is_empty() {
            self.from = str_of(notice, "from").to_string();
        }
        let said = ["result", "message", "content", "reason"]
            .into_iter()
            .map(|key| str_of(notice, key).trim())
            .find(|text| !text.is_empty())
            .unwrap_or_default();
        let failure = str_of(notice, "failureReason").trim();
        let kind = str_of(notice, "type");
        let (state, text) = if kind != "idle_notification" {
            let named = kind.replace('_', " ");
            let text = if said.is_empty() { named.trim() } else { said };
            (TeammateState::Message, capitalized(text))
        } else if str_of(notice, "idleReason") == "failed" || !failure.is_empty() {
            let text = if failure.is_empty() { said } else { failure };
            (TeammateState::Failed, text.to_string())
        } else if said.is_empty() {
            (TeammateState::Idle, String::new())
        } else {
            (TeammateState::Finished, said.to_string())
        };
        self.state = state;
        self.text = capped(&text, TEXT_CHARS);
    }
}

/// The call that started a teammate, once the teammate says how its turn went:
/// back, with the report it ended on, or failed. A message along the way leaves
/// it at work. A teammate woken again reports again, and its newest report wins.
pub(crate) fn came_back(call: &mut ToolCall, message: &TeammateMessage) {
    match message.state {
        TeammateState::Message => {}
        TeammateState::Failed if call.note == AWAY => {
            stopped(call);
            call.note = "failed".into();
        }
        TeammateState::Failed => {}
        TeammateState::Finished | TeammateState::Idle => {
            if call.note == AWAY {
                call.note.clear();
            }
            if let Some(run) = call.agent.as_mut().filter(|_| !message.text.is_empty()) {
                run.report = capped(&message.text, REPORT_CHARS);
            }
        }
    }
}

/// `name="value"` among a tag's attributes, its XML escapes read.
fn attribute(attributes: &str, name: &str) -> Option<String> {
    let mut rest = attributes;
    loop {
        let at = rest.find(name)?;
        let before = rest[..at].chars().next_back();
        let after = rest[at + name.len()..].trim_start();
        rest = &rest[at + name.len()..];
        if before.is_some_and(|c| !c.is_whitespace()) {
            continue;
        }
        let Some(value) = after.strip_prefix('=').map(str::trim_start) else {
            continue;
        };
        let value = value.strip_prefix('"')?;
        return Some(unescaped(&value[..value.find('"')?]));
    }
}

pub(crate) fn unescaped(value: &str) -> String {
    value
        .replace("&quot;", "\"")
        .replace("&apos;", "'")
        .replace("&#39;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&amp;", "&")
}

#[cfg(test)]
#[path = "agent_conversation_teammate_tests.rs"]
mod tests;
