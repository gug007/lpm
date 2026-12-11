//! The answers OpenCode gave in a session, newest first, from its database.
use crate::agent_conversation::{list, str_of};
use crate::agent_conversation_opencode::ms;
use crate::agent_last_answer::{join_answer, RecentAnswer};
use crate::agent_opencode_store::Session;
use std::io;
use std::path::Path;

const FIRST_ROWS: usize = 40;
const GROWTH: usize = 4;

pub(crate) fn opencode_answers(path: &Path, want: usize) -> io::Result<Vec<RecentAnswer>> {
    let Some(session) = Session::at(path).filter(Session::exists) else {
        return Ok(Vec::new());
    };
    let store = session.open()?;
    let end = store.undone_from().map_err(io::Error::other)?;
    let mut limit = FIRST_ROWS.max(want);
    loop {
        let (rows, more) = store.newest(end, limit).map_err(io::Error::other)?;
        let mut answers = Vec::new();
        for row in rows.iter().rev().filter(|row| row.kind == "assistant") {
            let texts = list(&row.data, "content")
                .filter(|part| str_of(part, "type") == "text")
                .map(|part| str_of(part, "text").trim().to_string())
                .filter(|text| !text.is_empty())
                .collect();
            if let Some(text) = join_answer(texts) {
                let at = ms(&row.data, "streamed").or_else(|| ms(&row.data, "created"));
                answers.push(RecentAnswer { text, at });
            }
            if answers.len() >= want {
                return Ok(answers);
            }
        }
        if !more {
            return Ok(answers);
        }
        limit = limit.saturating_mul(GROWTH);
    }
}
