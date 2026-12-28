//! Claude Code's transcript as conversation entries. One record holds one
//! content block, a tool's result is a user record of its own, and what the
//! person typed while the agent worked is an attachment.
//!
//! A transcript is a tree: going back to an earlier prompt and asking again
//! leaves the abandoned exchange in the file, so a prompt whose parent comes
//! before another prompt takes everything after that parent away.
use crate::agent_conversation::{
    capped, flag, str_of, Body, Item, NoticeKind, ToolCall, ToolState, PROMPT_CHARS, TEXT_CHARS,
};
use crate::agent_conversation_artifact::Artifacts;
use crate::agent_conversation_background::{self as background, HandedBack};
use crate::agent_conversation_plan::PlanFile;
use crate::agent_conversation_ran as ran;
use crate::agent_conversation_sidechain as sidechain;
use crate::agent_conversation_teammate as teammate;
use crate::agent_conversation_thought as thought;
use crate::agent_conversation_todos::TodoList;
use crate::agent_conversation_tools as tools;
use crate::agent_conversation_turn::{Context, TurnTally};
use crate::agent_last_answer::{is_injected, SYNTHETIC_MODEL};
use crate::agent_usage::timestamp_millis;
use crate::claude_turn::INTERRUPTED;
use serde::Deserialize;
use serde_json::Value;
use std::collections::HashMap;

#[derive(Default)]
pub(crate) struct ClaudeParser {
    items: Vec<Item>,
    /// Tool calls by their id, for the result that names it.
    calls: HashMap<String, usize>,
    /// Each record's number, and how many entries there were once it was read.
    records: HashMap<String, Mark>,
    read: usize,
    /// The numbers of the records a person's prompts are in.
    prompts: Vec<usize>,
    /// A prompt went back to before what was read, so what it took away isn't known.
    lost: bool,
    todos: TodoList,
    plan: PlanFile,
    artifacts: Artifacts,
    /// When the record before the one being read was written: a thought took
    /// from then until it was written.
    last_at: Option<i64>,
    /// When a thought left out as too short began: one straight after it goes on
    /// from there.
    quiet: Option<i64>,
    /// The prompt of an unknown slash command, while the words typed after it
    /// may follow.
    unknown: Option<usize>,
    turn: TurnTally,
    /// Reads a subagent's own transcript, every record of which is a sidechain.
    sidechain: bool,
    /// A subagent's transcript has had Claude's ask, its first prompt.
    asked: bool,
    /// The calls that started teammates, by the teammate's name.
    teammates: HashMap<String, String>,
    /// What subagents handed back ahead of the word that they ended.
    reports: HandedBack,
}

#[derive(Deserialize)]
struct Identified {
    uuid: Option<String>,
}

#[derive(Clone, Copy)]
struct Mark {
    record: usize,
    items: usize,
}

impl ClaudeParser {
    pub(crate) fn subagent() -> Self {
        Self {
            sidechain: true,
            ..Self::default()
        }
    }

    pub(crate) fn items(&self) -> &[Item] {
        &self.items
    }

    pub(crate) fn lost(&self) -> bool {
        self.lost
    }

    pub(crate) fn context(&self) -> Option<Context> {
        self.turn.context()
    }

    pub(crate) fn feed(&mut self, line: &str) {
        if !matters(line) {
            self.note_record(line);
            return;
        }
        let Ok(record) = serde_json::from_str::<Value>(line) else {
            return;
        };
        if flag(&record, "isSidechain") && !self.sidechain {
            return;
        }
        if str_of(&record, "type") == CALL_STARTED {
            return self.call_began(&record);
        }
        self.read += 1;
        let quiet = self.quiet.take();
        let unknown = self.unknown.take();
        match str_of(&record, "type") {
            "user" => self.user(&record),
            "assistant" => self.assistant(&record, quiet),
            "attachment" => self.attachment(&record),
            "system" if str_of(&record, "subtype") == "compact_boundary" => {
                self.notice(&record, NoticeKind::Compacted, "Conversation compacted");
            }
            "system" if str_of(&record, "subtype") == "local_command" => {
                self.local_command(&record)
            }
            "system" if str_of(&record, "subtype") == "informational" => {
                self.informational(&record, unknown)
            }
            _ => {}
        }
        if let Some(uuid) = record.get("uuid").and_then(Value::as_str) {
            self.mark(uuid.to_string());
        }
        // A queued prompt carries the time it was typed, before what it waited for.
        self.last_at = timestamp_millis(&record).max(self.last_at);
    }

