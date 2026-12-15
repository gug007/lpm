//! How Claude Code's tool calls read as lines: "Reading page.tsx" while one runs,
//! "Read page.tsx" once it's done, with what it changed.
use crate::agent_conversation::{
    base_name, capped, flag, list, str_of, AgentRun, ToolCall, ToolState, What,
};
use crate::agent_conversation_answers::{answered, answers_line};
use crate::agent_conversation_background as background;
use crate::agent_conversation_outcome::{plain, test_summary};
use crate::agent_conversation_thought::secs;
use crate::agent_conversation_workflow as workflow;
use crate::agent_sessions::content_text;
use serde_json::Value;

/// The longest command a line shows in place of what the agent said it's for.
const SHORT_COMMAND: usize = 48;
const SUBJECT_CHARS: usize = 120;
const DENIED: &str = "The user doesn't want to proceed";
/// What comes before the words a call was refused with.
const REFUSED_WITH: &str = "the user said:\n";
/// What a question answered with "Chat about this" comes back saying.
const CLARIFY: &str = "The user wants to clarify these questions";
const CHATTED: &str = "chose to chat";
pub(crate) const PLAN_CHARS: usize = 20_000;
pub(crate) const REPORT_CHARS: usize = 600;
/// What a subagent hands its report back with.
pub(crate) const HANDBACK: &str = "SubagentHandback";

/// The call as it starts. `None` for plumbing nobody reads a conversation for.
pub(crate) fn started(name: &str, input: &Value) -> Option<ToolCall> {
    let field = |key: &str| str_of(input, key);
    Some(match name {
        "ToolSearch" | "ListMcpResourcesTool" | HANDBACK => return None,
        "Bash" | "PowerShell" => command(field("command"), field("description")),
        "Read" => ToolCall::file(What::Read, "Reading", field("file_path")).then("Read"),
        "Edit" | "MultiEdit" => {
            ToolCall::file(What::Edit, "Editing", field("file_path")).then("Edited")
        }
        "NotebookEdit" => {
            ToolCall::file(What::Edit, "Editing", field("notebook_path")).then("Edited")
        }
        "Write" => ToolCall::file(What::Edit, "Writing", field("file_path")).then("Wrote"),
        "Grep" | "Glob" => {
            let pattern = one_line(field("pattern"));
            ToolCall::new(What::Search, "Searching", pattern)
                .code()
                .then("Searched")
        }
        "WebSearch" => ToolCall::new(What::Search, "Searching the web", one_line(field("query")))
            .then("Searched the web"),
        "WebFetch" => {
            let url = one_line(field("url"));
            ToolCall::new(What::Other, "Fetching", url)
                .code()
                .then("Fetched")
        }
        "Agent" | "Task" => {
            let task = one_line(field("description"));
            let mut call = ToolCall::new(What::Other, "Running agent", task).then("Ran agent");
            let kind = field("subagent_type").to_string();
            call.agent = Some(AgentRun {
                kind,
                ..AgentRun::default()
            });
            call
        }
        "Workflow" => workflow::started(input),
        "Skill" => {
            let skill = field("skill").trim_start_matches('/');
            let call = ToolCall::new(What::Other, "Using skill", format!("/{skill}"));
            call.code().then("Used skill")
        }
        "AskUserQuestion" => {
            ToolCall::new(What::Other, "Asking", first_question(input)).then("Asked")
        }
        "EnterPlanMode" => ToolCall::new(What::Other, "Planning", "").then("Started planning"),
        "ExitPlanMode" => {
            let mut call =
                ToolCall::new(What::Other, "Proposing a plan", "").then("Proposed a plan");
            call.plan = capped(field("plan").trim(), PLAN_CHARS);
            call
        }
        "TodoWrite" | "TaskCreate" | "TaskUpdate" => {
            let call = ToolCall::new(What::Other, "Updating the to-do list", "");
            call.then("Updated the to-do list")
        }
        "SendMessage" => {
            ToolCall::new(What::Other, "Messaging", one_line(field("to"))).then("Messaged")
        }
        "ListAgents" => {
            ToolCall::new(What::Other, "Checking on agents", "").then("Checked on agents")
        }
        "TaskStop" | "KillShell" | "KillBash" => {
            let call = ToolCall::new(What::Other, "Stopping a background task", "");
            call.then("Stopped a background task")
        }
        "TaskOutput" | "BashOutput" | "Monitor" => {
            let call = ToolCall::new(What::Other, "Checking a background task", "");
            call.then("Checked a background task")
        }
        _ => other(name),
    })
}

/// The call once its result is in. A command says how it ended: how its tests
/// went when it ran some.
pub(crate) fn finished(call: &mut ToolCall, result: &Value, detail: Option<&Value>) {
    let ran = call.what == What::Run;
    let failed = flag(result, "is_error");
    let text = if ran || failed {
        result_text(result)
    } else {
        String::new()
    };
    let tests = ran.then(|| test_summary(&text)).flatten();
    if failed && text.starts_with(DENIED) && text.contains(CLARIFY) {
        call.over(ToolState::Done);
        call.note = CHATTED.into();
        return;
    }
    if failed {
        call.over(ToolState::Failed);
        tried(call);
        call.note = tests.unwrap_or_else(|| failure(&text));
        return;
    }
    call.over(ToolState::Done);
    if let Some(detail) = detail {
        described(call, detail);
    }
    if let Some(run) = call.agent.as_mut() {
        back(run, result, detail);
    }
    if call.note.is_empty() {
        call.note = tests.unwrap_or_default();
    }
}

