//! What one tool call was given and what came back, read when its line is opened:
//! the list itself carries only the line.
use crate::action_exec::as_shown;
use crate::agent_conversation::{flag, list, str_of, Transcript};
use crate::agent_conversation_answers::answered;
use crate::agent_conversation_asked as asked;
use crate::agent_conversation_background as background;
use crate::agent_conversation_claude::tool_results;
use crate::agent_conversation_codex::{error, item_id};
use crate::agent_conversation_codex_commands::{output, script};
use crate::agent_conversation_codex_edits::renamed_to;
use crate::agent_conversation_opencode_detail as opencode;
use crate::agent_conversation_plan as plan;
use crate::agent_conversation_proposal::proposed;
use crate::agent_conversation_tools::{
    cut_short, refused_with, result_text, subagent_report, teammate_started,
};
use crate::agent_conversation_workflow as workflow;
use crate::agent_session_titles::AgentProvider;
use serde::Serialize;
use serde_json::Value;
use std::borrow::Cow;
use std::fs::File;
use std::io::{self, BufRead, BufReader, Read};
use std::path::Path;

/// What a step opens with room for: the rest is read when it's asked for.
pub(crate) const PART_CHARS: usize = 6_000;
/// How far past where a part is cut the end of a line is looked for.
const LINE_REACH: usize = 400;

#[derive(Debug, Clone, PartialEq, Serialize)]
pub(crate) struct Part {
    #[serde(skip_serializing_if = "String::is_empty")]
    pub(crate) label: String,
    pub(crate) style: Style,
    /// Starts or ends with "…" where it's cut.
    pub(crate) text: String,
    /// How many characters were left out before `text`.
    #[serde(skip_serializing_if = "crate::agent_conversation::is_zero")]
    pub(crate) earlier: usize,
    /// How many were left out after it.
    #[serde(skip_serializing_if = "crate::agent_conversation::is_zero")]
    pub(crate) later: usize,
    /// Cut, it keeps its end, where a command says how it went.
    #[serde(skip)]
    ending: bool,
}

