//! Words found across a project's past Claude Code, Codex and OpenCode
//! conversations: what was asked and what the agent answered, read from the
//! transcripts on disk, newest first. A busy project holds a gigabyte of them, so a search opens a
//! bounded number, reads a bounded number of bytes, only parses a line whose raw
//! text holds the words, and gives up as soon as a newer search starts.
use crate::agent_conversation::str_of;
use crate::agent_conversation_claude::{asked, block_id, from_person};
use crate::agent_conversation_codex::injected;
use crate::agent_conversation_codex_entries::{marked_up, CodexEntries};
use crate::agent_conversation_opencode_search as opencode;
use crate::agent_last_answer_codex::codex_rollout_path;
use crate::agent_sessions::{content_text, AgentSessionSummary};
use crate::agent_sessions_claude as claude;
use crate::agent_sessions_codex as codex;
use crate::config;
use regex::bytes::{Regex as BytesRegex, RegexBuilder as BytesRegexBuilder};
use regex::{Regex, RegexBuilder};
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::fs::File;
use std::io::{BufRead, BufReader};
use std::ops::Range;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;

pub(crate) const SESSION_CAP: usize = 200;
const BYTE_CAP: u64 = 2048 * 1024 * 1024;
const MAX_HITS: usize = 40;
const HITS_PER_SESSION: usize = 3;
const BEFORE_CHARS: usize = 60;
const AFTER_CHARS: usize = 120;
pub(crate) const MIN_QUERY_CHARS: usize = 2;

static TICKETS: AtomicU64 = AtomicU64::new(0);
/// The newest search each asker started, so the desktop's and a phone's don't
/// stop each other.
static LATEST: Mutex<Option<HashMap<String, u64>>> = Mutex::new(None);

/// One place a conversation says the words.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ConversationHit {
    #[serde(flatten)]
    pub session: AgentSessionSummary,
    /// "prompt" for what the reader asked, "reply" for what the agent said.
    pub said_by: &'static str,
    /// The words around the match, on one line: before it, the match as written, after it.
    pub before: String,
    pub found: String,
    pub after: String,
    /// The conversation's entry that says it, as the chat names it.
    pub item: String,
}

#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConversationSearch {
    pub hits: Vec<ConversationHit>,
    /// How many conversations were read.
    pub searched: usize,
    /// Older conversations were left unread: the search stopped at its bounds.
    pub more: bool,
}

/// A transcript to read, and the row it belongs to.
pub(crate) struct Transcript {
    pub summary: AgentSessionSummary,
    pub path: PathBuf,
}

#[tauri::command(async)]
pub fn agent_conversation_search(
    project_name: String,
    query: String,
    exclude: Option<String>,
) -> Result<ConversationSearch, String> {
    run("desktop", &project_name, &query, exclude.as_deref())
}

/// A search for `asker`, which stops the one it started before.
pub(crate) fn run(
    asker: &str,
    project_name: &str,
    query: &str,
    exclude: Option<&str>,
) -> Result<ConversationSearch, String> {
    config::validate_name(project_name)?;
    let project = config::spawn_info(project_name)?;
    if project.is_remote {
        return Err("Conversations of an SSH project live on its host.".into());
    }
    let stale = ticket(asker);
    let needle = query.trim();
    if needle.chars().count() < MIN_QUERY_CHARS {
        return Ok(ConversationSearch::default());
    }
    let transcripts = transcripts(&project.root);
    Ok(search(&transcripts, needle, exclude, &stale))
}

/// Starts `asker`'s newest search: true once it starts another.
pub(crate) fn ticket(asker: &str) -> impl Fn() -> bool {
    let ticket = TICKETS.fetch_add(1, Ordering::SeqCst) + 1;
    let latest = || LATEST.lock().unwrap_or_else(|e| e.into_inner());
    latest()
        .get_or_insert_with(HashMap::new)
        .insert(asker.to_string(), ticket);
    let asker = asker.to_string();
    move || latest().as_ref().and_then(|m| m.get(&asker)) != Some(&ticket)
}

