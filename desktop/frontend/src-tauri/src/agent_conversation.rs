//! An agent's conversation as a list to read: what the person asked, what the
//! agent said, and each thing it did on one line. Read from the transcript the
//! CLI keeps, so it's the whole conversation and not what the terminal still
//! has on its screen.
//!
//! Transcripts are append-only and reach tens of megabytes, so a reader starts
//! from a tail window that holds what was asked for and from then on parses only
//! what was appended. An agent that keeps no such file has a source of its own
//! (agent_conversation_source.rs).
use crate::agent_conversation_claude::ClaudeParser;
use crate::agent_conversation_codex::CodexParser;
use crate::agent_conversation_codex_fork::Stretch;
pub(crate) use crate::agent_conversation_source::Reader;
use crate::agent_conversation_source::Source;
use crate::agent_conversation_turn::Context;
use crate::agent_opencode_store::Session;
use crate::agent_session_titles::AgentProvider;
use serde::Serialize;
use serde_json::Value;
use std::fs::File;
use std::io::{self, Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};

const INITIAL_TAIL_BYTES: u64 = 512 << 10;
const TAIL_GROWTH: u64 = 4;
/// A prompt is what a person typed or pasted, and the list only has to show
/// which one it was: agent_conversation_asked.rs reads the rest of a longer one.
pub(crate) const PROMPT_CHARS: usize = 8_000;
pub(crate) const TEXT_CHARS: usize = 40_000;

/// One entry, oldest first. `id` stays the same as the entry changes (a tool call
/// that finishes), so a reader can be told of the change alone.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub(crate) struct Item {
    pub(crate) id: String,
    /// When it was written, in ms since the epoch; for a tool call, when it was
    /// called. Left out when the transcript doesn't say.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) at: Option<i64>,
    #[serde(flatten)]
    pub(crate) body: Body,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub(crate) enum Body {
    /// What the person asked.
    Prompt {
        text: String,
        /// `text` is only its start.
        #[serde(skip_serializing_if = "std::ops::Not::not")]
        cut: bool,
        #[serde(skip_serializing_if = "is_zero")]
        images: usize,
        /// What the turn this prompt starts ran on and took.
        #[serde(skip_serializing_if = "Option::is_none")]
        turn: Option<crate::agent_conversation_turn::Turn>,
        /// Typed in by lpm for someone else (prompt_origin.rs).
        #[serde(skip_serializing_if = "Option::is_none")]
        origin: Option<crate::prompt_origin::PromptOrigin>,
        /// The files as they were when its turn started, to undo it
        /// (agent_checkpoint_store.rs).
        #[serde(skip_serializing_if = "Option::is_none")]
        checkpoint: Option<String>,
        /// Files its turn changed that were put back since, by themselves or
        /// with the whole turn, as the transcript names them.
        #[serde(rename = "undoneFiles", skip_serializing_if = "Vec::is_empty")]
        undone_files: Vec<String>,
    },
    /// What the agent said, as the markdown it wrote, and the pictures, videos
    /// and sounds it names (agent_conversation_media.rs).
    Text {
        text: String,
        #[serde(skip_serializing_if = "Vec::is_empty")]
        media: Vec<crate::agent_conversation_media::Media>,
    },
    Tool(ToolCall),
    /// What happened to the conversation itself: interrupted, compacted, or a
    /// request that failed.
    Notice {
        text: String,
        notice: NoticeKind,
        /// On a background one, what the turn it starts ran on and took.
        #[serde(skip_serializing_if = "Option::is_none")]
        turn: Option<crate::agent_conversation_turn::Turn>,
        /// On an error a plan's limit made: Claude waited for the limit to
        /// reset and went on with the turn by itself.
        #[serde(skip_serializing_if = "is_false")]
        resumed: bool,
    },
    /// What other Claude sessions on the team sent, delivered together. It wakes
    /// the agent, so a turn starts here as at a prompt.
    Teammate {
        messages: Vec<crate::agent_conversation_teammate::TeammateMessage>,
        #[serde(skip_serializing_if = "Option::is_none")]
        turn: Option<crate::agent_conversation_turn::Turn>,
    },
}

/// What a notice says happened, so it's drawn by what it is rather than its words.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum NoticeKind {
    Error,
    Interrupted,
    Compacted,
    /// Something the CLI said in place of an answer, such as that it doesn't
    /// know a command. Drawn as a plain line, as a kind a client doesn't know is.
    Warning,
    /// Work sent to the background is over, and the agent takes it up in a turn
    /// of its own, as it would a prompt.
    Background,
}