impl Part {
    /// The part with no more than `room` characters, cut between lines when one
    /// ends nearby.
    fn cut_to(mut self, room: usize) -> Self {
        let total = self.text.chars().count();
        if total <= room {
            return self;
        }
        let byte = |chars: usize| {
            let at = self.text.char_indices().nth(chars);
            at.map_or(self.text.len(), |(at, _)| at)
        };
        if self.ending {
            let from = byte(total - room);
            let reach = byte(total - room + LINE_REACH.min(room));
            let line = self.text[from..reach].find('\n').map(|at| from + at + 1);
            let kept = &self.text[line.unwrap_or(from)..];
            self.earlier = total - kept.chars().count();
            self.text = format!("…{}{kept}", if line.is_some() { "\n" } else { "" });
        } else {
            let to = byte(room);
            let reach = byte(room - LINE_REACH.min(room));
            let line = self.text[reach..to].rfind('\n').map(|at| reach + at);
            let kept = &self.text[..line.unwrap_or(to)];
            self.later = total - kept.chars().count();
            self.text = format!("{kept}{}…", if line.is_some() { "\n" } else { "" });
        }
        self
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Style {
    Code,
    Diff,
    Markdown,
}

/// The parts of the call `id` names, each cut to `room` characters; empty when
/// there is nothing more to show than its line. A prompt is one part, all it
/// says. `None` when the conversation no longer has it.
pub(crate) fn read(
    transcript: &Transcript,
    id: &str,
    room: usize,
) -> io::Result<Option<Vec<Part>>> {
    let parts = match transcript.provider {
        AgentProvider::Claude => claude(transcript, id),
        AgentProvider::Codex => codex(transcript, id),
        AgentProvider::OpenCode => opencode::parts(&transcript.path, id),
    }?;
    if parts.as_ref().is_some_and(|parts| !parts.is_empty()) {
        return Ok(parts.map(|parts| parts.into_iter().map(|part| part.cut_to(room)).collect()));
    }
    let whole = asked::text(transcript, id)?.map(|text| whole("", Style::Markdown, text));
    Ok(whole.map(|part| vec![part]).or(parts))
}

/// A call with no result yet shows what it will change: approving it is
/// approving that.
fn claude(transcript: &Transcript, id: &str) -> io::Result<Option<Vec<Part>>> {
    let mut call: Option<(String, Vec<Part>)> = None;
    let mut proposal = None;
    let mut approved = None;
    let mut sent_off = None;
    each_line_with(transcript, id, |line| {
        let Ok(record) = serde_json::from_str::<Value>(line) else {
            return true;
        };
        let content = record.get("message").and_then(|m| m.get("content"));
        if let Some((name, input)) = tool_use(content, id) {
            call = Some((
                name.to_string(),
                claude_input(name, input).into_iter().collect(),
            ));
            proposal = proposed(name, input);
            return true;
        }
        let result = tool_results(content)
            .into_iter()
            .flatten()
            .find(|result| str_of(result, "tool_use_id") == id);
        let (Some(result), Some((name, parts))) = (result, &mut call) else {
            return true;
        };
        if !cut_short(&record) {
            claude_result(parts, name, result, record.get("toolUseResult"));
        }
        let detail = record.get("toolUseResult");
        sent_off = detail
            .filter(|d| flag(d, "isAsync"))
            .map(|d| str_of(d, "agentId").to_string())
            .filter(|agent| !agent.is_empty());
        approved = plan::approved(detail);
        proposal = None;
        false
    })?;
    let Some((name, mut parts)) = call else {
        return Ok(None);
    };
    if name == "ExitPlanMode" {
        let plan = match approved {
            Some(plan) => plan,
            None => plan::put_up(transcript, id)?,
        };
        parts.splice(0..0, part("", Style::Markdown, &plan));
    }
    if let Some(agent) = sent_off {
        let report = reported(transcript, &agent)?;
        parts.extend(ending_part("Output", Style::Markdown, &report));
    }
    Ok(Some(parts.into_iter().chain(proposal).collect()))
}

/// What a subagent sent to the background reported last.
fn reported(transcript: &Transcript, agent: &str) -> io::Result<String> {
    let mut report = String::new();
    each_line_with(transcript, agent, |line| {
        if let Ok(record) = serde_json::from_str::<Value>(line) {
            if let Some(found) = background::report_in(&record, agent) {
                report = found.to_string();
            }
        }
        true
    })?;
    Ok(report)
}

fn tool_use<'a>(content: Option<&'a Value>, id: &str) -> Option<(&'a str, &'a Value)> {
    let block = content?
        .as_array()?
        .iter()
        .find(|block| str_of(block, "type") == "tool_use" && str_of(block, "id") == id)?;
    Some((
        str_of(block, "name"),
        block.get("input").unwrap_or(&Value::Null),
    ))
}

fn claude_input(name: &str, input: &Value) -> Option<Part> {
    let field = |key: &str| str_of(input, key);
    match name {
        "Bash" | "PowerShell" => part("Command", Style::Code, field("command")),
        "Read" | "Edit" | "MultiEdit" | "Write" => part("File", Style::Code, field("file_path")),
        "NotebookEdit" => part("File", Style::Code, field("notebook_path")),
        "Grep" | "Glob" => part("Pattern", Style::Code, field("pattern")),
        "WebSearch" => part("Search", Style::Markdown, field("query")),
        "WebFetch" => part("Page", Style::Code, field("url")),
        "Agent" | "Task" => part("Task", Style::Markdown, field("prompt")),
        "SendMessage" => part("Message", Style::Markdown, field("message")),
        "ExitPlanMode" => None,
        "AskUserQuestion" => part("", Style::Markdown, &questions(input)),
        "TodoWrite" => part("", Style::Markdown, &todos(input)),
        "Skill" => part("Arguments", Style::Markdown, field("args")),
        _ => match input.as_object() {
            Some(fields) if !fields.is_empty() => part("Input", Style::Code, &pretty(input)),
            _ => None,
        },
    }
}

fn claude_result(parts: &mut Vec<Part>, name: &str, result: &Value, detail: Option<&Value>) {
    let failed = flag(result, "is_error");
    if let Some(patch) = detail.and_then(|d| d.get("structuredPatch")?.as_array()) {
        let diff = patch_text(patch);
        if diff.is_empty() {
            let content = detail.map(|d| str_of(d, "content")).unwrap_or_default();
            parts.extend(part("Contents", Style::Code, content));
        } else {
            parts.extend(part("", Style::Diff, &diff));
        }
        return;
    }
    if let Some(answers) = detail.and_then(answered) {
        let text = answers
            .iter()
            .map(|a| format!("**{}**\n{}", a.question, a.answer))
            .collect::<Vec<_>>()
            .join("\n\n");
        *parts = part("", Style::Markdown, &text).into_iter().collect();
        return;
    }
    // What a file holds is a tap away in the file itself. A subagent started
    // in the background or as a teammate answers its call at once, in words
    // meant for Claude: what it reports comes later.
    let started =
        detail.is_some_and(|d| flag(d, "isAsync") || teammate_started(d) || workflow::launched(d));
    if (name == "Read" || started) && !failed {
        return;
    }
    if failed {
        if let Some(said) = refused_with(&result_text(result)) {
            parts.extend(part("Your note", Style::Markdown, said));
            return;
        }
    }
    let text = match detail {
        _ if matches!(name, "Agent" | "Task") && !failed => subagent_report(result, detail),
        Some(detail) if detail.get("stdout").is_some() => {
            [str_of(detail, "stdout"), str_of(detail, "stderr")]
                .iter()
                .map(|text| text.trim_end())
                .filter(|text| !text.is_empty())
                .collect::<Vec<_>>()
                .join("\n")
        }
        _ => result_text(result),
    };
    let label = if failed { "Error" } else { "Output" };
    let style = match name {
        "Agent" | "Task" | "WebFetch" | "WebSearch" if !failed => Style::Markdown,
        _ => Style::Code,
    };
    parts.extend(ending_part(label, style, &text));
}

pub(crate) fn questions(input: &Value) -> String {
    list(input, "questions")
        .map(|question| {
            let options = list(question, "options")
                .map(|option| format!("- {}", str_of(option, "label")))
                .collect::<Vec<_>>()
                .join("\n");
            format!("**{}**\n{options}", str_of(question, "question"))
        })
        .collect::<Vec<_>>()
        .join("\n\n")
}

pub(crate) fn todos(input: &Value) -> String {
    list(input, "todos")
        .map(|todo| match str_of(todo, "status") {
            "completed" => format!("- ✓ {}", str_of(todo, "content")),
            _ => format!("- {}", str_of(todo, "content")),
        })
        .collect::<Vec<_>>()
        .join("\n")
}

fn patch_text(patch: &[Value]) -> String {
    patch
        .iter()
        .map(|hunk| {
            let number = |key: &str| hunk.get(key).and_then(Value::as_u64).unwrap_or(0);
            let lines = list(hunk, "lines")
                .filter_map(Value::as_str)
                .collect::<Vec<_>>()
                .join("\n");
            format!(
                "@@ -{},{} +{},{} @@\n{lines}",
                number("oldStart"),
                number("oldLines"),
                number("newStart"),
                number("newLines"),
            )
        })
        .collect::<Vec<_>>()
        .join("\n")
}

/// An item of several files gets an entry per file, told apart after a `#`.
fn codex(transcript: &Transcript, id: &str) -> io::Result<Option<Vec<Part>>> {
    let (whole, nth) = match id.rsplit_once('#') {
        Some((whole, nth)) => (whole, nth.parse::<usize>().unwrap_or(0)),
        None => (id, 0),
    };
    Ok(codex_item(transcript, whole)?.map(|item| codex_parts(&item, nth)))
}

/// The item Codex completed that is entry `id`.
pub(crate) fn codex_item(transcript: &Transcript, id: &str) -> io::Result<Option<Value>> {
    let own = id.rsplit_once(':').map_or(id, |(_, own)| own);
    let mut found = None;
    each_line_with(transcript, own, |line| {
        if !line.contains("\"item_completed\"") {
            return true;
        }
        let Ok(mut record) = serde_json::from_str::<Value>(line) else {
            return true;
        };
        let Some(payload) = record.get_mut("payload") else {
            return true;
        };
        let ours = payload
            .get("item")
            .is_some_and(|item| item_id(payload, item) == id);
        if !ours {
            return true;
        }
        found = payload.get_mut("item").map(Value::take);
        false
    })?;
    Ok(found)
}

fn codex_parts(item: &Value, nth: usize) -> Vec<Part> {
    let mut parts = Vec::new();
    match str_of(item, "type") {
        "CommandExecution" => {
            parts.extend(part("Command", Style::Code, &script(item)));
            parts.extend(ending_part("Output", Style::Code, output(item)));
        }
        "FileChange" => {
            let change = item.get("changes").and_then(Value::as_object);
            if let Some((path, change)) = change.and_then(|changes| changes.iter().nth(nth)) {
                let path = renamed_to(change).unwrap_or(path);
                parts.extend(part("File", Style::Code, path));
                parts.extend(part("", Style::Diff, str_of(change, "unified_diff")));
                parts.extend(part("Contents", Style::Code, str_of(change, "content")));
            }
        }
        "McpToolCall" => {
            if let Some(arguments) = item.get("arguments").filter(|a| !a.is_null()) {
                parts.extend(part("Input", Style::Code, &pretty(arguments)));
            }
            let result = item.get("result").unwrap_or(&Value::Null);
            let text = match result_text(result) {
                text if !text.is_empty() => text,
                _ => error(item).to_string(),
            };
            parts.extend(ending_part("Output", Style::Code, &text));
        }
        "ImageView" => parts.extend(part("File", Style::Code, str_of(item, "path"))),
        "Extension" => parts.extend(part("Search", Style::Markdown, str_of(item, "query"))),
        _ => {}
    }
    parts
}

fn whole(label: &str, style: Style, text: String) -> Part {
    Part {
        label: label.to_string(),
        style,
        text,
        earlier: 0,
        later: 0,
        ending: false,
    }
}

pub(crate) fn part(label: &str, style: Style, text: &str) -> Option<Part> {
    let text = text.trim_end();
    (!text.trim().is_empty()).then(|| whole(label, style, text.to_string()))
}

/// A part that keeps its end when it's cut.
pub(crate) fn ending_part(label: &str, style: Style, text: &str) -> Option<Part> {
    let mut part = part(label, style, &printed(text))?;
    part.ending = true;
    Some(part)
}

/// What came back, as a terminal would show it.
fn printed(text: &str) -> Cow<'_, str> {
    if !text.contains(|c: char| c.is_control() && c != '\n' && c != '\t') {
        return Cow::Borrowed(text);
    }
    Cow::Owned(text.lines().map(as_shown).collect::<Vec<_>>().join("\n"))
}