/// A file call that failed left the file as it was: "Tried to write", not "Wrote".
pub(crate) fn tried(call: &mut ToolCall) {
    if !matches!(call.what, What::Edit | What::Read) {
        return;
    }
    let verb = match call.verb.as_str() {
        "Wrote" => "Tried to write",
        "Edited" => "Tried to edit",
        "Read" => "Tried to read",
        _ => return,
    };
    call.verb = verb.into();
}

/// A teammate (Claude Code's agent teams) is started, not run: its call is back
/// at once, and it works on until it tells the session how it went.
pub(crate) fn teammate_started(detail: &Value) -> bool {
    str_of(detail, "status") == "teammate_spawned"
}

/// What a call's result says it did.
fn described(call: &mut ToolCall, detail: &Value) {
    if let Some(patch) = detail.get("structuredPatch").and_then(Value::as_array) {
        if patch.is_empty() && str_of(detail, "type") == "create" {
            call.verb = "Created".into();
            call.added = Some(str_of(detail, "content").lines().count());
        } else {
            let (added, removed) = counts(patch);
            call.verb = "Edited".into();
            (call.added, call.removed) = (Some(added), Some(removed));
        }
    } else if workflow::launched(detail) {
        workflow::went_away(call, detail);
    } else if flag(detail, "isAsync") || teammate_started(detail) {
        call.verb = "Started agent".into();
        call.note = background::AWAY.into();
    } else if detail.get("backgroundTaskId").is_some() {
        call.note = background::AWAY.into();
    } else if let Some(answers) = answered(detail) {
        call.note = answers_line(&answers);
    }
}

/// What a subagent came back with. One started in the background isn't back yet.
fn back(run: &mut AgentRun, result: &Value, detail: Option<&Value>) {
    let detail = detail.unwrap_or(&Value::Null);
    if flag(detail, "isAsync") || teammate_started(detail) || workflow::launched(detail) {
        return;
    }
    if run.kind.is_empty() {
        run.kind = str_of(detail, "agentType").to_string();
    }
    run.took = detail
        .get("totalDurationMs")
        .and_then(Value::as_u64)
        .map(secs);
    run.steps = detail.get("totalToolUseCount").and_then(Value::as_u64);
    run.tokens = detail.get("totalTokens").and_then(Value::as_u64);
    run.report = capped(&subagent_report(result, Some(detail)), REPORT_CHARS);
}

/// What a subagent reported: the report it handed back, else what it returned.
/// The text the model was sent ends with lines Claude Code adds for the agent's
/// own use, which go.
pub(crate) fn subagent_report(result: &Value, detail: Option<&Value>) -> String {
    let detail = detail.unwrap_or(&Value::Null);
    let handed = detail
        .get("handbackReport")
        .map(|report| str_of(report, "text"));
    if let Some(text) = handed.filter(|text| !text.trim().is_empty()) {
        return text.trim().to_string();
    }
    if let Some(text) = detail
        .get("content")
        .and_then(|content| content_text(content, "\n\n"))
    {
        return text.trim().to_string();
    }
    let text = result_text(result);
    let end = ["\nagentId:", "<usage>"]
        .iter()
        .filter_map(|mark| text.rfind(mark))
        .min()
        .unwrap_or(text.len());
    text[..end].trim().to_string()
}

/// Whether a call's result is the person stopping it as it ran. Claude writes
/// that as it writes a refusal, telling them apart only by a refusal coming
/// before the call ran.
pub(crate) fn cut_short(record: &Value) -> bool {
    str_of(record, "toolDenialKind") == "user-rejected"
        && !flag(record, "toolDenialBeforeRun")
        && record
            .pointer("/permissionDecision/source")
            .and_then(Value::as_str)
            != Some("user_reject")
}

/// The call of a turn that ended without its result.
pub(crate) fn stopped(call: &mut ToolCall) {
    call.over(ToolState::Failed);
    call.note = "stopped".into();
}

/// A command as a line. Agents run long ones, and say in a few words what each
/// is for, which is what reads on a phone; a short command speaks for itself.
pub(crate) fn command(command: &str, description: &str) -> ToolCall {
    let short = short_command(command);
    let fits = short.chars().count() <= SHORT_COMMAND && !command.trim().contains('\n');
    if fits || description.trim().is_empty() {
        return ToolCall::new(What::Run, "Running", short)
            .code()
            .then("Ran");
    }
    let mut call = ToolCall::new(What::Run, "Running", one_line(description)).then("Ran");
    call.command = short;
    call
}