/// One thing the agent did, worded to read as a line: "Edited CheckoutForm.tsx".
#[derive(Debug, Clone, PartialEq, Serialize)]
pub(crate) struct ToolCall {
    pub(crate) what: What,
    pub(crate) verb: String,
    /// What `verb` becomes once the call is over, sent while it runs so a call
    /// its agent left behind can read as over.
    #[serde(rename = "past", skip_serializing_if = "Option::is_none")]
    pub(crate) done: Option<&'static str>,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub(crate) subject: String,
    /// The subject is a name or a command rather than words.
    #[serde(skip_serializing_if = "is_false")]
    pub(crate) code: bool,
    /// The file it was about, to open.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub(crate) path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) added: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) removed: Option<usize>,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub(crate) note: String,
    pub(crate) state: ToolState,
    /// On a to-do update: the whole list as it left it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) todos: Option<Vec<Todo>>,
    /// On a subagent's call.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) agent: Option<AgentRun>,
    /// On a command still running: the last lines it printed.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) tail: Option<Vec<String>>,
    /// On a command still running whose subject is what the agent said it's
    /// for: the command, on one line, as the terminal shows it under that.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub(crate) command: String,
    /// On a thought: its words, when the transcript kept them.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub(crate) thinking: String,
    /// The web page it made or changed, to open: an artifact Claude published.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub(crate) link: String,
    /// On a plan put up for approval: the plan, as the Markdown the agent wrote.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub(crate) plan: String,
    /// On a thought: how long it took, which its verb says.
    #[serde(skip)]
    pub(crate) took_ms: u64,
    /// On a command still running that waited to start, for a yes or for the
    /// calls before it: when it did, in epoch ms.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) began: Option<i64>,
    /// On a command that's over: how many seconds it ran, when that was long
    /// (agent_conversation_ran.rs).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) took: Option<u64>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub(crate) struct Todo {
    pub(crate) text: String,
    pub(crate) state: TodoState,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum TodoState {
    Pending,
    Active,
    Done,
}

/// A subagent's run: its kind, and once it's back, how long it took in seconds,
/// how many steps it took and the start of its report. While it works, the steps
/// it has taken so far and the newest of them, where Claude writes them down.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub(crate) struct AgentRun {
    #[serde(skip_serializing_if = "String::is_empty")]
    pub(crate) kind: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) took: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) steps: Option<u64>,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub(crate) report: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub(crate) now: String,
    /// How big its context is: what its newest turn read and wrote.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) tokens: Option<u64>,
    /// Its own transcript says it's over, or went quiet long ago, before the
    /// session heard back from it.
    #[serde(skip_serializing_if = "is_false")]
    pub(crate) ended: bool,
    /// It's over only because it went quiet: cut off, so it reported nothing.
    #[serde(skip_serializing_if = "is_false")]
    pub(crate) quiet: bool,
    /// A workflow's run, the folder its agents work in.
    #[serde(skip)]
    pub(crate) workflow: String,
}

impl ToolCall {
    pub(crate) fn new(what: What, verb: &str, subject: impl Into<String>) -> Self {
        Self {
            what,
            verb: verb.to_string(),
            done: None,
            subject: subject.into(),
            code: false,
            path: String::new(),
            added: None,
            removed: None,
            note: String::new(),
            state: ToolState::Done,
            todos: None,
            agent: None,
            tail: None,
            command: String::new(),
            thinking: String::new(),
            link: String::new(),
            plan: String::new(),
            took_ms: 0,
            began: None,
            took: None,
        }
    }

    pub(crate) fn code(mut self) -> Self {
        self.code = true;
        self
    }

    /// Reads as `verb` once it's over.
    pub(crate) fn then(mut self, verb: &'static str) -> Self {
        self.done = Some(verb);
        self
    }

    pub(crate) fn over(&mut self, state: ToolState) {
        if let Some(done) = self.done.take() {
            self.verb = done.to_string();
        }
        self.command = String::new();
        self.state = state;
    }

    /// About `path`, named by its last part.
    pub(crate) fn file(what: What, verb: &str, path: &str) -> Self {
        let mut call = Self::new(what, verb, base_name(path)).code();
        call.path = path.to_string();
        call
    }
}

/// What a list may fold: a run of reads and searches is one line.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum What {
    Read,
    Search,
    Edit,
    Run,
    Other,
    Think,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum ToolState {
    Running,
    Done,
    Failed,
}

pub(crate) fn is_zero(n: &usize) -> bool {
    *n == 0
}

pub(crate) fn is_false(b: &bool) -> bool {
    !*b
}

