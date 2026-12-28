//! How far a subagent Claude Code sent off has got while it works. Claude writes
//! each subagent's steps to a transcript of its own beside its session's,
//! <session>/subagents/agent-<id>.jsonl, and names the call that started it in
//! agent-<id>.meta.json, which says `finished` once it's over. A Claude that
//! writes none leaves the card as it was.
//!
//! A subagent sent to the background works on past the turn that sent it, so
//! every one still out is followed, whichever turn it's in.
use crate::agent_conversation::{list, str_of, Body, Item, ToolCall, ToolState};
use crate::agent_conversation_background::AWAY;
use crate::agent_conversation_tools::started;
use crate::agent_conversation_workflow::Run;
use crate::claude_dirs::modified;
use crate::claude_runner::Runner;
use serde_json::Value;
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{BufRead, BufReader, Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

/// The most one read takes. A look after the first is one read, so a long run is
/// caught up over a few of them.
const READ: usize = 1 << 20;
/// A subagent whose transcript isn't there yet is looked for less often, and
/// whether one is over is asked as often.
pub(crate) const LOOK_AGAIN: Duration = Duration::from_secs(2);
/// A subagent that wrote nothing for this long was left behind by a session
/// that ended without hearing back from it, when nothing says so sooner.
const QUIET: Duration = Duration::from_secs(30 * 60);

/// A file read as it grows, whole lines only.
#[derive(Default)]
pub(crate) struct Tail {
    offset: u64,
    /// How long the file was when a read found no whole line past `offset`.
    dry: u64,
    /// The read ended inside a line too long to keep: the rest of it goes.
    skipping: bool,
}

impl Tail {
    /// The whole lines written since the last read.
    pub(crate) fn read(&mut self, path: &Path) -> Vec<u8> {
        let Some(mut bytes) = read_from(path, self.offset) else {
            return Vec::new();
        };
        let mut start = 0;
        if self.skipping {
            let Some(end) = bytes.iter().position(|&b| b == b'\n') else {
                self.offset += bytes.len() as u64;
                return Vec::new();
            };
            start = end + 1;
            self.skipping = false;
        }
        let Some(end) = bytes[start..].iter().rposition(|&b| b == b'\n') else {
            let read = self.offset + bytes.len() as u64;
            if bytes.len() == READ {
                self.offset = read;
                self.skipping = true;
            } else {
                self.dry = read;
            }
            return Vec::new();
        };
        self.offset += (start + end + 1) as u64;
        bytes.truncate(start + end + 1);
        bytes.drain(..start);
        bytes
    }

    /// The file grew past what was read.
    pub(crate) fn behind(&self, path: &Path) -> bool {
        fs::metadata(path).is_ok_and(|meta| ![self.offset, self.dry].contains(&meta.len()))
    }
}

/// One subagent's transcript, read as it grows.
#[derive(Default)]
struct Follow {
    path: Option<PathBuf>,
    looked: Option<Instant>,
    /// It was read to its end once, so its steps never climb from an old count.
    caught_up: bool,
    tail: Tail,
    steps: u64,
    /// Its context as its newest turn left it.
    tokens: Option<u64>,
    /// The newest step that reads as a line, by its call's id.
    newest: Option<(String, ToolCall)>,
    finished: bool,
    /// Left behind, going by when it last wrote.
    quiet: bool,
    wrote: Option<SystemTime>,
}

impl Follow {
    /// Looks again for a transcript that wasn't there, and asks whether the
    /// subagent is over, at most every `LOOK_AGAIN`. `sent` is when its call
    /// was made.
    fn look(&mut self, transcript: &Path, call: &str, sent: Option<i64>, runner: &mut Runner) {
        if self.finished || self.looked.is_some_and(|at| at.elapsed() < LOOK_AGAIN) {
            return;
        }
        self.looked = Some(Instant::now());
        if self.path.is_none() {
            self.path = find(transcript, call);
        }
        self.wrote = self.path.as_deref().and_then(modified);
        self.finished = self.path.as_deref().is_some_and(finished);
        let since = self.wrote.or_else(|| sent.and_then(moment));
        self.quiet = !self.finished && (quiet_since(since) || runner.left(transcript, since));
    }

    /// Whether a look now could find more: its transcript grew past what was
    /// read, or it's time to look for it or ask whether it's over. One that was
    /// left behind is back at work once it writes again.
    fn moved(&self) -> bool {
        if self.finished {
            return false;
        }
        let path = self.path.as_deref();
        if path.is_some_and(|path| self.tail.behind(path)) {
            return true;
        }
        if self.quiet {
            return path.and_then(modified) != self.wrote;
        }
        self.looked.is_none_or(|at| at.elapsed() >= LOOK_AGAIN)
    }

    /// Reads what was written since the last look, whole lines only.
    fn catch_up(&mut self) {
        let Some(path) = self.path.clone() else {
            return;
        };
        let once = std::mem::replace(&mut self.caught_up, true);
        loop {
            for line in self.tail.read(&path).split(|&b| b == b'\n') {
                self.line(line);
            }
            if once || !self.tail.behind(&path) {
                return;
            }
        }
    }

    fn line(&mut self, line: &[u8]) {
        let text = String::from_utf8_lossy(line);
        if !text.contains("\"tool_use\"")
            && !text.contains("\"tool_result\"")
            && !text.contains("\"usage\"")
        {
            return;
        }
        let Ok(record) = serde_json::from_str::<Value>(&text) else {
            return;
        };
        let blocks = list(&record["message"], "content");
        match str_of(&record, "type") {
            "assistant" => {
                self.tokens = context(&record["message"]["usage"]).or(self.tokens);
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

/// What a turn read and wrote, as Claude Code counts an agent's tokens.
fn context(usage: &Value) -> Option<u64> {
    let fields = [
        "input_tokens",
        "cache_creation_input_tokens",
        "cache_read_input_tokens",
        "output_tokens",
    ];
    let counts: Vec<u64> = fields
        .iter()
        .filter_map(|f| usage.get(*f).and_then(Value::as_u64))
        .collect();
    (!counts.is_empty()).then(|| counts.iter().sum())
}

/// The subagents one reader follows, by the call that started each.
#[derive(Default)]
pub(crate) struct Subagents {
    follows: HashMap<String, Follow>,
    workflows: HashMap<String, Run>,
    runner: Runner,
}

impl Subagents {
    /// Gives each subagent in `items` that's still out how many steps it has
    /// taken and the newest of them, and whether it's over though the session
    /// hasn't heard yet.
    pub(crate) fn fill(&mut self, transcript: &Path, items: &mut [Item]) {
        for at in out(items) {
            let Item { id, at, body } = &mut items[at];
            let Body::Tool(call) = body else {
                continue;
            };
            // One its turn still waits on is only in a long step: a turn that's
            // over says by itself that its agent was cut off.
            let waited_on = call.note != AWAY;
            let Some(run) = call.agent.as_mut() else {
                continue;
            };
            if !run.workflow.is_empty() {
                let workflow = self.workflows.entry(id.clone()).or_default();
                workflow.look(transcript, &run.workflow, *at, &mut self.runner);
                run.ended = workflow.ended;
                run.quiet = workflow.ended;
                run.now = workflow.now();
                continue;
            }
            let follow = self.follows.entry(id.clone()).or_default();
            follow.look(transcript, id, *at, &mut self.runner);
            follow.catch_up();
            run.quiet = follow.quiet && !waited_on;
            run.ended = follow.finished || run.quiet;
            if follow.path.is_some() {
                run.steps = (follow.steps > 0).then_some(follow.steps);
                run.tokens = follow.tokens;
                run.now = follow.now();
            }
        }
    }

    /// Lets go of every subagent but those of `items` that are still out.
    pub(crate) fn keep(&mut self, items: &[Item]) {
        let out = out(items);
        let kept = |id: &String| out.iter().any(|&at| items[at].id == *id);
        self.follows.retain(|id, _| kept(id));
        self.workflows.retain(|id, _| kept(id));
    }

    /// Whether a subagent still at work may have got further since the last
    /// fill, so the conversation is read again.
    pub(crate) fn moved(&self) -> bool {
        self.follows.values().any(Follow::moved) || self.workflows.values().any(Run::moved)
    }
}

/// A subagent's call whose agent is still out: at work, or sent to the
/// background and not back.
pub(crate) fn is_out(call: &ToolCall) -> bool {
    call.agent.is_some() && (call.state == ToolState::Running || call.note == AWAY)
}

fn out(items: &[Item]) -> Vec<usize> {
    items
        .iter()
        .enumerate()
        .filter(|(_, item)| matches!(&item.body, Body::Tool(call) if is_out(call)))
        .map(|(at, _)| at)
        .collect()
}

/// The subagent's meta says it's over.
fn finished(transcript: &Path) -> bool {
    fs::read(transcript.with_extension("meta.json"))
        .ok()
        .and_then(|bytes| serde_json::from_slice::<Value>(&bytes).ok())
        .is_some_and(|meta| meta["finished"].as_bool() == Some(true))
}

pub(crate) fn moment(at: i64) -> Option<SystemTime> {
    UNIX_EPOCH.checked_add(Duration::from_millis(at.max(0) as u64))
}

pub(crate) fn quiet_since(at: Option<SystemTime>) -> bool {
    at.and_then(|at| at.elapsed().ok())
        .is_some_and(|quiet| quiet >= QUIET)
}

/// The transcript of the subagent `call` started, in `transcript`'s session.
pub(crate) fn find(transcript: &Path, call: &str) -> Option<PathBuf> {
    let dir = transcript.with_extension("").join("subagents");
    let mut unnamed = false;
    let found = fs::read_dir(&dir).ok()?.flatten().find_map(|entry| {
        let path = entry.path();
        let name = path.file_name()?.to_str()?;
        let stem = name.strip_suffix(".meta.json")?;
        let meta: Value = serde_json::from_slice(&fs::read(&path).ok()?).ok()?;
        let started_by = str_of(&meta, "toolUseId");
        unnamed |= started_by.is_empty();
        (started_by == call).then(|| path.with_file_name(format!("{stem}.jsonl")))
    });
    found.or_else(|| unnamed.then(|| teammate(transcript, &dir, call)).flatten())
}

/// A teammate's meta doesn't name the call that started it. The call's result,
/// in the session's transcript, names the teammate, and so its transcript. Kept
/// once found, so a teammate followed while it works is looked up only once.
fn teammate(transcript: &Path, dir: &Path, call: &str) -> Option<PathBuf> {
    static FOUND: LazyLock<Mutex<HashMap<String, PathBuf>>> = LazyLock::new(Default::default);
    if let Some(path) = FOUND.lock().unwrap().get(call) {
        return Some(path.clone());
    }
    let lines = BufReader::new(File::open(transcript).ok()?).lines();
    let id = lines.map_while(Result::ok).find_map(|line| {
        if !line.contains(call) || !line.contains("teammate_spawned") {
            return None;
        }
        let record: Value = serde_json::from_str(&line).ok()?;
        let result = record.get("toolUseResult")?;
        let answers = record
            .pointer("/message/content")
            .and_then(Value::as_array)?
            .iter()
            .any(|block| str_of(block, "tool_use_id") == call);
        let id = str_of(result, "agentId");
        let named = !id.is_empty()
            && id
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
        (answers && named).then(|| id.to_string())
    })?;
    let path = dir.join(format!("agent-{id}.jsonl"));
    path.exists().then(|| {
        FOUND.lock().unwrap().insert(call.to_string(), path.clone());
        path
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
