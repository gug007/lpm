//! A forked Codex conversation keeps only what came after it branched: its
//! rollout names the one it came from and the record it left at, and what was
//! said until then is read from there. That one can be a fork too.
use crate::agent_conversation::str_of;
use crate::agent_last_answer_codex::codex_rollout_path;
use serde::Deserialize;
use serde_json::Value;
use std::fs::File;
use std::io::{self, BufRead, BufReader};
use std::path::{Path, PathBuf};

/// The start of a rollout, as far as a fork of it goes.
#[derive(Debug, PartialEq)]
pub(crate) struct Stretch {
    pub(crate) path: PathBuf,
    pub(crate) len: u64,
}

/// What the conversation in `rollout` held before its own records, oldest first;
/// nothing unless it's a fork.
pub(crate) fn earlier(rollout: &Path) -> Vec<Stretch> {
    let mut stretches: Vec<Stretch> = Vec::new();
    let mut branch = branch_of(rollout);
    let mut until = u64::MAX;
    while let Some((from, at)) = branch {
        until = until.min(at);
        let Some(path) = codex_rollout_path(&home_of(rollout), &from) else {
            break;
        };
        if path == rollout || stretches.iter().any(|known| known.path == path) {
            break;
        }
        let Ok(len) = bytes_before(&path, until) else {
            break;
        };
        branch = branch_of(&path);
        stretches.push(Stretch { path, len });
    }
    stretches.reverse();
    stretches
}

/// The conversation a rollout branched from, and the first record of it that it
/// doesn't have. An older Codex copies them all and names no record.
fn branch_of(rollout: &Path) -> Option<(String, u64)> {
    let mut first = Vec::new();
    BufReader::new(File::open(rollout).ok()?)
        .read_until(b'\n', &mut first)
        .ok()?;
    let record = serde_json::from_slice::<Value>(&first).ok()?;
    let meta = record.get("payload")?;
    let from = str_of(meta, "forked_from_id");
    let at = meta.get("forked_from_ordinal_exclusive")?.as_u64()?;
    (!from.is_empty()).then(|| (from.to_string(), at))
}

fn home_of(rollout: &Path) -> PathBuf {
    rollout
        .ancestors()
        .find(|dir| {
            dir.file_name()
                .is_some_and(|name| name == "sessions" || name == "archived_sessions")
        })
        .and_then(Path::parent)
        .map(Path::to_path_buf)
        .or_else(|| crate::agentdirs::codex_home().map(Path::to_path_buf))
        .unwrap_or_default()
}

/// How much of `rollout` comes before record `until`.
fn bytes_before(rollout: &Path, until: u64) -> io::Result<u64> {
    let mut reader = BufReader::with_capacity(256 << 10, File::open(rollout)?);
    let mut line = Vec::new();
    let mut len = 0;
    loop {
        line.clear();
        let read = reader.read_until(b'\n', &mut line)? as u64;
        if read == 0 || ordinal(&line).is_some_and(|at| at >= until) {
            return Ok(len);
        }
        len += read;
    }
}

/// A record's number. Codex writes it ahead of what can run to megabytes, so the
/// line's head nearly always has it whole.
fn ordinal(line: &[u8]) -> Option<u64> {
    const KEY: &str = "\"ordinal\":";
    const HEAD: usize = 96;
    #[derive(Deserialize)]
    struct Numbered {
        ordinal: Option<u64>,
    }
    let head = String::from_utf8_lossy(&line[..line.len().min(HEAD)]);
    let number = head
        .split_once(KEY)
        .and_then(|(_, rest)| rest.split_once(','))
        .and_then(|(number, _)| number.parse().ok());
    number.or_else(|| serde_json::from_slice::<Numbered>(line).ok()?.ordinal)
}

#[cfg(test)]
#[path = "agent_conversation_codex_fork_tests.rs"]
mod tests;