/// One session's transcript: which CLI wrote it, and where. OpenCode's is no
/// file: the path names a session in its database (agent_opencode_store.rs).
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Transcript {
    pub(crate) provider: AgentProvider,
    pub(crate) path: PathBuf,
}

impl Transcript {
    /// One of Claude Code's subagents, kept beside its session's transcript in
    /// `<session>/subagents/`.
    pub(crate) fn subagent(&self) -> bool {
        self.path
            .parent()
            .and_then(Path::file_name)
            .is_some_and(|dir| dir == "subagents")
    }

    /// The files a fork's conversation starts in, when it keeps only its own part.
    pub(crate) fn earlier(&self) -> Vec<Stretch> {
        match self.provider {
            AgentProvider::Codex => crate::agent_conversation_codex_fork::earlier(&self.path),
            _ => Vec::new(),
        }
    }
}

/// The transcript of a session, or `None` while the CLI hasn't started one.
pub(crate) fn locate(
    project: &str,
    provider: &str,
    session_id: &str,
) -> Result<Option<Transcript>, String> {
    let path = crate::agent_last_answer::transcript_path(project, provider, session_id)?;
    let provider = crate::agent_session_titles::parse_provider(provider)?;
    let kept = |path: &PathBuf| match provider {
        AgentProvider::Claude | AgentProvider::Codex => path.is_file(),
        AgentProvider::OpenCode => Session::at(path).is_some_and(|session| session.exists()),
    };
    Ok(path.filter(kept).map(|path| Transcript { provider, path }))
}

enum Parser {
    Claude(ClaudeParser),
    Codex(CodexParser),
}

impl Parser {
    fn new(transcript: &Transcript) -> io::Result<Self> {
        Ok(match transcript.provider {
            AgentProvider::Claude if transcript.subagent() => {
                Parser::Claude(ClaudeParser::subagent())
            }
            AgentProvider::Claude => Parser::Claude(ClaudeParser::default()),
            AgentProvider::Codex => Parser::Codex(CodexParser::default()),
            AgentProvider::OpenCode => return Err(io::ErrorKind::Unsupported.into()),
        })
    }

    fn feed(&mut self, line: &str) {
        match self {
            Parser::Claude(parser) => parser.feed(line),
            Parser::Codex(parser) => parser.feed(line),
        }
    }

    fn items(&self) -> &[Item] {
        match self {
            Parser::Claude(parser) => parser.items(),
            Parser::Codex(parser) => parser.items(),
        }
    }

    fn context(&self) -> Option<Context> {
        match self {
            Parser::Claude(parser) => parser.context(),
            Parser::Codex(parser) => parser.context(),
        }
    }

    /// Only the whole file tells what some of the entries are.
    fn lost(&self) -> bool {
        match self {
            Parser::Claude(parser) => parser.lost(),
            Parser::Codex(parser) => parser.lost(),
        }
    }
}

#[derive(Debug, PartialEq)]
pub(crate) enum Polled {
    Same,
    Grown,
    /// What was read no longer holds: the file was removed or replaced by a shorter
    /// one, or the conversation went back to before what was read of it.
    Gone,
}

/// A transcript file being read.
pub(crate) struct Tail {
    transcript: Transcript,
    parser: Parser,
    /// Parsed up to here, always the start of a line.
    offset: u64,
    /// The file's length when it was last read: past `offset` while a record is
    /// still being written.
    seen: u64,
    /// The window opened past the start of the file.
    partial: bool,
}

impl Tail {
    /// Holding at least `want` entries, or all there are.
    pub(crate) fn open(transcript: Transcript, want: usize) -> io::Result<Self> {
        let mut window = INITIAL_TAIL_BYTES;
        loop {
            let reader = Self::from_tail(transcript.clone(), window)?;
            if reader.lost() {
                return Self::open_whole(transcript);
            }
            if reader.parser.items().len() >= want || !reader.partial {
                return Ok(reader);
            }
            window = window.saturating_mul(TAIL_GROWTH);
        }
    }

    pub(crate) fn open_whole(transcript: Transcript) -> io::Result<Self> {
        Self::from_tail(transcript, u64::MAX)
    }

    fn from_tail(transcript: Transcript, window: u64) -> io::Result<Self> {
        let len = std::fs::metadata(&transcript.path)?.len();
        let start = len.saturating_sub(window);
        let mut reader = Self {
            parser: Parser::new(&transcript)?,
            transcript,
            offset: start,
            seen: len,
            partial: start > 0,
        };
        if start == 0 {
            reader.partial = reader.read_earlier(window - len);
        }
        reader.read_on(start > 0)?;
        Ok(reader)
    }