/// Every conversation in the project that can be read, newest first, each with
/// its title and opening prompt.
fn transcripts(root: &str) -> Vec<Transcript> {
    let candidates = claude::candidates_in(
        crate::claude_dirs::account_dirs()
            .into_iter()
            .map(|a| (a.id, crate::claude_dirs::sessions_dir(&a.dir, root))),
    );
    let mut all: Vec<Transcript> = candidates
        .iter()
        .take(SESSION_CAP)
        .filter_map(|candidate| {
            let summary = claude::summary(candidate)?;
            Some(Transcript {
                summary,
                path: candidate.path().to_path_buf(),
            })
        })
        .collect();
    for home in crate::codex_accounts::homes() {
        for summary in codex::of_home(&home, root, "", SESSION_CAP) {
            if let Some(path) = codex_rollout_path(&home.dir, &summary.session_id) {
                all.push(Transcript { summary, path });
            }
        }
    }
    let data = crate::agentdirs::opencode_data_dir();
    all.extend(opencode::transcripts(data, root, SESSION_CAP));
    all.sort_by_key(|t| std::cmp::Reverse(t.summary.updated_at));
    all
}

/// Where `needle` shows in what was said, newest conversation first, skipping
/// the one the reader has open.
pub(crate) fn search(
    transcripts: &[Transcript],
    needle: &str,
    exclude: Option<&str>,
    stale: &dyn Fn() -> bool,
) -> ConversationSearch {
    let Some(matcher) = Matcher::new(needle) else {
        return ConversationSearch::default();
    };
    let mut out = ConversationSearch::default();
    let mut read = 0u64;
    let mut opened = 0usize;
    for transcript in transcripts {
        if exclude == Some(transcript.summary.session_id.as_str()) {
            continue;
        }
        if out.hits.len() >= MAX_HITS || opened >= SESSION_CAP || read >= BYTE_CAP {
            out.more = true;
            break;
        }
        if stale() {
            break;
        }
        opened += 1;
        let found = scan(transcript, &matcher, &mut read, stale);
        let room = MAX_HITS - out.hits.len();
        out.hits.extend(found.into_iter().take(room));
    }
    out.searched = opened;
    out
}

pub(crate) struct Matcher {
    /// The words as they'd sit inside a JSON string, for the raw line.
    pub(crate) raw: BytesRegex,
    words: Regex,
}

impl Matcher {
    pub(crate) fn new(needle: &str) -> Option<Self> {
        let quoted = serde_json::to_string(needle).ok()?;
        let escaped = &quoted[1..quoted.len() - 1];
        Some(Self {
            raw: BytesRegexBuilder::new(&regex::escape(escaped))
                .case_insensitive(true)
                .build()
                .ok()?,
            words: RegexBuilder::new(&regex::escape(needle))
                .case_insensitive(true)
                .build()
                .ok()?,
        })
    }

    pub(crate) fn holds(&self, text: &str) -> bool {
        self.words.is_match(text)
    }
}

fn scan(
    transcript: &Transcript,
    matcher: &Matcher,
    read: &mut u64,
    stale: &dyn Fn() -> bool,
) -> Vec<ConversationHit> {
    let mut hits = Vec::new();
    if transcript.summary.provider == "opencode" {
        opencode::said(&transcript.path, matcher, read, |said_by, text, item| {
            if let Some(at) = matcher.words.find(text) {
                hits.push(hit(transcript, said_by, text, at.range(), item));
            }
            hits.len() < HITS_PER_SESSION && !stale()
        });
        return hits;
    }
    let Ok(file) = File::open(&transcript.path) else {
        return hits;
    };
    let mut entries = CodexEntries::default();
    let mut reader = BufReader::new(file);
    let mut line = Vec::new();
    let mut lines = 0u32;
    loop {
        line.clear();
        match reader.read_until(b'\n', &mut line) {
            Ok(0) | Err(_) => break,
            Ok(n) => *read += n as u64,
        }
        lines += 1;
        if lines.is_multiple_of(4096) && (stale() || *read >= BYTE_CAP) {
            break;
        }
        let full = hits.len() >= HITS_PER_SESSION;
        if full && !entries.awaited(lines) {
            break;
        }
        if !matcher.raw.is_match(&line) {
            continue;
        }
        let Ok(record) = serde_json::from_slice::<Value>(&line) else {
            continue;
        };
        if let Some((text, item)) = marked_up(&record) {
            if let Some(at) = matcher.words.find(&text).filter(|_| !full) {
                hits.push(hit(transcript, "prompt", &text, at.range(), item));
            }
            continue;
        }
        if entries.take(&record, lines, &mut hits) || full {
            continue;
        }
        let Some((said_by, text)) = said(transcript.summary.provider, &record) else {
            continue;
        };
        let Some(at) = matcher.words.find(&text) else {
            continue;
        };
        let item = match transcript.summary.provider {
            "codex" => entries.of(&record, said_by, lines),
            _ => claude_entry(&record, matcher),
        };
        hits.push(hit(transcript, said_by, &text, at.range(), item));
    }
    hits
}