    /// Claude started a call, which it does once it may and the ones before it
    /// are over.
    fn call_began(&mut self, record: &Value) {
        let Some(item) = self
            .calls
            .get(str_of(record, "toolUseId"))
            .and_then(|at| self.items.get_mut(*at))
        else {
            return;
        };
        if let Body::Tool(call) = &mut item.body {
            ran::began(call, item.at, timestamp_millis(record));
        }
    }

    /// A record that shows nothing can still be what the next prompt follows.
    fn note_record(&mut self, line: &str) {
        if !line.contains("\"type\":\"system\"") && !line.contains("\"type\":\"attachment\"") {
            return;
        }
        if let Ok(Identified { uuid: Some(uuid) }) = serde_json::from_str(line) {
            self.read += 1;
            self.mark(uuid);
        }
    }

    fn mark(&mut self, uuid: String) {
        let mark = Mark {
            record: self.read,
            items: self.items.len(),
        };
        self.records.insert(uuid, mark);
    }

    fn user(&mut self, record: &Value) {
        let content = record.get("message").and_then(|m| m.get("content"));
        if let Some(results) = tool_results(content) {
            for result in results {
                self.settle(result, record);
            }
            return;
        }
        self.reports.take(record);
        if let Some(text) = content.and_then(background::notification) {
            self.came_back(text);
            self.background_done(record, text);
            return;
        }
        if flag(record, "isMeta") || flag(record, "isCompactSummary") {
            return;
        }
        if let Some(prompts) = content
            .filter(|_| self.sidechain)
            .and_then(sidechain::prompts)
        {
            self.asked = true;
            for body in prompts {
                self.take_prompt(record, body);
            }
            return;
        }
        let body = match content.and_then(teammate::delivered) {
            Some(messages) => {
                self.teammates_back(&messages);
                Body::Teammate {
                    messages,
                    turn: None,
                }
            }
            None if !from_person(record) => return,
            None => {
                let Some(said) = content.and_then(prompt) else {
                    return;
                };
                if said.text.starts_with(INTERRUPTED) {
                    self.stop_running();
                    self.notice(record, NoticeKind::Interrupted, "Interrupted");
                    return;
                }
                let mut body = said.into_prompt();
                if self.sidechain && !std::mem::replace(&mut self.asked, true) {
                    if let Body::Prompt { origin, .. } = &mut body {
                        *origin = Some(sidechain::by_claude());
                    }
                }
                body
            }
        };
        self.take_prompt(record, body);
    }

    /// A command the CLI runs itself, such as /context, is a system record,
    /// and what it printed comes in another.
    fn local_command(&mut self, record: &Value) {
        let Some(said) = record.get("content").and_then(prompt) else {
            return;
        };
        if said.text.starts_with('/') {
            self.take_prompt(record, said.into_prompt());
        }
    }

    /// A slash command the CLI doesn't know is written as a warning in place of
    /// the prompt, and the words typed after it as a second one.
    fn informational(&mut self, record: &Value, unknown: Option<usize>) {
        let text = str_of(record, "content");
        if let Some(args) = text.strip_prefix(UNKNOWN_ARGS) {
            if let Some(Body::Prompt { text, .. }) = unknown
                .and_then(|at| self.items.get_mut(at))
                .map(|item| &mut item.body)
            {
                *text = capped(&format!("{text} {}", args.trim()), PROMPT_CHARS);
            }
            return;
        }
        if let Some(why) = crate::claude_turn::refusal(record) {
            let text = match why.as_str() {
                "" => "Blocked by a hook".to_string(),
                why => format!("Blocked by a hook: {why}"),
            };
            self.notice(record, NoticeKind::Warning, &text);
            return;
        }
        let Some(rest) = text.strip_prefix(UNKNOWN_COMMAND) else {
            self.limit_reset(text);
            return;
        };
        let name = rest
            .split_once(". Did you mean")
            .map_or(rest, |(name, _)| name)
            .trim();
        if !name.starts_with('/') {
            return;
        }
        let said = Said {
            text: name.to_string(),
            images: 0,
        };
        self.take_prompt(record, said.into_prompt());
        self.unknown = Some(self.items.len() - 1);
        let id = format!("{}:unknown", str_of(record, "uuid"));
        let notice = Body::Notice {
            text: capped(text.trim(), 300),
            notice: NoticeKind::Warning,
            turn: None,
            resumed: false,
        };
        self.push(record, id, notice);
    }