/// Without the `cd` agents open their commands with, and on one line.
pub(crate) fn short_command(command: &str) -> String {
    let mut rest = command.trim();
    while let Some(after) = rest.strip_prefix("cd ") {
        let Some(at) = after.find("&&").or_else(|| after.find([';', '\n'])) else {
            break;
        };
        if after[..at].contains('\n') {
            break;
        }
        rest = after[at..].trim_start_matches(['&', ';', '\n', ' ']);
    }
    one_line(rest)
}

/// The server and tool an MCP call names: `mcp__<server>__<tool>`.
pub(crate) fn mcp(name: &str) -> Option<(&str, &str)> {
    name.strip_prefix("mcp__")
        .and_then(|rest| rest.split_once("__"))
}

fn other(name: &str) -> ToolCall {
    let Some((server, tool)) = mcp(name) else {
        return ToolCall::new(What::Other, "Using", name)
            .code()
            .then("Used");
    };
    let mut call = ToolCall::new(What::Other, "Using", tool)
        .code()
        .then("Used");
    call.note = server.replace('_', " ");
    call
}

fn first_question(input: &Value) -> String {
    let question = list(input, "questions").next();
    one_line(question.map_or("", |question| str_of(question, "question")))
}

fn counts(patch: &[Value]) -> (usize, usize) {
    let lines = patch
        .iter()
        .flat_map(|hunk| list(hunk, "lines"))
        .filter_map(Value::as_str);
    let (mut added, mut removed) = (0, 0);
    for line in lines {
        match line.as_bytes().first() {
            Some(b'+') => added += 1,
            Some(b'-') => removed += 1,
            _ => {}
        }
    }
    (added, removed)
}

/// What the person said as they refused a call, when it's one they did.
pub(crate) fn refused_with(text: &str) -> Option<&str> {
    let refusal = text.strip_prefix(DENIED)?;
    Some(
        refusal
            .split_once(REFUSED_WITH)
            .map_or("", |(_, said)| said.trim()),
    )
}

fn failure(text: &str) -> String {
    match refused_with(text) {
        Some("") => return "denied".into(),
        Some(said) => return format!("denied · {}", one_line(said)),
        None => {}
    }
    match text.strip_prefix("Exit code ") {
        Some(rest) => {
            let (code, printed) = rest.split_once('\n').unwrap_or((rest, ""));
            exited(code.trim(), printed)
        }
        None => last_line(text).unwrap_or_else(|| "failed".into()),
    }
}

/// A command's exit code, then why it stopped: "exit 1 · ls: docs: No such
/// file or directory", so a failed step says why without being opened. The
/// line is the last one shaped like an error, else the last it printed: an
/// error printed first is followed by whatever else the command listed.
pub(crate) fn exited(code: impl std::fmt::Display, printed: &str) -> String {
    match error_line(printed).or_else(|| last_line(printed)) {
        Some(line) => format!("exit {code} · {line}"),
        None => format!("exit {code}"),
    }
}

/// Words a line saying why a command failed carries after a "name: ".
const ERROR_WORDS: &[&str] = &[
    "error",
    "fatal",
    "no such file",
    "not found",
    "no matches found",
    "denied",
    "failed",
    "cannot",
    "can't",
    "unable to",
    "panicked",
    "exception",
];

/// The last line shaped like an error ("ls: docs: No such file or directory",
/// "fatal: not a git repository"): a name, a colon, then what went wrong. A
/// file that merely has "error" in its name doesn't read as one.
fn error_line(text: &str) -> Option<String> {
    last_line_where(text, |line| {
        line.split_once(": ")
            .is_some_and(|(name, _)| !name.is_empty())
            && ERROR_WORDS.iter().any(|word| says(line, word))
    })
}

fn says(line: &str, word: &str) -> bool {
    line.as_bytes()
        .windows(word.len())
        .any(|bytes| bytes.eq_ignore_ascii_case(word.as_bytes()))
}

/// The last line that says something, without the escapes that color it or the
/// tags Claude wraps an error in, cut to what a line can hold.
pub(crate) fn last_line(text: &str) -> Option<String> {
    last_line_where(text, |_| true)
}

fn last_line_where(text: &str, wanted: impl Fn(&str) -> bool) -> Option<String> {
    text.lines().rev().find_map(|line| {
        let line = plain(line);
        let line = line
            .trim()
            .trim_start_matches("<tool_use_error>")
            .trim_end_matches("</tool_use_error>")
            .trim();
        (!line.is_empty() && wanted(line)).then(|| capped(line, SUBJECT_CHARS))
    })
}

pub(crate) fn result_text(result: &Value) -> String {
    let content = result.get("content");
    content
        .and_then(|content| content_text(content, "\n"))
        .unwrap_or_default()
}

/// The first line that says something, cut to what a line can hold.
pub(crate) fn one_line(text: &str) -> String {
    let line = text.lines().map(str::trim).find(|line| !line.is_empty());
    capped(line.unwrap_or_default(), SUBJECT_CHARS)
}

/// The file a path names, or how many there are.
pub(crate) fn files(paths: &[&str]) -> String {
    match paths {
        [one] => base_name(one).to_string(),
        many => format!("{} files", many.len()),
    }
}

#[cfg(test)]
#[path = "agent_conversation_tools_tests.rs"]
mod tests;
