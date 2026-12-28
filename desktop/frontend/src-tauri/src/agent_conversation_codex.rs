//! Codex's rollout as conversation entries. Codex writes each thing that
//! happened as one typed `item_completed` record once it's over, with the raw
//! model traffic beside it; only a rollout from before those records is read
//! from the traffic itself.
use crate::agent_conversation::{
    capped, list, str_of, AgentRun, Body, Item, NoticeKind, ToolCall, ToolState, What,
    TEXT_CHARS,
};
use crate::agent_conversation_artifact::Artifacts;
use crate::agent_conversation_claude::without_image_marks;
use crate::agent_conversation_codex_commands::{command_run, script};
use crate::agent_conversation_codex_edits::file_changes;
use crate::agent_conversation_codex_turns::{compacted_by_hand, place, place_by_time, Current};
use crate::agent_conversation_thought as thought;
use crate::agent_conversation_tools::{last_line, one_line, tried};
use crate::agent_conversation_turn::{Context, TurnTally};
use crate::agent_usage::timestamp_millis;
use serde_json::Value;

#[derive(Default)]
pub(crate) struct CodexParser {
    items: Vec<Item>,
    /// From the model traffic, until the first typed record shows this rollout
    /// has them.
    untyped: Vec<Item>,
    typed: bool,
    /// Turns were taken away from before what was read.
    lost: bool,
    turn: TurnTally,
    current: Current,
    artifacts: Artifacts,
}

impl CodexParser {
    pub(crate) fn items(&self) -> &[Item] {
        if self.typed {
            &self.items
        } else {
            &self.untyped
        }
    }

    pub(crate) fn lost(&self) -> bool {
        self.lost
    }

    pub(crate) fn context(&self) -> Option<Context> {
        self.turn.context()
    }

    pub(crate) fn feed(&mut self, line: &str) {
        if !matters(line, self.typed) {
            return;
        }
        let Ok(record) = serde_json::from_str::<Value>(line) else {
            return;
        };
        let Some(payload) = record.get("payload") else {
            return;
        };
        if str_of(&record, "type") == "turn_context" {
            self.current.is(payload);
            self.turn.codex_context(payload);
            return;
        }
        let at = written_at(&record, payload);
        match str_of(payload, "type") {
            "token_count" => {
                self.turn
                    .codex_count(payload.get("info").unwrap_or(&Value::Null));
                self.turn.write(&mut self.items);
            }
            "item_completed" => self.completed(payload, at),
            "task_started" => self.current.is(payload),
            "task_complete" => self.ended(payload, at),
            "turn_aborted" => {
                self.current.ended(payload);
                let id = format!("{}:aborted", str_of(payload, "turn_id"));
                self.push(id, at, notice(NoticeKind::Interrupted, "Interrupted"));
            }
            "thread_rolled_back" => {
                let turns = payload.get("num_turns").and_then(Value::as_u64);
                self.drop_turns(turns.unwrap_or(0) as usize);
            }
            "message" => self.message(&record, payload, at),
            _ => {}
        }
    }

    fn completed(&mut self, payload: &Value, at: Option<i64>) {
        let Some(item) = payload.get("item") else {
            return;
        };
        // What the window's traffic held before this is the same conversation.
        if !self.typed {
            self.typed = true;
            self.untyped.clear();
        }
        let id = item_id(payload, item);
        match str_of(item, "type") {
            "UserMessage" => {
                let (text, images) = asked(item);
                if !text.is_empty() || images > 0 {
                    self.push(id, at, Body::asked(&text, images));
                    self.turn.started(self.items.len() - 1);
                }
            }
            "AgentMessage" => self.said(id, at, &texts(item).join("\n\n")),
            "Plan" => self.said(id, at, str_of(item, "text")),
            "CommandExecution" => self.ran(id, at, payload, item),
            "FileChange" => {
                for (n, mut call) in file_changes(item).into_iter().enumerate() {
                    settle(&mut call, item);
                    self.push(format!("{id}#{n}"), at, Body::Tool(call));
                }
            }
            "McpToolCall" => {
                let (server, tool) = (str_of(item, "server"), str_of(item, "tool"));
                let mut call = ToolCall::new(What::Other, "Using", tool)
                    .code()
                    .then("Used");
                call.note = server.replace('_', " ");
                let input = item.get("arguments").unwrap_or(&Value::Null);
                self.artifacts.started(&id, server, tool, input, &mut call);
                settle(&mut call, item);
                self.artifacts.settled(&id, item.get("result"), &mut call);
                self.push(id, at, Body::Tool(call));
            }
            "Extension" if str_of(item, "kind") == "web.search" => {
                if let Some(call) = web_search(item) {
                    self.push(id, at, Body::Tool(call));
                }
            }
            "ImageView" => {
                let call = ToolCall::file(What::Read, "Viewed", str_of(item, "path"));
                self.push(id, at, Body::Tool(call));
            }
            "SubAgentActivity" if str_of(item, "kind") == "started" => {
                let agent = str_of(item, "agent_path")
                    .rsplit('/')
                    .next()
                    .unwrap_or_default();
                let mut call = ToolCall::new(What::Other, "Started agent", agent);
                call.agent = Some(AgentRun::default());
                self.push(id, at, Body::Tool(call));
            }
            "Reasoning" => {
                let ms = |k: &str| payload.get(k).and_then(Value::as_i64);
                let took = thought::between(ms("started_at_ms"), ms("completed_at_ms"));
                let mut words = said(item, "summary_text");
                if words.is_empty() {
                    words = said(item, "raw_content");
                }
                thought::push(&mut self.items, id, at, took, &words.join("\n\n"));
            }
            "ContextCompaction" => self.push(
                id,
                at,
                notice(NoticeKind::Compacted, "Conversation compacted"),
            ),
            _ => {}
        }
    }