    /// The last `window` bytes of what a fork's conversation held before its own
    /// file, and whether it goes back further.
    fn read_earlier(&mut self, window: u64) -> bool {
        let stretches = self.transcript.earlier();
        let total: u64 = stretches.iter().map(|stretch| stretch.len).sum();
        let mut skip = total.saturating_sub(window);
        for stretch in &stretches {
            let from = skip.min(stretch.len);
            skip -= from;
            if let Ok(bytes) = read_between(&stretch.path, from, stretch.len) {
                self.feed(&bytes, from > 0);
            }
        }
        total > window
    }

    fn lost(&self) -> bool {
        self.partial && self.parser.lost()
    }
    /// Parses the whole lines from `offset` on. A trailing line without its
    /// newline is a record the agent is still writing. A window that opens
    /// mid-file opens mid-record (`mid_line`), and that fragment is not one.
    fn read_on(&mut self, mid_line: bool) -> io::Result<()> {
        let bytes = read_between(&self.transcript.path, self.offset, u64::MAX)?;
        self.offset += self.feed(&bytes, mid_line) as u64;
        Ok(())
    }

    /// How many of `bytes` were whole lines.
    fn feed(&mut self, bytes: &[u8], mid_line: bool) -> usize {
        let Some(end) = bytes.iter().rposition(|b| *b == b'\n').map(|at| at + 1) else {
            return 0;
        };
        let start = if mid_line {
            bytes
                .iter()
                .position(|b| *b == b'\n')
                .map_or(end, |at| at + 1)
        } else {
            0
        };
        for line in String::from_utf8_lossy(&bytes[start..end]).lines() {
            self.parser.feed(line);
        }
        end
    }
}

impl Source for Tail {
    fn items(&self) -> &[Item] {
        self.parser.items()
    }

    fn context(&self) -> Option<Context> {
        self.parser.context()
    }

    fn partial(&self) -> bool {
        self.partial
    }

    fn poll(&mut self) -> Polled {
        let Ok(meta) = std::fs::metadata(&self.transcript.path) else {
            return Polled::Gone;
        };
        match meta.len() {
            len if len < self.offset => Polled::Gone,
            len if len == self.seen => Polled::Same,
            len => {
                self.seen = len;
                match self.read_on(false) {
                    Ok(()) if !self.lost() => Polled::Grown,
                    _ => Polled::Gone,
                }
            }
        }
    }
}

fn read_between(path: &Path, from: u64, to: u64) -> io::Result<Vec<u8>> {
    let mut file = File::open(path)?;
    file.seek(SeekFrom::Start(from))?;
    let mut bytes = Vec::new();
    file.take(to - from).read_to_end(&mut bytes)?;
    Ok(bytes)
}

pub(crate) fn str_of<'a>(value: &'a Value, key: &str) -> &'a str {
    value.get(key).and_then(Value::as_str).unwrap_or_default()
}

/// The first of `keys` that holds words.
pub(crate) fn first_of<'a>(value: &'a Value, keys: &[&str]) -> Option<&'a str> {
    keys.iter()
        .map(|key| str_of(value, key))
        .find(|text| !text.is_empty())
}

pub(crate) fn flag(value: &Value, key: &str) -> bool {
    value.get(key).and_then(Value::as_bool) == Some(true)
}

pub(crate) fn list<'a>(value: &'a Value, key: &str) -> impl Iterator<Item = &'a Value> {
    value
        .get(key)
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
}

impl Body {
    pub(crate) fn asked(text: &str, images: usize) -> Self {
        Body::Prompt {
            text: capped(text, PROMPT_CHARS),
            cut: text.char_indices().nth(PROMPT_CHARS).is_some(),
            images,
            turn: None,
            origin: None,
            checkpoint: None,
            undone_files: Vec::new(),
        }
    }
}

/// `text` cut to `max` characters, with an ellipsis where it was cut.
pub(crate) fn capped(text: &str, max: usize) -> String {
    match text.char_indices().nth(max) {
        Some((at, _)) => format!("{}…", text[..at].trim_end()),
        None => text.to_string(),
    }
}

/// What a user record says first, from its leading text.
pub(crate) fn first_text(content: &Value) -> Option<&str> {
    let text = match content {
        Value::String(text) => text.as_str(),
        Value::Array(blocks) => blocks
            .iter()
            .find_map(|block| block.get("text")?.as_str())?,
        _ => return None,
    };
    Some(text.trim_start())
}

/// The last part of a path, written on either platform.
pub(crate) fn base_name(path: &str) -> &str {
    path.trim_end_matches(['/', '\\'])
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or(path)
}

#[cfg(test)]
#[path = "agent_conversation_tests.rs"]
mod tests;