pub(crate) fn pretty(value: &Value) -> String {
    serde_json::to_string_pretty(value).unwrap_or_default()
}

/// The transcript's lines that hold `needle`, until `visit` says to stop: its
/// own file's, then those of the conversation it was forked from. They run to
/// megabytes, so the rest are passed over unparsed.
pub(crate) fn each_line_with(
    transcript: &Transcript,
    needle: &str,
    mut visit: impl FnMut(&str) -> bool,
) -> io::Result<()> {
    if !lines_with(&transcript.path, u64::MAX, needle, &mut visit)? {
        return Ok(());
    }
    for stretch in transcript.earlier() {
        if !lines_with(&stretch.path, stretch.len, needle, &mut visit)? {
            return Ok(());
        }
    }
    Ok(())
}

/// Whether `visit` wants more than the first `len` bytes of `path` had.
fn lines_with(
    path: &Path,
    len: u64,
    needle: &str,
    visit: &mut impl FnMut(&str) -> bool,
) -> io::Result<bool> {
    let mut reader = BufReader::with_capacity(256 << 10, File::open(path)?.take(len));
    let mut line = Vec::new();
    loop {
        line.clear();
        if reader.read_until(b'\n', &mut line)? == 0 {
            return Ok(true);
        }
        let text = String::from_utf8_lossy(&line);
        if text.contains(needle) && !visit(&text) {
            return Ok(false);
        }
    }
}

#[cfg(test)]
#[path = "agent_conversation_detail_tests.rs"]
mod tests;
