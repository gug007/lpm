//! OpenCode's messages as conversation entries. An answer is one message that
//! holds what it said, thought and did in order, and grows as it goes; a message
//! that changed is read again from where it starts (agent_conversation_opencode_rows.rs).
use crate::agent_conversation::{
    capped, first_of, list, str_of, Body, Item, NoticeKind, What, PROMPT_CHARS, TEXT_CHARS,
};
use crate::agent_conversation_opencode_tools::{self as tools, calls, command_run};
use crate::agent_conversation_thought as thought;
use crate::agent_conversation_turn::TurnTally;
use crate::agent_opencode_store::Row;
use serde_json::Value;
use std::collections::HashMap;

#[derive(Default)]
pub(crate) struct OpenCodeParser {
    /// The folder the session runs in.
    directory: String,
    items: Vec<Item>,
    turn: TurnTally,
    /// Work sent to the background, by the id OpenCode gave it: where its call is.
    away: HashMap<String, usize>,
}

/// How far the entries went before a message was read.
pub(crate) struct Mark {
    len: usize,
    /// The thought they ended on, which the message may add to.
    thought: Option<Item>,
}

impl OpenCodeParser {
    pub(crate) fn new(directory: String) -> Self {
        Self {
            directory,
            ..Self::default()
        }
    }

    pub(crate) fn items(&self) -> &[Item] {
        &self.items
    }

    pub(crate) fn items_mut(&mut self) -> &mut [Item] {
        &mut self.items
    }

    pub(crate) fn mark(&self) -> Mark {
        let thought = self
            .items
            .last()
            .filter(|item| matches!(&item.body, Body::Tool(call) if call.what == What::Think));
        Mark {
            len: self.items.len(),
            thought: thought.cloned(),
        }
    }

    pub(crate) fn back_to(&mut self, mark: &Mark) {
        self.items.truncate(mark.len);
        if let (Some(last), Some(thought)) = (self.items.last_mut(), &mark.thought) {
            last.clone_from(thought);
        }
        self.turn.cut(mark.len);
        self.away.retain(|_, at| *at < mark.len);
    }

    pub(crate) fn feed(&mut self, row: &Row) {
        let data = &row.data;
        match row.kind.as_str() {
            "user" => {
                let (text, images) = asked(data);
                self.prompt(row, &text, images);
            }
            "skill" => {
                let name = format!("/{}", str_of(data, "name").trim_start_matches('/'));
                self.prompt(row, &name, 0);
            }
            "assistant" => self.answer(row),
            "shell" => {
                let call = command_run(data);
                self.push(row.id.clone(), ms(data, "created"), Body::Tool(call));
            }
            "synthetic" => self.came_back(row),
            "compaction" => match str_of(data, "status") {
                "completed" => {
                    self.notice(row, NoticeKind::Compacted, "Conversation compacted");
                }
                "failed" => {
                    let why = message(data);
                    self.notice(row, NoticeKind::Error, why.unwrap_or("Couldn't compact"));
                }
                _ => {}
            },
            "idle" => match str_of(data, "outcome") {
                "interrupted" => self.notice(row, NoticeKind::Interrupted, "Interrupted"),
                // The answer it failed in says so too, when there was one.
                "failed" if !self.ends_on_error() => {
                    let why = message(data);
                    self.notice(row, NoticeKind::Error, why.unwrap_or("The turn failed"));
                }
                _ => {}
            },
            _ => {}
        }
    }

    fn prompt(&mut self, row: &Row, text: &str, images: usize) {
        let text = text.trim();
        if text.is_empty() && images == 0 {
            return;
        }
        let body = Body::asked(text, images);
        self.push(row.id.clone(), ms(&row.data, "created"), body);
        self.turn.started(self.items.len() - 1);
    }

    fn answer(&mut self, row: &Row) {
        let data = &row.data;
        let parts: Vec<&Value> = list(data, "content").collect();
        let written = ms(data, "streamed").or_else(|| ms(data, "created"));
        for (n, part) in parts.iter().enumerate() {
            let id = format!("{}:{n}", row.id);
            let at = ms(part, "created");
            match str_of(part, "type") {
                "text" => {
                    let next = parts.get(n + 1).and_then(|next| ms(next, "created"));
                    self.said(id, next.or(written), str_of(part, "text"));
                }
                "reasoning" => {
                    if let Some(over) = ms(part, "completed") {
                        let took = thought::between(at, Some(over));
                        thought::push(&mut self.items, id, at, took, str_of(part, "text"));
                    }
                }
                "tool" => {
                    if let Some(work) = tools::background(part) {
                        self.away.insert(work.to_string(), self.items.len());
                    }
                    for (file, call) in calls(part, &self.directory).into_iter().enumerate() {
                        let id = match file {
                            0 => id.clone(),
                            _ => format!("{id}#{file}"),
                        };
                        self.push(id, at, Body::Tool(call));
                    }
                }
                _ => {}
            }
        }
        self.went_wrong(row, parts.is_empty());
        self.turn.opencode_reply(&row.id, data);
        self.turn.write(&mut self.items);
    }

