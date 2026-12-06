// What a dialog read off an agent's screen asks, from the rows above its
// options: the question, and the lines about it. The twin of
// src/agentDialogBody.ts.
use super::{
    form, is_blank, ANY_RULE, GUTTER, MAX_BODY_LINES, MAX_DETAILS, SOLID_RULE, TIP,
    TRANSCRIPT_LINE, WRAP_MARGIN,
};

/// The rows above the options that say what is being asked, top first, up to
/// where the dialog starts: a full-width rule, or the transcript's last entry.
/// Blank rows and rules come back as "", so paragraphs stay apart.
pub(super) fn read_body<S: AsRef<str>>(lines: &[S], first: usize) -> Vec<String> {
    let mut body = Vec::new();
    let mut filled = 0;
    for line in lines[..first].iter().rev() {
        if filled >= MAX_BODY_LINES {
            break;
        }
        let line = line.as_ref();
        if SOLID_RULE.is_match(line) || TRANSCRIPT_LINE.is_match(line) {
            break;
        }
        if is_blank(line) || ANY_RULE.is_match(line) {
            body.push(String::new());
        } else if !TIP.is_match(line) && !form::FORM_TABS.is_match(line) {
            body.push(line.trim_end().to_string());
            filled += 1;
        }
    }
    body.reverse();
    body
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

/// Where the question sits in the body: the gutter's rows, or else the first
/// row ending in "?" and the rows above it the CLI wrapped at the edge.
fn question_rows(body: &[String], cols: usize) -> Option<(usize, usize)> {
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

pub(super) fn split_body(body: &[String], cols: usize) -> (String, Vec<String>) {
    let span = question_rows(body, cols);
    let in_question = |i: usize| span.is_some_and(|(start, end)| i >= start && i <= end);
    let question = span
        .map(|(start, end)| {
            let rows: Vec<String> = body[start..=end]
                .iter()
                .map(|row| GUTTER.replace(row, "").trim().to_string())
                .collect();
            join_rows(&rows)
        })
        .unwrap_or_default();
    let details = body
        .iter()
        .enumerate()
        .filter(|(i, row)| !row.is_empty() && !in_question(*i))
        .map(|(_, row)| row.trim().to_string())
        .take(MAX_DETAILS)
        .collect();
    (question, details)
}
