//! What a banner about a waiting agent says it waits for, read off its screen: the
//! command it wants to run, the file it wants to edit, or its question and choices.
//! The words are those of the in-app alert (src/askSummary.ts).
use super::dialog;
use crate::action_exec::clip;
use crate::agent_dialog::{self, AgentDialogOption};
use crate::rt::AppHandle;
use regex::Regex;
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::LazyLock;
use std::time::{Duration, Instant};

/// A wait can be reported before the agent has drawn its question, and the banner
/// is held no longer than this for it.
const READ: Duration = Duration::from_millis(900);
const LOOK_AGAIN: Duration = Duration::from_millis(150);
const MAX_CHARS: usize = 140;

static SHELL: LazyLock<Regex> = LazyLock::new(|| re(r"^(?:Bash|PowerShell) command$"));
static FILE: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)^(?:Edit|Create|Overwrite) file$"));
static ASKS_FILE: LazyLock<Regex> =
    LazyLock::new(|| re(r"(?i)^Do you want to (make this edit to|create|overwrite) (.+)\?$"));
static WANTS: LazyLock<Regex> = LazyLock::new(|| re(r"^\S+ wants to (.+)$"));
// Only asks for a yes, so it says nothing of what for.
static GENERIC: LazyLock<Regex> = LazyLock::new(|| {
    re(r"^(?:Do you want to proceed|Would you like to run the following command)\?$")
});

fn re(pattern: &str) -> Regex {
    Regex::new(pattern).expect("ask banner pattern")
}

/// What either reader of a screen says it asks: this side's (agent_dialog.rs) or
/// the window's (src/agentDialog.ts).
#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct Asks {
    question: String,
    details: Vec<String>,
    more: Vec<String>,
    options: Vec<Choice>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct Choice {
    label: String,
    typed: bool,
}

/// What the agent on `terminal` waits for. Blocks for up to a second; None when its
/// screen shows nothing by then, or no one here keeps it.
pub(crate) fn read(app: &AppHandle, terminal: &str) -> Option<String> {
    let until = Instant::now() + READ;
    loop {
        let left = until.saturating_duration_since(Instant::now());
        if let Some(asks) = on_screen(app, terminal, left) {
            return words(&serde_json::from_value(asks).ok()?);
        }
        if left <= LOOK_AGAIN || !dialog::sees_screens(app) {
            return None;
        }
        std::thread::sleep(LOOK_AGAIN);
    }
}

fn on_screen(app: &AppHandle, terminal: &str, within: Duration) -> Option<Value> {
    if let Some(hub) = dialog::kept(app) {
        return serde_json::to_value(dialog::on_screen(&hub, terminal)?).ok();
    }
    if !crate::tab_requests::window_open(app) {
        return None;
    }
    let asked = json!({ "terminalId": terminal });
    crate::tab_requests::ask_within(app, "screen-question-request", asked, within)
        .filter(|asks| !asks.is_null())
}

fn words(asks: &Asks) -> Option<String> {
    let lines: Vec<&str> = asks
        .details
        .iter()
        .chain(&asks.more)
        .map(|l| l.trim())
        .collect();
    let generic = GENERIC.is_match(asks.question.trim());
    if let Some(command) = command(&lines) {
        return Some(if generic {
            one_line(&format!("Wants to run {command}"))
        } else {
            two_lines(&asks.question, &command)
        });
    }
    if let Some(file) = file(&asks.question, &lines) {
        return Some(one_line(&file));
    }
    if generic {
        return lines
            .iter()
            .find_map(|line| wants(line))
            .or_else(|| tool(&lines));
    }
    let question = one_line(&asks.question);
    if question.is_empty() {
        return None;
    }
    let choices = choices(&asks.options);
    Some(match WANTS.captures(&question) {
        Some(wants) => one_line(&format!("Wants to {}", &wants[1])),
        None if choices.is_empty() => question,
        None => two_lines(&question, &choices),
    })
}

/// Claude titles a command and describes it on the next line; Codex marks it with "$".
fn command(lines: &[&str]) -> Option<String> {
    if let Some(at) = lines.iter().position(|line| line.starts_with("$ ")) {
        return Some(lines[at..].join(" ")[2..].to_string());
    }
    SHELL.is_match(lines.first()?).then_some(())?;
    let at = 2.min(lines.len() - 1);
    (at > 0).then(|| lines[at..].join(" "))
}

fn file(question: &str, lines: &[&str]) -> Option<String> {
    let asked = ASKS_FILE.captures(question.trim())?;
    let does = if asked[1].eq_ignore_ascii_case("make this edit to") {
        "edit"
    } else {
        "write"
    };
    let titled = lines.first().is_some_and(|title| FILE.is_match(title));
    let path = lines
        .get(1)
        .filter(|path| titled && path.ends_with(&asked[2]));
    Some(format!(
        "Wants to {does} {}",
        path.copied().unwrap_or(&asked[2])
    ))
}

fn wants(line: &str) -> Option<String> {
    Some(one_line(&format!("Wants to {}", &WANTS.captures(line)?[1])))
}

/// Claude's prompt for an MCP tool: "Tool use", then the tool.
fn tool(lines: &[&str]) -> Option<String> {
    let [title, tool, ..] = lines else {
        return None;
    };
    let tool = tool.trim_end_matches("(MCP)").trim().trim_end_matches(':');
    (*title == "Tool use" && !tool.is_empty()).then(|| one_line(&format!("Wants to use {tool}")))
}

/// A yes or no needs no list: the question says it.
fn choices(options: &[Choice]) -> String {
    let refuses = |o: &Choice| {
        agent_dialog::refuses(&AgentDialogOption {
            label: o.label.clone(),
            ..Default::default()
        })
    };
    if options.iter().any(|o| o.label.starts_with("Yes")) && options.iter().any(refuses) {
        return String::new();
    }
    let labels: Vec<&str> = options
        .iter()
        .filter(|o| !o.typed)
        .map(|o| o.label.trim())
        .collect();
    labels.join(" · ")
}

fn one_line(text: &str) -> String {
    clip(
        &text.split_whitespace().collect::<Vec<_>>().join(" "),
        MAX_CHARS,
    )
}

fn two_lines(first: &str, second: &str) -> String {
    format!("{}\n{}", one_line(first), one_line(second))
}

#[cfg(test)]
#[path = "ask_banner_tests.rs"]
mod tests;