    /// Why an answer stopped, or why there's none yet: a request that failed is
    /// tried again until it's answered or given up on.
    fn went_wrong(&mut self, row: &Row, unanswered: bool) {
        let data = &row.data;
        if let Some(retry) = data.get("retry").filter(|_| unanswered) {
            let attempt = retry.get("attempt").and_then(Value::as_u64).unwrap_or(1);
            let why = message(retry).unwrap_or("The request failed");
            let why = format!("{why} Trying again, attempt {attempt}.");
            self.notice(row, NoticeKind::Warning, &why);
        } else if let Some(why) = message(data).filter(|_| !cut_short(data)) {
            self.notice(row, NoticeKind::Error, why);
        }
    }

    /// Work that went to the background is over: its call says how it went, and
    /// the agent takes it up in a turn of its own.
    fn came_back(&mut self, row: &Row) {
        let Some(detail) = row.data.get("metadata") else {
            return;
        };
        let work = first_of(detail, &["childID", "shellID"]);
        let called = work.and_then(|work| self.away.get(work)).copied();
        // What the person ran themselves is there already.
        let source = str_of(detail, "source");
        if called.is_none() && (source != "subagent" && detail.get("jobID").is_none()) {
            return;
        }
        let text = str_of(&row.data, "text");
        if let Some(Item {
            body: Body::Tool(call),
            ..
        }) = called.and_then(|at| self.items.get_mut(at))
        {
            tools::came_back(call, detail, text);
        }
        let said = tools::ended(source, str_of(&row.data, "description"), detail);
        self.notice(row, NoticeKind::Background, &said);
        self.turn.started(self.items.len() - 1);
    }

    fn said(&mut self, id: String, at: Option<i64>, text: &str) {
        let text = text.trim();
        if !text.is_empty() {
            let body = Body::Text {
                text: capped(text, TEXT_CHARS),
                media: Vec::new(),
            };
            self.push(id, at, body);
        }
    }

    fn ends_on_error(&self) -> bool {
        let last = self.items.last().map(|item| &item.body);
        matches!(
            last,
            Some(Body::Notice {
                notice: NoticeKind::Error,
                ..
            })
        )
    }

    fn notice(&mut self, row: &Row, notice: NoticeKind, text: &str) {
        let body = Body::Notice {
            text: capped(text.trim(), PROMPT_CHARS),
            notice,
            turn: None,
            resumed: false,
        };
        // An answer's own entries are numbered after it.
        self.push(row.id.clone(), ms(&row.data, "created"), body);
    }

    fn push(&mut self, id: String, at: Option<i64>, body: Body) {
        self.items.push(Item { id, at, body });
    }
}

/// When `value` was created, streamed or completed, in ms.
pub(crate) fn ms(value: &Value, key: &str) -> Option<i64> {
    value.get("time")?.get(key)?.as_i64().filter(|at| *at > 0)
}

/// What the error `value` holds says.
pub(crate) fn message(value: &Value) -> Option<&str> {
    let said = str_of(value.get("error")?, "message").trim();
    (!said.is_empty()).then_some(said)
}

/// Whether it ended on being stopped rather than on something that went wrong.
pub(crate) fn cut_short(value: &Value) -> bool {
    value
        .get("error")
        .is_some_and(|error| str_of(error, "type") == "aborted")
}

/// Without the "[Image 1]" put where a picture was pasted: they're counted beside
/// the words. One mentioned by its path keeps it.
/// What the person asked in a "user" message, however long, and how many pictures
/// came with it.
pub(crate) fn asked(data: &Value) -> (String, usize) {
    let images: Vec<&Value> = list(data, "files").filter(|f| is_image(f)).collect();
    let text = without_image_marks(str_of(data, "text"), &images);
    (text.trim().to_string(), images.len())
}

fn without_image_marks(text: &str, images: &[&Value]) -> String {
    images
        .iter()
        .filter_map(|image| image.get("mention"))
        .map(|mention| str_of(mention, "text"))
        .filter(|mark| mark.starts_with("[Image "))
        .fold(text.to_string(), |text, mark| text.replacen(mark, "", 1))
}

pub(crate) fn is_image(file: &Value) -> bool {
    str_of(file, "mime").starts_with("image/")
}

#[cfg(test)]
#[path = "agent_conversation_opencode_tests.rs"]
mod tests;
