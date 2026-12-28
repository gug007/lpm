// What a dialog read off an agent's screen asks, from the rows above its
// options: the question, and the lines about it. The twin of
// src/agentDialogBody.ts.
use super::{
    form, is_blank, re,
    wrap::{join_wrapped, row_width, starts_line, wrapped, WRAP_MARGIN},
    ANY_RULE, GUTTER, MAX_DETAILS, SOLID_RULE, TIP, TRANSCRIPT_LINE,
};
use regex::Regex;
use std::sync::LazyLock;

// The hint Claude right-aligns on a sub-agent's dialog's top row.
static REPORT_HINT: LazyLock<Regex> =
    LazyLock::new(|| re(r"(?i)\s{2,}ctrl\+\S+(?: \S)? to report\b.*$"));

// Where a prompt is among the several waiting, at the end of its top row: "2 of 3".
static COUNT_HINT: LazyLock<Regex> = LazyLock::new(|| re(r"\s{3,}(\d+ of \d+)\s*$"));
/// Claude Code's title over a command it wants to run.
static SHELL_TITLE: LazyLock<Regex> = LazyLock::new(|| re(r"^(?:Bash|PowerShell) command$"));
// How far up a dialog goes that has nothing drawn over it.
const MAX_BODY_LINES: usize = 24;
static LISTED: LazyLock<Regex> = LazyLock::new(|| re(r"^(?:[-*•]|\d{1,2}[.)])\s"));

/// The row over the dialog whose options start at `first`: the full-width rule or
/// the "Ask" tabs Claude draws over one, over which it only says where its plan
/// goes, however long the dialog is. Without either, the transcript's last entry,
/// or as far up as such a dialog reaches. None when the dialog goes to the top, as
/// it does when `folded`: with its top folded away it takes the whole screen.
fn row_over<S: AsRef<str>>(lines: &[S], first: usize, folded: bool) -> Option<usize> {
    let mut filled = 0;
    let mut reach = None;
    for (i, line) in lines[..first].iter().enumerate().rev() {
        let line = line.as_ref();
        if SOLID_RULE.is_match(line) || form::is_ask(line) {
            return Some(i);
        }
        if TRANSCRIPT_LINE.is_match(line) {
            return Some(reach.map_or(i, |at: usize| at.max(i)));
        }
        if !is_blank(line)
            && !ANY_RULE.is_match(line)
            && !TIP.is_match(line)
            && !form::FORM_TABS.is_match(line)
        {
            filled += 1;
            if filled == MAX_BODY_LINES {
                reach = i.checked_sub(1);
            }
        }
    }
    reach.filter(|_| !folded)
}

/// The rows above the options that say what is being asked, top first, up to
/// where the dialog starts. Blank rows and rules come back as "", so paragraphs
/// stay apart.
pub(super) fn read_body<S: AsRef<str>>(lines: &[S], first: usize, folded: bool) -> Vec<String> {
    let over = row_over(lines, first, folded);
    let mut body = Vec::new();
    for (i, line) in lines[..first].iter().enumerate().rev() {
        let line = line.as_ref();
        if form::FORM_TABS.is_match(line) {
            body.truncate(body.len().saturating_sub(form::wrapped_tabs(lines, i)));
        }
        if Some(i) == over {
            break;
        }
        if is_blank(line) || ANY_RULE.is_match(line) {
            body.push(String::new());
        } else if !TIP.is_match(line) && !form::FORM_TABS.is_match(line) {
            body.push(line.trim_end().to_string());
        }
    }
    body.reverse();
    body
}

