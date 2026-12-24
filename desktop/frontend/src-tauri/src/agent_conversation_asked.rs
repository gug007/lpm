//! The whole of a prompt too long for the list, which carries only its start
//! (`Body::asked`): read when it's opened, copied, or sent again.
use crate::agent_conversation::{str_of, Transcript};
use crate::agent_conversation_claude::asked as claude_asked;
use crate::agent_conversation_codex::asked as codex_asked;
use crate::agent_conversation_detail::{codex_item, each_line_with};
use crate::agent_conversation_opencode::asked as opencode_asked;
use crate::agent_conversation_opencode_detail::message as opencode_message;
use crate::agent_session_titles::AgentProvider;
use serde_json::Value;
use std::io;

/// What prompt `id` says. `None` when it isn't a prompt, or the conversation no
/// longer has it.
pub(crate) fn text(transcript: &Transcript, id: &str) -> io::Result<Option<String>> {
    let text = match transcript.provider {
        AgentProvider::Claude => claude(transcript, id)?,
        AgentProvider::Codex => codex_item(transcript, id)?
            .filter(|item| str_of(item, "type") == "UserMessage")
            .map(|item| codex_asked(&item).0),
        AgentProvider::OpenCode => {
            opencode_message(&transcript.path, id)?.map(|data| opencode_asked(&data).0)
        }
    };
    Ok(text.filter(|text| !text.is_empty()))
}

fn claude(transcript: &Transcript, id: &str) -> io::Result<Option<String>> {
    let mut found = None;
    each_line_with(transcript, id, |line| {
        let Ok(record) = serde_json::from_str::<Value>(line) else {
            return true;
        };
        if str_of(&record, "uuid") != id {
            return true;
        }
        found = claude_asked(&record);
        false
    })?;
    Ok(found)
}

#[cfg(test)]
#[path = "agent_conversation_asked_tests.rs"]
mod tests;
