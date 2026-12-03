//! The session-memory text a handover writes: what one agent's conversation
//! came to, in the lpm-memory skill's own layout (Goal, Current state, an
//! append-only Timeline), so the next agent reads it as any saved session.
//! Built from the transcript without asking a model, so it works when the
//! agent that ran out of usage can't write it.
use crate::agent_conversation::{capped, Body, Item, ToolState, What};

const PROMPTS: usize = 8;
const PROMPT_CHARS: usize = 400;
const ANSWER_CHARS: usize = 3_000;
const NOTICE_CHARS: usize = 200;
const FILES: usize = 30;
const COMMANDS: usize = 8;
const COMMAND_CHARS: usize = 120;
const TITLE_CHARS: usize = 60;
const SLUG_WORDS: usize = 5;
const SLUG_CHARS: usize = 40;
const FALLBACK_SLUG: &str = "handover";

#[derive(Debug, Clone, PartialEq)]
pub(crate) struct FileEdit {
    pub(crate) path: String,
    pub(crate) added: usize,
    pub(crate) removed: usize,
}

/// What the conversation came to, read from its entries oldest first.
#[derive(Debug, Default, PartialEq)]
pub(crate) struct Conversation {
    pub(crate) goal: Option<String>,
    pub(crate) prompts: Vec<String>,
    /// Requests older than `prompts`.
    pub(crate) earlier: usize,
    pub(crate) answer: Option<String>,
    pub(crate) edits: Vec<FileEdit>,
    pub(crate) more_edits: usize,
    /// What it ran, as the list shows each: a command in code, or the words a
    /// CLI described it with.
    pub(crate) commands: Vec<String>,
    /// What the CLI reported after the last request, such as an API error.
    pub(crate) notices: Vec<String>,
    /// The last request has no answer yet, or a tool of its was still running.
    pub(crate) unfinished: bool,
    /// The reader started past the beginning of the transcript.
    pub(crate) partial: bool,
}

