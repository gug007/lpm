//! What reaches an agent Claude sent off, read from the agent's own transcript:
//! Claude's ask, and messages passed on later, by Claude or by the person.
//!
//! A named agent (a teammate) gets each as `<teammate-message teammate_id="…">`,
//! from `team-lead` for Claude and `user` for the person. Any other agent gets
//! one mid-turn as "The user sent a new message while you were working:" or
//! "The coordinator sent a message while you were working:", with a note to the
//! model after it that the chat leaves out.
use crate::agent_conversation::{capped, first_text, Body, PROMPT_CHARS};
use crate::agent_conversation_teammate as teammate;
use crate::prompt_origin::{PromptOrigin, Via};
use serde_json::Value;

const CLAUDE: &str = "team-lead";
const PERSON: &str = "user";
const PERSON_MIDTURN: &str = "The user sent a new message while you were working:";
const CLAUDE_MIDTURN: &str = "The coordinator sent a message while you were working:";
const NOTES: [&str; 2] = [
    "\n\nThis is how Claude Code surfaces",
    "\n\nAddress this before completing your current task.",
];

#[derive(Debug, PartialEq)]
pub(crate) struct Passed {
    pub(crate) text: String,
    /// Claude sent it, not the person.
    pub(crate) by_claude: bool,
}

pub(crate) fn by_claude() -> PromptOrigin {
    PromptOrigin {
        via: Via::Claude,
        name: None,
    }
}

/// What a user record passes on to the agent, as prompts of its own, when it's
/// one of those.
pub(crate) fn prompts(content: &Value) -> Option<Vec<Body>> {
    let prompts = passed(content)?.into_iter().map(|said| Body::Prompt {
        text: capped(&said.text, PROMPT_CHARS),
        images: 0,
        turn: None,
        origin: said.by_claude.then(by_claude),
        checkpoint: None,
    });
    Some(prompts.collect())
}

/// The messages a user record passes on to the agent, when it's one of those.
pub(crate) fn passed(content: &Value) -> Option<Vec<Passed>> {
    if let Some(messages) = teammate::delivered(content) {
        if !messages
            .iter()
            .all(|m| m.from == CLAUDE || m.from == PERSON)
        {
            return None;
        }
        let passed = messages
            .into_iter()
            .map(|m| Passed {
                by_claude: m.from == CLAUDE,
                text: m.text,
            })
            .filter(|p| !p.text.is_empty())
            .collect::<Vec<_>>();
        return (!passed.is_empty()).then_some(passed);
    }
    let text = first_text(content)?;
    let (rest, by_claude) = if let Some(rest) = text.strip_prefix(PERSON_MIDTURN) {
        (rest, false)
    } else {
        (text.strip_prefix(CLAUDE_MIDTURN)?, true)
    };
    let end = NOTES
        .iter()
        .filter_map(|note| rest.find(note))
        .min()
        .unwrap_or(rest.len());
    let text = rest[..end].trim();
    (!text.is_empty()).then(|| {
        vec![Passed {
            text: text.to_string(),
            by_claude,
        }]
    })
}

#[cfg(test)]
#[path = "agent_conversation_sidechain_tests.rs"]
mod tests;