    /// A plan's limit that stopped the turn has reset, and Claude, which waited
    /// for it, goes on by itself.
    fn limit_reset(&mut self, text: &str) {
        let reset = LIMIT_RESET.iter().any(|start| text.starts_with(start));
        if !reset || !text.to_lowercase().contains("continuing") {
            return;
        }
        if let Some(Body::Notice {
            notice: NoticeKind::Error,
            resumed,
            ..
        }) = self.items.last_mut().map(|item| &mut item.body)
        {
            *resumed = true;
        }
    }

    fn take_prompt(&mut self, record: &Value, body: Body) {
        self.drop_abandoned(record);
        let compacted = self.compacted_since_turn(is_compact(&body));
        self.stop_running();
        self.prompts.push(self.read);
        self.open_turn(record, body);
        self.items.extend(compacted);
    }

    /// Claude writes a compaction before the /compact that asked for it, and an
    /// automatic one once the turn before it is over: either way it's the next
    /// prompt's, not part of the finished turn and the time it took. One right
    /// after a prompt is that prompt's, unless a /compact comes next: a command
    /// such as /context has no turn to compact.
    fn compacted_since_turn(&mut self, by_hand: bool) -> Vec<Item> {
        let from = match self.items.iter().rposition(|item| !is_compaction(item)) {
            Some(at)
                if opens_turn(&self.items[at])
                    && (!by_hand || is_compact(&self.items[at].body)) =>
            {
                at + 2
            }
            Some(at) => at + 1,
            None => 0,
        };
        let from = from.min(self.items.len());
        if from == self.items.len() {
            return Vec::new();
        }
        for mark in self.records.values_mut() {
            mark.items = mark.items.min(from);
        }
        self.items.split_off(from)
    }

    /// A prompt typed while the agent worked, delivered into its turn. It's an
    /// attachment, and the turn it landed in goes on.
    fn attachment(&mut self, record: &Value) {
        let Some(attachment) = record.get("attachment") else {
            return;
        };
        self.plan.named(attachment);
        self.reports.take(attachment);
        if str_of(attachment, "type") != "queued_command" {
            return;
        }
        if let Some(text) = attachment.get("prompt").and_then(background::notification) {
            self.came_back(text);
            return;
        }
        if let Some(messages) = attachment.get("prompt").and_then(teammate::delivered) {
            self.teammates_back(&messages);
            return;
        }
        if str_of(attachment, "commandMode") != "prompt"
            || flag(attachment, "isMeta")
            || !from_person(attachment)
        {
            return;
        }
        if let Some(said) = attachment.get("prompt").and_then(prompt) {
            self.open_turn(record, said.into_prompt());
        }
    }

    fn assistant(&mut self, record: &Value, quiet: Option<i64>) {
        let Some(message) = record.get("message") else {
            return;
        };
        let blocks = message.get("content").and_then(Value::as_array);
        let blocks = blocks.map(Vec::as_slice).unwrap_or_default();
        // A notice the CLI wrote in the agent's voice. Only an API error is worth
        // reading; "No response requested." is plumbing.
        if str_of(message, "model") == SYNTHETIC_MODEL {
            if flag(record, "isApiErrorMessage") {
                let text = blocks.iter().find_map(|b| b.get("text")?.as_str());
                self.notice(
                    record,
                    NoticeKind::Error,
                    text.unwrap_or("The request failed"),
                );
            }
            return;
        }
        self.turn.claude_reply(record, message);
        self.turn.write(&mut self.items);
        let id = |n: usize| block_id(record, n);
        for (n, block) in blocks.iter().enumerate() {
            match str_of(block, "type") {
                "text" => {
                    let text = str_of(block, "text").trim();
                    if !text.is_empty() {
                        let text = capped(text, TEXT_CHARS);
                        self.push(
                            record,
                            id(n),
                            Body::Text {
                                text,
                                media: Vec::new(),
                            },
                        );
                    }
                }
                // Written once the thought is over; redacted, it keeps no words.
                "thinking" | "redacted_thinking" => {
                    let at = timestamp_millis(record);
                    let from = quiet.or(self.last_at);
                    let took = thought::between(from, at);
                    let text = str_of(block, "thinking");
                    if !thought::push(&mut self.items, id(n), at, took, text) {
                        self.quiet = from;
                    }
                }
                "tool_use" => {
                    let id = str_of(block, "id").to_string();
                    let input = block.get("input").unwrap_or(&Value::Null);
                    let name = str_of(block, "name");
                    if name == tools::HANDBACK {
                        self.handback(record, id, input);
                        continue;
                    }
                    let Some(mut call) = tools::started(name, input) else {
                        continue;
                    };
                    self.todos.started(name, &id, input, &mut call);
                    self.plan.started(name, &id, input, &mut call);
                    if let Some((server, tool)) = tools::mcp(name) {
                        self.artifacts.started(&id, server, tool, input, &mut call);
                    }
                    call.state = ToolState::Running;
                    self.calls.insert(id.clone(), self.items.len());
                    self.push(record, id, Body::Tool(call));
                }
                _ => {}
            }
        }
    }

