//! Codex's rollout as conversation entries. Codex writes each thing that
//! happened as one typed `item_completed` record once it's over, with the raw
//! model traffic beside it; only a rollout from before those records is read
//! from the traffic itself.
use crate::agent_conversation::{
    capped, list, str_of, AgentRun, Body, Item, NoticeKind, ToolCall, ToolState, What,
    PROMPT_CHARS, TEXT_CHARS,
};
use crate::agent_conversation_artifact::Artifacts;
use crate::agent_conversation_outcome::test_summary;
use crate::agent_conversation_thought as thought;
use crate::agent_conversation_tools::{exited, files, last_line, one_line, short_command, tried};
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
            "turn_aborted" => {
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
                let text = texts(item).join("\n\n");
                let images = list(item, "content").filter(|b| is_image(b)).count();
                if !text.is_empty() || images > 0 {
                    let text = capped(&text, PROMPT_CHARS);
                    let body = Body::Prompt {
                        text,
                        images,
                        turn: None,
                        origin: None,
                        checkpoint: None,
                    };
                    self.push(id, at, body);
                    self.turn.started(self.items.len() - 1);
                }
            }
            "AgentMessage" => self.said(id, at, &texts(item).join("\n\n")),
            "Plan" => self.said(id, at, str_of(item, "text")),
            "CommandExecution" => self.push(id, at, Body::Tool(command_run(item))),
            "FileChange" => {
                for (n, call) in file_changes(item).into_iter().enumerate() {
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

    fn message(&mut self, record: &Value, payload: &Value, at: Option<i64>) {
        if self.typed {
            return;
        }
        let text = texts(payload).join("\n\n");
        let id = self.untyped_id(str_of(record, "timestamp"));
        let body = match str_of(payload, "role") {
            "user" if !injected(&text) => Body::Prompt {
                text: capped(&text, PROMPT_CHARS),
                images: 0,
                turn: None,
                origin: None,
                checkpoint: None,
            },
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
        || line.contains("\"thread_rolled_back\"")
        || (!typed && line.contains("\"type\":\"message\""))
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
fn injected(text: &str) -> bool {
    let text = text.trim_start();
    text.is_empty() || text.starts_with('<') || text.starts_with("# AGENTS.md instructions")
}

/// A call still running reads as it goes ("Running"), one that's over as it went
/// ("Ran"), and one that failed says why when Codex does.
fn settle(call: &mut ToolCall, item: &Value) {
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

fn command_run(item: &Value) -> ToolCall {
    let parsed: Vec<&Value> = list(item, "parsed_cmd").collect();
    let every = |kind: &str| !parsed.is_empty() && parsed.iter().all(|p| str_of(p, "type") == kind);
    let mut call = if every("read") {
        let paths: Vec<&str> = parsed.iter().map(|p| str_of(p, "path")).collect();
        let mut call = ToolCall::new(What::Read, "Reading", files(&paths))
            .code()
            .then("Read");
        if let [one] = paths[..] {
            call.path = absolute(one, str_of(item, "cwd"));
        }
        call
    } else if every("search") {
        ToolCall::new(
            What::Search,
            "Searching",
            one_line(str_of(parsed[0], "query")),
        )
        .code()
        .then("Searched")
    } else if every("list_files") {
        match one_line(str_of(parsed[0], "path")) {
            path if path.is_empty() => ToolCall::new(What::Search, "Listing", "files"),
            path => ToolCall::new(What::Search, "Listing", path).code(),
        }
        .then("Listed")
    } else {
        ToolCall::new(What::Run, "Running", short_command(&script(item)))
            .code()
            .then("Ran")
    };
    settle(&mut call, item);
    let tests = (call.what == What::Run && call.state != ToolState::Running)
        .then(|| test_summary(output(item)))
        .flatten();
    if let Some(tests) = tests {
        call.note = tests;
    } else if let Some(code) = item.get("exit_code").and_then(Value::as_i64) {
        if code != 0 && call.state == ToolState::Failed {
            call.note = exited(code, output(item));
        }
    } else if str_of(item, "status") == "declined" {
        call.note = "denied".into();
    }
    call
}

/// Why a call failed, as Codex writes it: a string, or `{ message }`.
pub(crate) fn error(item: &Value) -> &str {
    let error = item.get("error").unwrap_or(&Value::Null);
    error.as_str().unwrap_or_else(|| str_of(error, "message"))
}

/// What a command printed.
pub(crate) fn output(item: &Value) -> &str {
    ["aggregated_output", "formatted_output", "stdout"]
        .iter()
        .map(|key| str_of(item, key))
        .find(|text| !text.is_empty())
        .unwrap_or_default()
}

/// What the shell was given to run.
pub(crate) fn script(item: &Value) -> String {
    let words: Vec<&str> = list(item, "command").filter_map(Value::as_str).collect();
    match words[..] {
        [_, flag, script] if flag.starts_with('-') || flag.starts_with('/') => script.to_string(),
        _ => words.join(" "),
    }
}

/// Codex names a file as its command did, from the folder it ran in.
pub(crate) fn absolute(path: &str, cwd: &str) -> String {
    let rooted = path.starts_with(['/', '\\', '~']) || path.as_bytes().get(1) == Some(&b':');
    if rooted || cwd.is_empty() {
        return path.to_string();
    }
    format!("{}/{path}", cwd.trim_end_matches(['/', '\\']))
}

/// Each file of a change, in the order of their paths.
fn file_changes(item: &Value) -> Vec<ToolCall> {
    let Some(changes) = item.get("changes").and_then(Value::as_object) else {
        return Vec::new();
    };
    changes
        .iter()
        .map(|(path, change)| {
            let kind = str_of(change, "type");
            let (doing, done) = match kind {
                "add" => ("Creating", "Created"),
                "delete" => ("Deleting", "Deleted"),
                _ => ("Editing", "Edited"),
            };
            let mut call = ToolCall::file(What::Edit, doing, path).then(done);
            match kind {
                "add" => call.added = Some(str_of(change, "content").lines().count()),
                "delete" => {}
                _ => {
                    let (added, removed) = diff_counts(str_of(change, "unified_diff"));
                    (call.added, call.removed) = (Some(added), Some(removed));
                }
            }
            settle(&mut call, item);
            call
        })
        .collect()
}

fn diff_counts(diff: &str) -> (usize, usize) {
    let counted = |sign: char, header: &str| {
        diff.lines()
            .filter(|line| line.starts_with(sign) && !line.starts_with(header))
            .count()
    };
    (counted('+', "+++ "), counted('-', "--- "))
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
