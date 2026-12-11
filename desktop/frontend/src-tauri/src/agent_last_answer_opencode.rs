//! The answers OpenCode gave in a session, newest first, from its database.
use crate::agent_conversation::{list, str_of};
use crate::agent_conversation_opencode::ms;
use crate::agent_last_answer::{join_answer, RecentAnswer};
use crate::agent_opencode_store::Session;
use serde_json::Value;
use std::io;
use std::path::Path;

pub(crate) fn opencode_answers(path: &Path, want: usize) -> io::Result<Vec<RecentAnswer>> {
    let mut answers = Vec::new();
    let Some(session) = Session::at(path) else {
        return Ok(answers);
    };
    let Ok(store) = session.open() else {
        return Ok(answers);
    };
    if store.directory().is_err() {
        return Ok(answers);
    }
    let end = store.undone_from().map_err(io::Error::other)?;
    let each = |data: &Value| {
        let texts = list(data, "content")
            .filter(|part| str_of(part, "type") == "text")
            .map(|part| str_of(part, "text").trim().to_string())
            .filter(|text| !text.is_empty())
            .collect();
        if let Some(text) = join_answer(texts) {
            let at = ms(data, "streamed").or_else(|| ms(data, "created"));
            answers.push(RecentAnswer { text, at });
        }
        answers.len() < want
    };
    store
        .answers(store.id(), end, each)
        .map_err(io::Error::other)?;
    Ok(answers)
}