/// What Claude says about the call under its last dashed rule, above the
/// question: why a command needs approval, what an MCP tool does, with the rows
/// it wrapped joined back. A card that shows the call itself in place of the
/// details shows these with it. None without such a rule.
pub(super) fn read_remarks<S: AsRef<str>>(lines: &[S], first: usize, cols: usize) -> Vec<String> {
    if let Some((_, about)) = split_asked_in_title(&read_body(lines, first, false), cols) {
        return about;
    }
    let mut rows = Vec::new();
    let mut ruled = false;
    let start = row_over(lines, first, false).map_or(0, |over| over + 1);
    for line in lines[start..first].iter().rev() {
        let line = line.as_ref();
        if ANY_RULE.is_match(line) {
            ruled = true;
            break;
        }
        if is_blank(line) {
            rows.push(String::new());
        } else if !TIP.is_match(line) {
            rows.push(line.trim_end().to_string());
        }
    }
    rows.reverse();
    let Some((start, _)) = ruled.then(|| question_rows(&rows, cols)).flatten() else {
        return Vec::new();
    };
    let mut remarks: Vec<String> = Vec::new();
    let mut above: Option<&str> = None;
    for row in &rows[..start] {
        if row.is_empty() {
            above = None;
            continue;
        }
        match (above, remarks.last_mut()) {
            (Some(above), Some(last)) if wrapped(above, row, cols) => {
                join_wrapped(last, above, row, cols);
            }
            _ => remarks.push(GUTTER.replace(row, "").trim().to_string()),
        }
        above = Some(row);
    }
    remarks
}

/// Whether `row` holds no words: a blank one, or a lone gutter.
pub(super) fn says_nothing(row: &str) -> bool {
    is_blank(&GUTTER.replace(row, ""))
}

/// Rows back into the paragraphs the CLI wrapped them from.
pub(super) fn join_rows(rows: &[String], cols: usize) -> Vec<String> {
    let mut paragraphs: Vec<String> = Vec::new();
    let mut above: Option<&str> = None;
    for row in rows {
        if says_nothing(row) {
            above = None;
            continue;
        }
        match (above, paragraphs.last_mut()) {
            (Some(above), Some(last)) => join_wrapped(last, above, row, cols),
            _ => paragraphs.push(GUTTER.replace(row, "").trim().to_string()),
        }
        above = Some(row);
    }
    paragraphs
}

/// Rows of what the agent wrote back into its lines: only a row the CLI wrapped
/// carries on the one above, so a list or code keeps its own.
fn join_lines(rows: &[String], cols: usize) -> String {
    let mut lines: Vec<String> = Vec::new();
    let mut above: Option<&str> = None;
    let mut listed = false;
    for row in rows {
        let text = GUTTER.replace(row, "");
        let said = text.trim();
        let starts = starts_line(above.unwrap_or_default(), row, cols, listed);
        if said.is_empty() {
            above = None;
            listed = false;
            continue;
        }
        let carries_on = |above| !starts && !LISTED.is_match(said) && wrapped(above, row, cols);
        match (above, lines.last_mut()) {
            (Some(above), Some(last)) if carries_on(above) => {
                join_wrapped(last, above, row, cols);
            }
            _ => {
                let line = if GUTTER.is_match(row) {
                    text.trim_end()
                } else {
                    said
                };
                lines.push(line.to_string());
                listed = starts;
            }
        }
        above = Some(row);
    }
    lines.join("\n").trim().to_string()
}

fn without_hints(row: &str) -> String {
    let row = REPORT_HINT.replace(row, "");
    COUNT_HINT.replace(&row, "").into_owned()
}

/// The question, and what it is about, of a dialog that asks in its title over what it
/// asks about, beside a gutter: someone else's artifact, a worktree to remove.
fn split_asked_in_title(body: &[String], cols: usize) -> Option<(String, Vec<String>)> {
    let last = body.iter().rfind(|row| !row.is_empty())?;
    let first = body.iter().position(|row| !row.is_empty())?;
    let titled = |row: &&String| !row.is_empty() && !GUTTER.is_match(row);
    let end = first + body[first..].iter().take_while(titled).count();
    let title: Vec<String> = body[first..end]
        .iter()
        .map(|row| without_hints(row))
        .collect();
    if !title.last()?.ends_with('?') || !GUTTER.is_match(last) {
        return None;
    }
    let question = join_rows(&title, cols).join(" ");
    Some((question, join_rows(&body[end..], cols)))
}