    /// A command, in the turn it was started in.
    fn ran(&mut self, id: String, at: Option<i64>, payload: &Value, item: &Value) {
        let run = Body::Tool(command_run(item));
        if str_of(item, "source") == "user_shell" {
            let to = at.map_or(self.items.len(), |at| place_by_time(&self.items, at));
            let typed = Body::asked(&format!("! {}", script(item)), 0);
            self.insert(to, format!("{id}#typed"), at, typed);
            return self.insert(to + 1, id, at, run);
        }
        let turn = str_of(payload, "turn_id");
        if !self.current.past(turn) {
            return self.push(id, at, run);
        }
        match at.and_then(|at| place(&self.items, turn, at)) {
            Some(to) => self.insert(to, id, at, run),
            None => {
                self.lost = true;
                self.push(id, at, run);
            }
        }
    }

    /// A turn that's over: why, when it failed, and the prompt a /compact was.
    fn ended(&mut self, payload: &Value, at: Option<i64>) {
        self.current.ended(payload);
        let turn = str_of(payload, "turn_id");
        let reason = error(payload);
        if !reason.is_empty() {
            let reason = capped(reason, TEXT_CHARS);
            self.push(
                format!("{turn}:error"),
                at,
                notice(NoticeKind::Error, &reason),
            );
        }
        if let Some(to) = compacted_by_hand(&self.items, turn) {
            let began = self.items[to].at;
            self.insert(to, format!("{turn}:compact"), began, Body::asked("/compact", 0));
        }
    }

    fn message(&mut self, record: &Value, payload: &Value, at: Option<i64>) {
        if self.typed {
            return;
        }
        let text = texts(payload).join("\n\n");
        let id = self.untyped_id(str_of(record, "timestamp"));
        let body = match str_of(payload, "role") {
            "user" if !injected(&text) => Body::asked(&text, 0),
            "assistant" if !text.trim().is_empty() => Body::Text {
                text: capped(text.trim(), TEXT_CHARS),
                media: Vec::new(),
            },
            _ => return,
        };
        self.untyped.push(Item { id, at, body });
    }

    /// The same wherever the reading started: several can share a time.
    fn untyped_id(&self, timestamp: &str) -> String {
        let same = |item: &&Item| item.id.rsplit_once(':').map(|(at, _)| at) == Some(timestamp);
        let n = self.untyped.iter().rev().take_while(same).count();
        format!("{timestamp}:{n}")
    }

    fn said(&mut self, id: String, at: Option<i64>, text: &str) {
        let text = text.trim();
        if !text.is_empty() {
            let text = capped(text, TEXT_CHARS);
            self.push(
                id,
                at,
                Body::Text {
                    text,
                    media: Vec::new(),
                },
            );
        }
    }

    /// Going back takes the last turns away, each from its prompt on.
    fn drop_turns(&mut self, turns: usize) {
        for _ in 0..turns {
            let prompt = |item: &Item| matches!(item.body, Body::Prompt { .. });
            let Some(at) = self.items.iter().rposition(prompt) else {
                self.lost = true;
                return;
            };
            self.items.truncate(at);
            self.turn.cut(at);
        }
    }