    /// A subagent's report, handed back to the session that sent it: what it
    /// says, as its own words would be.
    fn handback(&mut self, record: &Value, id: String, input: &Value) {
        let text = str_of(input, "message").trim();
        if text.is_empty() {
            return;
        }
        let body = Body::Text {
            text: capped(text, TEXT_CHARS),
            media: Vec::new(),
        };
        self.push(record, id, body);
    }

    /// A call's result: how it ended, and what it changed.
    fn settle(&mut self, result: &Value, record: &Value) {
        let detail = record.get("toolUseResult");
        let id = str_of(result, "tool_use_id");
        self.todos.settled(id, detail);
        let called = self.calls.get(id).and_then(|at| self.items.get(*at)?.at);
        if let Some(call) = call_mut(&self.calls, &mut self.items, id) {
            if tools::cut_short(record) {
                tools::stopped(call);
            } else {
                tools::finished(call, result, detail);
            }
            ran::ended(call, called, timestamp_millis(record));
            if let Some(name) = detail
                .filter(|detail| tools::teammate_started(detail))
                .map(|detail| str_of(detail, "name"))
                .filter(|name| !name.is_empty())
            {
                self.teammates.insert(name.to_string(), id.to_string());
            }
            self.plan.settled(id, detail, call);
            self.artifacts.settled(id, Some(result), call);
        }
    }

    /// Teammates telling the session how their turn went: the calls that
    /// started them are back.
    fn teammates_back(&mut self, messages: &[teammate::TeammateMessage]) {
        for message in messages {
            let Some(id) = self.teammates.get(&message.from) else {
                continue;
            };
            if let Some(call) = call_mut(&self.calls, &mut self.items, id) {
                teammate::came_back(call, message);
            }
        }
    }

    /// Work a call sent to the background, over after the call was.
    fn came_back(&mut self, text: &str) {
        let id = background::call_id(text).unwrap_or_default();
        if let Some(call) = call_mut(&self.calls, &mut self.items, id) {
            background::came_back(call, text, &self.reports);
        }
    }

    /// Work sent to the background ended while the agent waited: the CLI hands
    /// it the notification as a turn of its own, which a line opens. Busy, the
    /// agent gets it inside its turn instead, as an attachment.
    fn background_done(&mut self, record: &Value, text: &str) {
        let Some(said) = background::summary(text) else {
            return;
        };
        let compacted = self.compacted_since_turn(false);
        self.stop_running();
        self.notice(record, NoticeKind::Background, &said);
        self.turn.started(self.items.len() - 1);
        self.items.extend(compacted);
    }

    /// A call the turn ended without never gets a result.
    fn stop_running(&mut self) {
        for item in self.items.iter_mut().rev() {
            if opens_turn(item) {
                return;
            }
            if let Body::Tool(call) = &mut item.body {
                if call.state == ToolState::Running {
                    tools::stopped(call);
                }
            }
        }
    }

