//! A Claude conversation forked from one of its entries. `claude --resume
//! --fork-session` always takes the whole conversation, and the CLI's
//! `--resume-session-at` is honored only with `--print`, so lpm writes the new
//! session's transcript itself: the conversation as it stood at the end of that
//! entry's turn, under the new session id, for `claude --resume <new id>`.
use crate::agent_conversation::str_of;
use crate::agent_conversation_claude::{opens_turn, ClaudeParser};
use crate::fsatomic::Mode;
use serde_json::Value;
use std::io::Write;
use std::ops::Range;
use std::path::Path;

/// Whether `source`'s conversation can be forked from the entry `at`.
pub(crate) fn check(source: &Path, at: &str) -> Result<(), String> {
    through_turn(&read(source)?, at).map(drop)
}

/// Writes `fork_id`'s transcript at `dest` from `source`, `session_id`'s.
pub(crate) fn write(
    source: &Path,
    dest: &Path,
    session_id: &str,
    fork_id: &str,
    at: &str,
) -> Result<(), String> {
    let text = read(source)?;
    let kept = through_turn(&text, at)?;
    let old = format!("\"sessionId\":\"{session_id}\"");
    let new = format!("\"sessionId\":\"{fork_id}\"");
    crate::fsatomic::write_with(dest, Mode::Exact(0o600), |file| {
        let mut out = std::io::BufWriter::new(file);
        for (i, piece) in kept.split(&old).enumerate() {
            if i > 0 {
                out.write_all(new.as_bytes())?;
            }
            out.write_all(piece.as_bytes())?;
        }
        out.flush()
    })
    .map_err(|e| e.to_string())
}

fn read(path: &Path) -> Result<String, String> {
    std::fs::read_to_string(path).map_err(|e| e.to_string())
}

/// The transcript up to the end of the turn the entry `at` is in: up to the
/// record the next turn follows, or all of it when that turn is the last. A line
/// still being written is left out.
pub(crate) fn through_turn<'a>(text: &'a str, at: &str) -> Result<&'a str, String> {
    let whole = &text[..text.rfind('\n').map_or(0, |end| end + 1)];
    let mut parser = ClaudeParser::default();
    for line in whole.lines() {
        parser.feed(line);
    }
    let items = parser.items();
    let from = items
        .iter()
        .position(|item| item.id == at)
        .ok_or("that message isn't in the saved conversation")?;
    let Some(next) = items[from + 1..].iter().find(|item| opens_turn(item)) else {
        return Ok(whole);
    };
    let (parent, _) = record(whole, &next.id)
        .and_then(|(line, next)| record(&whole[..line.start], str_of(&next, "parentUuid")))
        .ok_or("couldn't tell where that message's turn ends")?;
    Ok(&whole[..parent.end])
}

/// The last record in `text` with `uuid`, and its line. A record follows the
/// one it continues, so the one before a turn is found just above it.
fn record(text: &str, uuid: &str) -> Option<(Range<usize>, Value)> {
    let key = format!("\"uuid\":\"{uuid}\"");
    text.rmatch_indices(&key).find_map(|(at, _)| {
        let start = text[..at].rfind('\n').map_or(0, |newline| newline + 1);
        let end = text[at..]
            .find('\n')
            .map_or(text.len(), |newline| at + newline + 1);
        let record: Value = serde_json::from_str(&text[start..end]).ok()?;
        (str_of(&record, "uuid") == uuid).then_some((start..end, record))
    })
}

#[cfg(test)]
#[path = "claude_fork_at_tests.rs"]
mod tests;