    fn push(&mut self, id: String, at: Option<i64>, body: Body) {
        self.items.push(Item { id, at, body });
    }

    fn insert(&mut self, to: usize, id: String, at: Option<i64>, body: Body) {
        let opens_turn = to == self.items.len() && matches!(body, Body::Prompt { .. });
        self.items.insert(to, Item { id, at, body });
        self.turn.inserted(to);
        if opens_turn {
            self.turn.started(to);
        }
    }
}

/// What the person asked in a "UserMessage", however long, and how many pictures
/// came with it.
pub(crate) fn asked(item: &Value) -> (String, usize) {
    let text = texts(item).join("\n\n");
    match list(item, "content").filter(|b| is_image(b)).count() {
        0 => (text, 0),
        images => (without_image_marks(&text), images),
    }
}

/// The words in a list of them: strings, or parts that hold a "text".
fn said(item: &Value, key: &str) -> Vec<String> {
    list(item, key)
        .filter_map(|part| part.as_str().or_else(|| part.get("text")?.as_str()))
        .map(str::trim)
        .filter(|words| !words.is_empty())
        .map(String::from)
        .collect()
}

/// When an entry was written. A typed record is written once its item is over,
/// and says when that started: for a command, when it was run.
fn written_at(record: &Value, payload: &Value) -> Option<i64> {
    let started = payload.get("started_at_ms").and_then(Value::as_i64);
    started
        .filter(|ms| *ms > 0)
        .or_else(|| timestamp_millis(record))
}

fn matters(line: &str, typed: bool) -> bool {
    line.contains("\"item_completed\"")
        || line.contains("\"turn_context\"")
        || line.contains("\"token_count\"")
        || line.contains("\"turn_aborted\"")
        || line.contains("\"task_started\"")
        || line.contains("\"task_complete\"")
        || line.contains("\"thread_rolled_back\"")
        || (!typed && line.contains("\"type\":\"message\""))
}

/// Of the messages written at `timestamp`, before Codex had typed records.
pub(crate) fn first_untyped_id(timestamp: &str) -> String {
    format!("{timestamp}:0")
}

/// An item is numbered within its turn.
pub(crate) fn item_id(payload: &Value, item: &Value) -> String {
    format!("{}:{}", str_of(payload, "turn_id"), str_of(item, "id"))
}

fn notice(notice: NoticeKind, text: &str) -> Body {
    Body::Notice {
        text: text.into(),
        notice,
        turn: None,
        resumed: false,
    }
}

fn texts(value: &Value) -> Vec<String> {
    list(value, "content")
        .filter_map(|block| block.get("text")?.as_str())
        .map(|text| text.trim().to_string())
        .filter(|text| !text.is_empty())
        .collect()
}

/// Codex opens a session with its instructions and surroundings in user messages.
pub(crate) fn injected(text: &str) -> bool {
    let text = text.trim_start();
    text.is_empty() || text.starts_with('<') || text.starts_with("# AGENTS.md instructions")
}

/// A call still running reads as it goes ("Running"), one that's over as it went
/// ("Ran"), and one that failed says why when Codex does.
pub(crate) fn settle(call: &mut ToolCall, item: &Value) {
    match str_of(item, "status") {
        "failed" | "declined" => {
            call.over(ToolState::Failed);
            tried(call);
            if let Some(reason) = last_line(error(item)) {
                call.note = reason;
            }
        }
        "in_progress" | "inProgress" => call.state = ToolState::Running,
        _ => call.over(ToolState::Done),
    }
}

/// Why a call failed, as Codex writes it: a string, or `{ message }`.
pub(crate) fn error(item: &Value) -> &str {
    let error = item.get("error").unwrap_or(&Value::Null);
    error.as_str().unwrap_or_else(|| str_of(error, "message"))
}

fn web_search(item: &Value) -> Option<ToolCall> {
    let action = item.get("action").unwrap_or(&Value::Null);
    let url = str_of(action, "url");
    if !url.is_empty() {
        return Some(ToolCall::new(What::Other, "Fetched", one_line(url)).code());
    }
    let query = str_of(item, "query");
    (!query.is_empty()).then(|| ToolCall::new(What::Search, "Searched the web", one_line(query)))
}

/// A picture pasted with a prompt: how the prompt counts them and how the phone
/// asks for one by its place among them.
pub(crate) fn is_image(block: &Value) -> bool {
    str_of(block, "type").contains("image")
}

#[cfg(test)]
#[path = "agent_conversation_codex_tests.rs"]
mod tests;