    fn drop_abandoned(&mut self, record: &Value) {
        let mark = match record.get("parentUuid") {
            Some(Value::String(parent)) => match self.records.get(parent) {
                Some(mark) => *mark,
                None => {
                    self.lost |= !self.records.is_empty();
                    return;
                }
            },
            // Going back to before the first prompt starts the tree again.
            Some(Value::Null) => Mark {
                record: 0,
                items: 0,
            },
            _ => return,
        };
        if !self.prompts.iter().any(|prompt| *prompt > mark.record) {
            return;
        }
        self.items.truncate(mark.items);
        self.turn.cut(mark.items);
        self.calls.retain(|_, at| *at < mark.items);
        self.prompts.retain(|prompt| *prompt <= mark.record);
        self.records.retain(|_, at| at.record <= mark.record);
    }

    /// What a turn opens with: what comes after it is its turn's.
    fn open_turn(&mut self, record: &Value, body: Body) {
        let id = str_of(record, "uuid").to_string();
        self.push(record, id, body);
        self.turn.started(self.items.len() - 1);
    }

    fn notice(&mut self, record: &Value, notice: NoticeKind, text: &str) {
        let id = str_of(record, "uuid").to_string();
        let text = capped(text.lines().next().unwrap_or_default().trim(), 300);
        let body = Body::Notice {
            text,
            notice,
            turn: None,
            resumed: false,
        };
        self.push(record, id, body);
    }

    /// An entry of `record`, at the time it was written: a call's result comes
    /// later and leaves it.
    fn push(&mut self, record: &Value, id: String, body: Body) {
        let at = timestamp_millis(record);
        self.items.push(Item { id, at, body });
    }
}

/// The entry the `n`th part of a reply is.
pub(crate) fn block_id(record: &Value, n: usize) -> String {
    let uuid = str_of(record, "uuid");
    match n {
        0 => uuid.to_string(),
        _ => format!("{uuid}:{n}"),
    }
}

pub(crate) fn opens_turn(item: &Item) -> bool {
    matches!(
        item.body,
        Body::Prompt { .. }
            | Body::Teammate { .. }
            | Body::Notice {
                notice: NoticeKind::Background,
                ..
            }
    )
}

/// A `/compact`, with or without what to keep.
fn is_compact(body: &Body) -> bool {
    matches!(body, Body::Prompt { text, .. } if text.split_whitespace().next() == Some("/compact"))
}

fn is_compaction(item: &Item) -> bool {
    matches!(
        item.body,
        Body::Notice {
            notice: NoticeKind::Compacted,
            ..
        }
    )
}

/// Most of a transcript is bookkeeping, and some of it runs to megabytes, so a
/// line is only parsed when it holds a kind of record that counts.
fn matters(line: &str) -> bool {
    line.contains("\"type\":\"assistant\"")
        || line.contains("\"type\":\"user\"")
        || line.contains("\"queued_command\"")
        || line.contains("\"compact_boundary\"")
        || line.contains("\"local_command\"")
        || line.contains("\"informational\"")
        || line.contains("\"planFilePath\"")
        || line.contains("\"type\":\"call-started\"")
}

const CALL_STARTED: &str = "call-started";
const UNKNOWN_COMMAND: &str = "Unknown command: ";
const UNKNOWN_ARGS: &str = "Args from unknown skill: ";
const LIMIT_RESET: [&str; 2] = ["Usage limit reset", "Usage limit available again"];

struct Said {
    text: String,
    images: usize,
}

impl Said {
    fn into_prompt(self) -> Body {
        Body::asked(&self.text, self.images)
    }
}

/// Agents and background tasks speak in user records too. An older CLI says
/// nothing of where a prompt came from; the text tells those apart.
pub(crate) fn from_person(record: &Value) -> bool {
    match record.get("origin").and_then(|origin| origin.get("kind")) {
        Some(kind) => kind == "human",
        None => true,
    }
}

/// What was asked in `record`, however long. One typed while the agent worked is
/// an attachment, and one the CLI ran itself a system record. Of several passed on
/// to an agent at once, the longest.
pub(crate) fn asked(record: &Value) -> Option<String> {
    let content = record
        .pointer("/message/content")
        .or_else(|| record.pointer("/attachment/prompt"))
        .or_else(|| record.get("content"))?;
    let passed = sidechain::passed(content)
        .filter(|_| flag(record, "isSidechain"))
        .and_then(|messages| messages.into_iter().map(|m| m.text).max_by_key(String::len));
    passed.or_else(|| prompt(content).map(|said| said.text))
}

