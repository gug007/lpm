//! How far a subagent Claude Code sent off has got while it works. Claude writes
//! each subagent's steps to a transcript of its own beside its session's,
//! <session>/subagents/agent-<id>.jsonl, and names the call that started it in
//! agent-<id>.meta.json. A Claude that writes none leaves the card as it was.
use crate::agent_conversation::{list, str_of, Body, Item, ToolCall, ToolState};
use crate::agent_conversation_tools::started;
use serde_json::Value;
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

/// The most one look reads, so a long run is caught up over a few looks.
const READ: usize = 1 << 20;
/// A subagent whose transcript isn't there yet is looked for less often.
const LOOK_AGAIN: Duration = Duration::from_secs(2);

/// One running subagent's transcript, read as it grows.
struct Follow {
    path: Option<PathBuf>,
    looked: Instant,
    offset: u64,
    /// The read ended inside a line too long to keep: the rest of it goes.
    skipping: bool,
    steps: u64,
    /// The newest step that reads as a line, by its call's id.
    newest: Option<(String, ToolCall)>,
}

impl Follow {
    fn new(path: Option<PathBuf>) -> Self {
        Self {
            path,
            looked: Instant::now(),
            offset: 0,
            skipping: false,
            steps: 0,
            newest: None,
        }
    }

    /// Reads what was written since the last look, whole lines only.
    fn catch_up(&mut self) {
        let Some(path) = &self.path else {
            return;
        };
        let Some(bytes) = read_from(path, self.offset) else {
            return;
        };
        let mut start = 0;
        if self.skipping {
            let Some(end) = bytes.iter().position(|&b| b == b'\n') else {
                self.offset += bytes.len() as u64;
                return;
            };
            start = end + 1;
            self.skipping = false;
        }
        let Some(end) = bytes[start..].iter().rposition(|&b| b == b'\n') else {
            if bytes.len() == READ {
                self.offset += bytes.len() as u64;
                self.skipping = true;
            }
            return;
        };
        let whole = &bytes[start..start + end + 1];
        for line in whole.split(|&b| b == b'\n') {
            self.line(line);
        }
        self.offset += (start + end + 1) as u64;
    }

    fn line(&mut self, line: &[u8]) {
        let text = String::from_utf8_lossy(line);
        if !text.contains("\"tool_use\"") && !text.contains("\"tool_result\"") {
            return;
        }
        let Ok(record) = serde_json::from_str::<Value>(&text) else {
            return;
        };
        let blocks = list(&record["message"], "content");
        match str_of(&record, "type") {
            "assistant" => {
                for block in blocks.filter(|b| str_of(b, "type") == "tool_use") {
                    self.steps += 1;
                    if let Some(call) = started(str_of(block, "name"), &block["input"]) {
                        self.newest = Some((str_of(block, "id").to_string(), call));
                    }
                }
            }
            "user" => {
                for block in blocks.filter(|b| str_of(b, "type") == "tool_result") {
                    if let Some((id, call)) = self.newest.as_mut() {
                        if str_of(block, "tool_use_id") == id {
                            let failed = block["is_error"].as_bool() == Some(true);
                            call.over(if failed {
                                ToolState::Failed
                            } else {
                                ToolState::Done
                            });
                        }
                    }
                }
            }
            _ => {}
        }
    }

    /// "Searching retry", "Read webhooks.mdx".
    fn now(&self) -> String {
        self.newest.as_ref().map_or_else(String::new, |(_, call)| {
            [call.verb.as_str(), call.subject.as_str()]
                .iter()
                .filter(|part| !part.is_empty())
                .copied()
                .collect::<Vec<_>>()
                .join(" ")
        })
    }
}

/// The subagents one reader follows, by the call that started each.
#[derive(Default)]
pub(crate) struct Subagents {
    follows: HashMap<String, Follow>,
}

impl Subagents {
    /// Gives each running subagent in `items`, the newest turn's, how many steps
    /// it has taken and the newest of them, and lets go of the ones that are over.
    pub(crate) fn fill(&mut self, transcript: &Path, items: &mut [Item]) {
        let running = running(items);
        self.follows
            .retain(|id, _| running.iter().any(|&at| items[at].id == *id));
        for at in running {
            let item = &mut items[at];
            let follow = self
                .follows
                .entry(item.id.clone())
                .or_insert_with(|| Follow::new(find(transcript, &item.id)));
            if follow.path.is_none() && follow.looked.elapsed() >= LOOK_AGAIN {
                *follow = Follow::new(find(transcript, &item.id));
            }
            follow.catch_up();
            let Body::Tool(call) = &mut item.body else {
                continue;
            };
            if let (Some(run), Some(_)) = (call.agent.as_mut(), &follow.path) {
                run.steps = (follow.steps > 0).then_some(follow.steps);
                run.now = follow.now();
            }
        }
    }
}

/// Whether a subagent is at work in the newest turn: its transcript is read again.
pub(crate) fn any_running(items: &[Item]) -> bool {
    !running(items).is_empty()
}

fn running(items: &[Item]) -> Vec<usize> {
    let mut found = Vec::new();
    for (at, item) in items.iter().enumerate().rev() {
        match &item.body {
            Body::Prompt { .. } | Body::Teammate { .. } => break,
            Body::Tool(call) if call.agent.is_some() && call.state == ToolState::Running => {
                found.push(at)
            }
            _ => {}
        }
    }
    found
}

/// The transcript of the subagent `call` started, in `transcript`'s session.
fn find(transcript: &Path, call: &str) -> Option<PathBuf> {
    let dir = transcript.with_extension("").join("subagents");
    fs::read_dir(dir).ok()?.flatten().find_map(|entry| {
        let path = entry.path();
        let name = path.file_name()?.to_str()?;
        let stem = name.strip_suffix(".meta.json")?;
        let meta: Value = serde_json::from_slice(&fs::read(&path).ok()?).ok()?;
        (str_of(&meta, "toolUseId") == call).then(|| path.with_file_name(format!("{stem}.jsonl")))
    })
}

fn read_from(path: &Path, offset: u64) -> Option<Vec<u8>> {
    let mut file = File::open(path).ok()?;
    file.seek(SeekFrom::Start(offset)).ok()?;
    let mut bytes = Vec::new();
    file.take(READ as u64).read_to_end(&mut bytes).ok()?;
    Some(bytes)
}

#[cfg(test)]
#[path = "agent_conversation_subagent_tests.rs"]
mod tests;
