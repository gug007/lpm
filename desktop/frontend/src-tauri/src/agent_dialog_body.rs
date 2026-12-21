// What a dialog read off an agent's screen asks, from the rows above its
// options: the question, and the lines about it. The twin of
// src/agentDialogBody.ts.
use super::{
    form, is_blank, re, unnumbered::EDGE_SLACK, ANY_RULE, GUTTER, MAX_DETAILS, SOLID_RULE,
    TIP, TRANSCRIPT_LINE, WRAP_MARGIN,
};
use regex::Regex;
use std::sync::LazyLock;

// The hint Claude right-aligns on a sub-agent's dialog's top row.
static REPORT_HINT: LazyLock<Regex> =
    LazyLock::new(|| re(r"(?i)\s{2,}ctrl\+\S+(?: \S)? to report\b.*$"));

// Where a prompt is among the several waiting, at the end of its top row: "2 of 3".
static COUNT_HINT: LazyLock<Regex> = LazyLock::new(|| re(r"\s{3,}\d+ of \d+\s*$"));
// How far up a dialog goes that has nothing drawn over it.
const MAX_BODY_LINES: usize = 24;
static LISTED: LazyLock<Regex> = LazyLock::new(|| re(r"^(?:[-*•]|\d{1,2}[.)])\s"));

/// Whether the CLI broke `row` off `above`: its first word wouldn't have fit.
fn wrapped(above: &str, row: &str, cols: usize) -> bool {
    let word = row
        .split_whitespace()
        .next()
        .map_or(0, |w| w.chars().count());
    above.chars().count() + 1 + word + EDGE_SLACK > cols
}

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
        let text = GUTTER.replace(row, "").trim().to_string();
        match (above, remarks.last_mut()) {
            (Some(above), Some(last)) if wrapped(above, &text, cols) => {
                last.push(' ');
                last.push_str(&text);
            }
            _ => remarks.push(text),
        }
        above = Some(row);
    }
    remarks
}

/// Rows of one question back into its text: a paragraph's rows joined by
/// spaces, its paragraphs by newlines.
pub(super) fn join_rows(rows: &[String]) -> String {
    let mut paragraphs: Vec<Vec<&str>> = vec![Vec::new()];
    for row in rows {
        if !row.is_empty() {
            paragraphs.last_mut().unwrap().push(row);
        } else if !paragraphs.last().unwrap().is_empty() {
            paragraphs.push(Vec::new());
        }
    }
    paragraphs
        .iter()
        .filter(|p| !p.is_empty())
        .map(|p| p.join(" "))
        .collect::<Vec<_>>()
        .join("\n")
}

/// Rows of what the agent wrote back into its lines: only a row the CLI wrapped
/// carries on the one above, so a list or code keeps its own.
fn join_lines(rows: &[String], cols: usize) -> String {
    let mut lines: Vec<String> = Vec::new();
    let mut above: Option<&str> = None;
    for row in rows {
        let text = GUTTER.replace(row, "");
        let said = text.trim();
        if said.is_empty() {
            above = None;
            continue;
        }
        match (above, lines.last_mut()) {
            (Some(above), Some(last)) if !LISTED.is_match(said) && wrapped(above, said, cols) => {
                last.push(' ');
                last.push_str(said);
            }
            _ if GUTTER.is_match(row) => lines.push(text.trim_end().to_string()),
            _ => lines.push(said.to_string()),
        }
        above = Some(row);
    }
    lines.join("\n").trim().to_string()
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
    while start > 0 && body[start - 1].chars().count() + WRAP_MARGIN >= cols {
        start -= 1;
    }
    Some((start, end))
}

/// The question, then what it is about: the first `MAX_DETAILS` lines, and the rest.
pub(super) fn split_body(body: &[String], cols: usize) -> (String, Vec<String>, Vec<String>) {
    let span = question_rows(body, cols);
    let in_question = |i: usize| span.is_some_and(|(start, end)| i >= start && i <= end);
    let question = span
        .map(|(start, end)| join_lines(&body[start..=end], cols))
        .unwrap_or_default();
    let mut details: Vec<String> = body
        .iter()
        .enumerate()
        .filter(|(i, row)| !row.is_empty() && !in_question(*i))
        .map(|(_, row)| {
            let row = REPORT_HINT.replace(row, "");
            let row = COUNT_HINT.replace(&row, "");
            GUTTER.replace(&row, "").trim().to_string()
        })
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