fn prompt(content: &Value) -> Option<Said> {
    let (texts, images) = match content {
        Value::String(text) => (vec![text.as_str()], 0),
        Value::Array(blocks) => (
            blocks
                .iter()
                .filter_map(|b| b.get("text")?.as_str())
                .collect(),
            blocks.iter().filter(|b| is_image(b)).count(),
        ),
        _ => return None,
    };
    let mut text = texts
        .into_iter()
        .filter_map(typed)
        .collect::<Vec<_>>()
        .join("\n\n");
    if images > 0 {
        text = without_image_marks(&text);
    }
    (!text.is_empty() || images > 0).then_some(Said { text, images })
}

/// Without the "[Image #1]" the CLI types where an image was pasted: the images
/// are counted beside the words.
pub(crate) fn without_image_marks(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(at) = rest.find("[Image #") {
        let number = &rest[at + "[Image #".len()..];
        let digits = number.bytes().take_while(u8::is_ascii_digit).count();
        out.push_str(&rest[..at]);
        match number[digits..].strip_prefix(']') {
            Some(after) if digits > 0 => rest = after,
            _ => {
                out.push_str("[Image #");
                rest = number;
            }
        }
    }
    out.push_str(rest);
    out.trim().to_string()
}

/// What a person typed, as they typed it: a slash command without the tags the
/// CLI wraps it in, and nothing for what the CLI wrote itself.
fn typed(text: &str) -> Option<String> {
    let text = text.trim();
    if let Some(name) = tagged(text, "command-name") {
        let args = tagged(text, "command-args").unwrap_or_default();
        return Some(
            format!("{} {}", name.trim(), args.trim())
                .trim()
                .to_string(),
        );
    }
    if let Some(command) = tagged(text, "bash-input") {
        return Some(format!("! {}", command.trim()));
    }
    // Past what `is_injected` already knows.
    const ALSO_WRITTEN_BY_THE_CLI: [&str; 6] = [
        background::OPEN,
        teammate::OPEN,
        "<agent-message",
        "<bash-stdout",
        "<bash-stderr",
        "[Image: ",
    ];
    let also = |start: &&str| text.starts_with(start);
    if is_injected(text) || ALSO_WRITTEN_BY_THE_CLI.iter().any(also) {
        return None;
    }
    let text = without_tags(text, "pasted_content");
    let text = text.trim();
    (!text.is_empty()).then(|| text.to_string())
}

fn call_mut<'a>(
    calls: &HashMap<String, usize>,
    items: &'a mut [Item],
    id: &str,
) -> Option<&'a mut ToolCall> {
    match items.get_mut(*calls.get(id)?) {
        Some(Item {
            body: Body::Tool(call),
            ..
        }) => Some(call),
        _ => None,
    }
}

pub(crate) fn tagged<'a>(text: &'a str, tag: &str) -> Option<&'a str> {
    let open = format!("<{tag}>");
    let start = text.find(&open)? + open.len();
    let end = text[start..].find(&format!("</{tag}>"))? + start;
    Some(&text[start..end])
}

/// Without the `<tag …>` and `</tag …>` markers, keeping what's between them.
fn without_tags(text: &str, tag: &str) -> String {
    let (open, close) = (format!("<{tag}"), format!("</{tag}"));
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(at) = [rest.find(&open), rest.find(&close)]
        .into_iter()
        .flatten()
        .min()
    {
        let Some(end) = rest[at..].find('>') else {
            break;
        };
        out.push_str(&rest[..at]);
        rest = rest[at + end + 1..].trim_start_matches('\n');
    }
    out.push_str(rest);
    out
}

/// The results a user record carries, when that is what it is.
pub(crate) fn tool_results(content: Option<&Value>) -> Option<Vec<&Value>> {
    let results: Vec<&Value> = content?
        .as_array()?
        .iter()
        .filter(|block| str_of(block, "type") == "tool_result")
        .collect();
    (!results.is_empty()).then_some(results)
}

/// A picture pasted with a prompt: how the prompt counts them and how the phone
/// asks for one by its place among them.
pub(crate) fn is_image(block: &Value) -> bool {
    str_of(block, "type") == "image"
}

#[cfg(test)]
#[path = "agent_conversation_claude_tests.rs"]
mod tests;