/// Where the question sits in the body. Claude asks last, under the lines about
/// what it asks — which can hold a "?" of their own, as a fetch's prompt does,
/// or a gutter, as an MCP tool's description does — so a last gutter, or a last
/// row ending in "?" with the rows the CLI wrapped it from, is the question.
/// Otherwise the gutter's rows, or else the first row ending in "?" and the
/// rows above it the CLI wrapped at the edge.
fn question_rows(body: &[String], cols: usize) -> Option<(usize, usize)> {
    if let Some(last) = body.iter().rposition(|row| !row.is_empty()) {
        if GUTTER.is_match(&body[last]) {
            let mut first = last;
            while first > 0 && GUTTER.is_match(&body[first - 1]) {
                first -= 1;
            }
            return Some((first, last));
        }
        if body[last].ends_with('?') {
            let mut first = last;
            while first > 0
                && !body[first - 1].is_empty()
                && wrapped(&body[first - 1], &body[first], cols)
            {
                first -= 1;
            }
            return Some((first, last));
        }
    }
    if let Some(start) = body.iter().position(|row| GUTTER.is_match(row)) {
        let mut end = start;
        while end + 1 < body.len() && GUTTER.is_match(&body[end + 1]) {
            end += 1;
        }
        return Some((start, end));
    }
    let end = body.iter().position(|row| row.ends_with('?'))?;
    let mut start = end;
    while start > 0 && row_width(&body[start - 1]) + WRAP_MARGIN >= cols {
        start -= 1;
    }
    Some((start, end))
}

/// What a command is for, on one row under its title again where the CLI wrapped it.
fn join_purpose(rows: Vec<String>, cols: usize) -> Vec<String> {
    let filled = |i: usize| rows.get(i).is_some_and(|row| !row.is_empty());
    let Some(title) = (0..rows.len()).find(|&i| filled(i)) else {
        return rows;
    };
    let first = title + 1;
    if !SHELL_TITLE.is_match(rows[title].trim()) || !filled(first) {
        return rows;
    }
    let mut purpose = rows[first].trim().to_string();
    let mut end = first;
    while filled(end + 1) && wrapped(&rows[end], &rows[end + 1], cols) {
        join_wrapped(&mut purpose, &rows[end], &rows[end + 1], cols);
        end += 1;
    }
    let mut joined = rows[..first].to_vec();
    joined.push(purpose);
    joined.extend_from_slice(&rows[end + 1..]);
    joined
}

/// Which of several prompts waiting this is, as its top row says: "1 of 3".
pub(super) fn place_in_line(body: &[String]) -> Option<String> {
    let top = body.iter().find(|row| !row.is_empty())?;
    let top = REPORT_HINT.replace(top, "");
    COUNT_HINT.captures(&top).map(|c| c[1].to_string())
}

/// The question, then what it is about: the first `MAX_DETAILS` lines, and the rest.
pub(super) fn split_body(body: &[String], cols: usize) -> (String, Vec<String>, Vec<String>) {
    if let Some((question, mut details)) = split_asked_in_title(body, cols) {
        let more = details.split_off(details.len().min(MAX_DETAILS));
        return (question, details, more);
    }
    let span = question_rows(body, cols);
    let in_question = |i: usize| span.is_some_and(|(start, end)| i >= start && i <= end);
    let question = span
        .map(|(start, end)| join_lines(&body[start..=end], cols))
        .unwrap_or_default();
    let about = body
        .iter()
        .enumerate()
        .map(|(i, row)| {
            if in_question(i) {
                return String::new();
            }
            let row = without_hints(row);
            GUTTER.replace(&row, "").trim_end().to_string()
        })
        .collect();
    let mut details: Vec<String> = join_purpose(about, cols)
        .iter()
        .map(|row| row.trim().to_string())
        .filter(|row| !row.is_empty())
        .collect();
    let more = details.split_off(details.len().min(MAX_DETAILS));
    (question, details, more)
}

/// What Claude asks under its "Ask" tabs. All of it, when no row of it ends in
/// "?": "Pick a color for the button." is a question too.
pub(super) fn split_asked(body: &[String], cols: usize) -> (String, Vec<String>, Vec<String>) {
    let split = split_body(body, cols);
    if !split.0.is_empty() {
        return split;
    }
    (join_lines(body, cols), Vec::new(), Vec::new())
}