impl Conversation {
    /// `root` turns paths inside the project into paths from its folder.
    pub(crate) fn read(items: &[Item], partial: bool, root: &str) -> Self {
        let mut prompts = Vec::new();
        let mut answer = None;
        let mut edits: Vec<FileEdit> = Vec::new();
        let mut commands: Vec<String> = Vec::new();
        let mut last_prompt = None;
        for (at, item) in items.iter().enumerate() {
            match &item.body {
                Body::Prompt { text, .. } => {
                    let text = one_line(text, PROMPT_CHARS);
                    if !text.is_empty() {
                        prompts.push(text);
                        last_prompt = Some(at);
                    }
                }
                Body::Text { text, .. } => answer = Some(text.trim()),
                Body::Tool(call) if call.what == What::Edit && !call.path.is_empty() => {
                    let path = relative_to(root, &call.path);
                    let (added, removed) = (call.added.unwrap_or(0), call.removed.unwrap_or(0));
                    match edits.iter_mut().find(|e| e.path == path) {
                        Some(edit) => {
                            edit.added += added;
                            edit.removed += removed;
                        }
                        None => edits.push(FileEdit {
                            path,
                            added,
                            removed,
                        }),
                    }
                }
                Body::Tool(call) if call.what == What::Run && !call.subject.trim().is_empty() => {
                    let command = if call.code {
                        format!("`{}`", command_line(&call.subject))
                    } else {
                        one_line(&call.subject, COMMAND_CHARS)
                    };
                    commands.retain(|c| c != &command);
                    commands.push(command);
                }
                _ => {}
            }
        }
        let after = last_prompt.map_or(&items[..0], |at| &items[at + 1..]);
        let unfinished = last_prompt.is_some()
            && (!after.iter().any(|i| matches!(i.body, Body::Text { .. }))
                || after
                    .iter()
                    .any(|i| matches!(&i.body, Body::Tool(c) if c.state == ToolState::Running)));
        let notices = after
            .iter()
            .filter_map(|i| match &i.body {
                Body::Notice { text, .. } => Some(one_line(text, NOTICE_CHARS)),
                _ => None,
            })
            .filter(|t| !t.is_empty())
            .collect();
        let goal = prompts.first().cloned();
        let earlier = prompts.len().saturating_sub(PROMPTS);
        let more_edits = edits.len().saturating_sub(FILES);
        edits.truncate(FILES);
        let skip = commands.len().saturating_sub(COMMANDS);
        Self {
            goal,
            prompts: prompts.split_off(earlier),
            earlier,
            answer: answer
                .filter(|a| !a.is_empty())
                .map(|a| capped(a, ANSWER_CHARS)),
            edits,
            more_edits,
            commands: commands.split_off(skip),
            notices,
            unfinished,
            partial,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub(crate) struct GitFacts {
    pub(crate) branch: String,
    pub(crate) changed: usize,
    pub(crate) insertions: usize,
    pub(crate) deletions: usize,
}

/// One handover, as the memory text needs it.
pub(crate) struct Handoff<'a> {
    /// The CLI the conversation ran in ("claude") and its name ("Claude").
    pub(crate) from_cli: &'a str,
    pub(crate) from: &'a str,
    pub(crate) to: &'a str,
    pub(crate) date: &'a str,
    pub(crate) time: &'a str,
    pub(crate) reason: Option<&'a str>,
    pub(crate) git: Option<&'a GitFacts>,
    pub(crate) transcript: &'a str,
    pub(crate) conversation: &'a Conversation,
}

/// A new session file for the handover.
pub(crate) fn new_session(title: &str, h: &Handoff) -> String {
    let c = h.conversation;
    let goal = match (&c.goal, c.partial) {
        (Some(goal), false) => goal.clone(),
        (Some(goal), true) => format!(
            "{goal} (the earliest request lpm could read; the conversation started before it)"
        ),
        (None, _) => format!("Carry on the work handed over from {}.", h.from),
    };
    let reason = h
        .reason
        .map(|r| format!(" ({})", one_line(r, NOTICE_CHARS)))
        .unwrap_or_default();
    let mut state = format!(
        "Handed over from {} to {} on {} at {}{reason}.",
        h.from, h.to, h.date, h.time
    );
    if let Some(git) = h.git {
        state.push(' ');
        state.push_str(&git_sentence(git));
    }
    state.push_str(&format!(
        " The newest timeline entry sums up the conversation so far, and {}'s full transcript is at `{}`.",
        h.from, h.transcript
    ));
    format!(
        "# {title}\n\n## Goal\n{goal}\n\n## Current state\n{state}\n\n## Timeline\n\n{}",
        timeline_entry(h)
    )
}

/// The Timeline entry a handover appends, in the skill's entry layout.
pub(crate) fn timeline_entry(h: &Handoff) -> String {
    let c = h.conversation;
    let mut out = format!(
        "### {} {} — {}, saved by lpm for {}\n",
        h.date, h.time, h.from_cli, h.to
    );
    if !c.prompts.is_empty() {
        out.push_str("- Asked:\n");
        if c.earlier > 0 {
            out.push_str(&format!(
                "  - …and {} earlier request{} before these\n",
                c.earlier,
                plural(c.earlier)
            ));
        }
        for prompt in &c.prompts {
            out.push_str(&format!("  - {prompt}\n"));
        }
    }
    if let Some(answer) = &c.answer {
        out.push_str(&format!("- Last answer from {}:\n\n", h.from));
        for line in answer.lines() {
            if line.trim().is_empty() {
                out.push('\n');
            } else {
                out.push_str(&format!("  {line}\n"));
            }
        }
        out.push('\n');
    }
    if !c.edits.is_empty() {
        let mut files: Vec<String> = c.edits.iter().map(edit_label).collect();
        if c.more_edits > 0 {
            files.push(format!("and {} more", c.more_edits));
        }
        out.push_str(&format!("- Changed: {}\n", files.join(", ")));
    }
    if !c.commands.is_empty() {
        out.push_str(&format!("- Ran: {}\n", c.commands.join("; ")));
    }
    let mut open: Vec<String> = Vec::new();
    if let Some(reason) = h.reason {
        open.push(format!(
            "{}.",
            one_line(reason, NOTICE_CHARS).trim_end_matches('.')
        ));
    }
    if c.unfinished {
        open.push("The last request was still in progress when the conversation stopped.".into());
    }
    for notice in &c.notices {
        open.push(format!("{} said: {notice}", h.from));
    }
    if !open.is_empty() {
        out.push_str(&format!("- Open: {}\n", open.join(" ")));
    }
    let mut next = if c.unfinished {
        "Finish the last request.".to_string()
    } else {
        "Continue from the last answer.".to_string()
    };
    if let Some(git) = h.git.filter(|g| g.changed > 0) {
        next.push_str(&format!(
            " Check `git status` and `git diff` first: {} file{} {} uncommitted changes.",
            git.changed,
            plural(git.changed),
            if git.changed == 1 { "has" } else { "have" }
        ));
    }
    out.push_str(&format!("- Next: {next}\n"));
    out
}

/// `doc` with `entry` added at the end of its Timeline, which is the end of a
/// session file; a file without one gets the heading first.
pub(crate) fn append_entry(doc: &str, entry: &str) -> String {
    let mut out = doc.trim_end().to_string();
    if !doc.lines().any(|l| l.trim() == "## Timeline") {
        out.push_str("\n\n## Timeline");
    }
    out.push_str("\n\n");
    out.push_str(entry);
    out
}

/// The session's title: the conversation's own when it has one, else its goal.
pub(crate) fn session_title(title: Option<&str>, c: &Conversation) -> String {
    title
        .map(|t| one_line(t, TITLE_CHARS))
        .filter(|t| !t.is_empty())
        .or_else(|| c.goal.as_deref().map(|g| one_line(g, TITLE_CHARS)))
        .unwrap_or_else(|| "Handed-over work".into())
}

/// A session name from a title: its first ASCII words, kebab-case.
pub(crate) fn slug_of(text: &str) -> String {
    let words: Vec<String> = text
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty() && w.chars().all(|c| c.is_ascii_alphanumeric()))
        .take(SLUG_WORDS)
        .map(str::to_ascii_lowercase)
        .collect();
    let mut slug = String::new();
    for word in words {
        let next = if slug.is_empty() {
            word
        } else {
            format!("{slug}-{word}")
        };
        if next.len() > SLUG_CHARS {
            break;
        }
        slug = next;
    }
    if slug.is_empty() {
        FALLBACK_SLUG.to_string()
    } else {
        slug
    }
}

fn git_sentence(git: &GitFacts) -> String {
    let branch = if git.branch == "HEAD" {
        "a detached HEAD".to_string()
    } else {
        format!("branch `{}`", git.branch)
    };
    if git.changed == 0 {
        return format!("On {branch}, with nothing uncommitted.");
    }
    format!(
        "On {branch}, with {} uncommitted file{} (+{} −{}).",
        git.changed,
        plural(git.changed),
        git.insertions,
        git.deletions
    )
}

fn edit_label(edit: &FileEdit) -> String {
    match (edit.added, edit.removed) {
        (0, 0) => format!("`{}`", edit.path),
        (a, 0) => format!("`{}` (+{a})", edit.path),
        (0, r) => format!("`{}` (−{r})", edit.path),
        (a, r) => format!("`{}` (+{a} −{r})", edit.path),
    }
}

fn plural(n: usize) -> &'static str {
    if n == 1 {
        ""
    } else {
        "s"
    }
}

/// `text` on one line, its runs of whitespace one space, cut to `max` characters.
fn one_line(text: &str, max: usize) -> String {
    capped(&text.split_whitespace().collect::<Vec<_>>().join(" "), max)
}

/// A command's first line, cut to fit a list.
fn command_line(command: &str) -> String {
    let first = command.trim().lines().next().unwrap_or_default().trim();
    let more = command.trim().lines().nth(1).is_some();
    let line = capped(first, COMMAND_CHARS).replace('`', "'");
    if more && !line.ends_with('…') {
        format!("{line} …")
    } else {
        line
    }
}

fn relative_to(root: &str, path: &str) -> String {
    let root = root.trim_end_matches(['/', '\\']);
    if root.is_empty() {
        return path.to_string();
    }
    path.strip_prefix(root)
        .filter(|rest| rest.starts_with('/') || rest.starts_with('\\'))
        .map(|rest| rest[1..].to_string())
        .unwrap_or_else(|| path.to_string())
}

#[cfg(test)]
#[path = "agent_handoff_tests.rs"]
mod tests;