/// The entry a Claude record's words are in.
fn claude_entry(record: &Value, matcher: &Matcher) -> String {
    let blocks = record.pointer("/message/content").and_then(Value::as_array);
    let holds =
        |block: &Value| str_of(block, "type") == "text" && matcher.holds(str_of(block, "text"));
    let replied = str_of(record, "type") == "assistant";
    let at = blocks
        .filter(|_| replied)
        .and_then(|blocks| blocks.iter().position(holds));
    block_id(record, at.unwrap_or_default())
}

/// Who said what in one transcript record: the reader's prompt or the agent's
/// reply, leaving out tool calls and results, and the prompts the CLI wraps in
/// markup (slash commands, reminders, a teammate's message, the instructions
/// Codex sends ahead). Markup of the reader's own, or in a reply, is said.
fn said(provider: &str, record: &Value) -> Option<(&'static str, String)> {
    let (role, content) = if provider == "codex" {
        let payload = record.get("payload")?;
        if payload.get("type").and_then(Value::as_str) != Some("message") {
            return None;
        }
        (payload.get("role")?.as_str()?, payload.get("content")?)
    } else {
        let flagged = |key: &str| record.get(key).and_then(Value::as_bool) == Some(true);
        if ["isMeta", "isSidechain", "isCompactSummary"]
            .into_iter()
            .any(flagged)
            || !from_person(record)
        {
            return None;
        }
        let message = record.get("message")?;
        let content = message.get("content")?;
        if crate::agent_conversation_teammate::delivered(content).is_some() {
            return None;
        }
        (message.get("role")?.as_str()?, content)
    };
    let said_by = match role {
        "user" => "prompt",
        "assistant" => "reply",
        _ => return None,
    };
    let text = content_text(content, "\n")?;
    let command = |text: &str| text.starts_with("<command-") || text.starts_with("<bash-input");
    let text = match (said_by, provider) {
        ("prompt", "codex") if injected(&text) => return None,
        ("prompt", "claude") if command(text.trim_start()) => return None,
        ("prompt", "claude") => asked(record)?,
        _ => text,
    };
    (!text.trim().is_empty()).then_some((said_by, text))
}

fn hit(
    transcript: &Transcript,
    said_by: &'static str,
    text: &str,
    at: Range<usize>,
    item: String,
) -> ConversationHit {
    let (head, tail) = (&text[..at.start], &text[at.end..]);
    let mut before = one_line(head);
    let skipped = before.chars().count().saturating_sub(BEFORE_CHARS);
    if skipped > 0 {
        let kept: String = before.chars().skip(skipped).collect();
        let word = kept.find(' ').filter(|&at| at < 16).map_or(0, |at| at + 1);
        before = format!("…{}", &kept[word..]);
    }
    if head.ends_with(char::is_whitespace) && !before.is_empty() {
        before.push(' ');
    }
    let mut after = one_line(tail);
    if after.chars().count() > AFTER_CHARS {
        after = format!(
            "{}…",
            after
                .chars()
                .take(AFTER_CHARS)
                .collect::<String>()
                .trim_end()
        );
    }
    if tail.starts_with(char::is_whitespace) && !after.is_empty() {
        after.insert(0, ' ');
    }
    ConversationHit {
        session: transcript.summary.clone(),
        said_by,
        before,
        found: text[at].to_string(),
        after,
        item,
    }
}

fn one_line(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[cfg(test)]
#[path = "agent_conversation_search_tests.rs"]
mod tests;
