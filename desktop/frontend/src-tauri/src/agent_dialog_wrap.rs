//! Rows an agent's CLI wrapped, put back together (agent_dialog.rs). It moves a
//! word that doesn't fit to the next row, and breaks one longer than a row at the
//! edge: a path, or a sentence in Chinese or Japanese, which has no spaces in it.
//! The twin of src/agentDialogWrap.ts.
use super::re;
use crate::termvt::char_width;
use regex::Regex;
use std::sync::LazyLock;

// A row this close to the screen's width was wrapped by the CLI itself, so the
// indented row under it carries on the same label rather than describing it.
pub(super) const WRAP_MARGIN: usize = 25;
/// How far short of the edge the CLI may break a row it wraps.
const EDGE_SLACK: usize = 6;
// A broken word fills its row up to the dialog's margin, but for one column where
// a wide character didn't fit.
const BROKEN_SLACK: usize = 3;
// What a row starts with before its text: its indent, and the gutter beside it.
static LEAD: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*(?:[│╭]\s*)?"));

fn text_width(text: &str) -> usize {
    text.chars().map(char_width).sum()
}

fn lead(row: &str) -> usize {
    LEAD.find(row).map_or(0, |m| m.end())
}

fn row_text(row: &str) -> &str {
    row[lead(row)..].trim_end()
}

fn first_word(row: &str) -> &str {
    row_text(row).split_whitespace().next().unwrap_or_default()
}

fn last_word(row: &str) -> &str {
    row.split_whitespace().next_back().unwrap_or_default()
}

/// How many columns of the screen `row` reaches over.
pub(super) fn row_width(row: &str) -> usize {
    text_width(row.trim_end())
}

/// Whether the CLI broke `row` off `above`: its first word wouldn't have fit.
pub(super) fn wrapped(above: &str, row: &str, cols: usize) -> bool {
    row_width(above) + 1 + text_width(first_word(row)) + EDGE_SLACK > cols
}

/// Whether it broke a word in two there, one too long for a row of its own.
fn broke_word(above: &str, row: &str, cols: usize) -> bool {
    let width = row_width(above);
    let room = width.saturating_sub(text_width(&row[..lead(row)]));
    width + BROKEN_SLACK >= cols
        && text_width(last_word(above)) + text_width(first_word(row)) > room
}

/// `said`, whose last row is `above`, with `row` that carries it on.
pub(super) fn join_wrapped(said: &mut String, above: &str, row: &str, cols: usize) {
    if !broke_word(above, row, cols) {
        said.push(' ');
    }
    said.push_str(row_text(row));
}

/// Whether `row`, in a label's column under `above`, carries that label on: its
/// first word wouldn't have fit up there, and it starts no new label, each of which
/// starts with a capital. A label the agent wrote (`asked`) has its description
/// there, which can start with a word as long as a path: a short label is whole.
pub(super) fn carries_on(above: &str, row: &str, cols: usize, asked: bool) -> bool {
    if broke_word(above, row, cols) {
        return true;
    }
    let start = row_text(row).chars().next();
    if !wrapped(above, row, cols) || start.is_some_and(char::is_uppercase) {
        return false;
    }
    let wide = start.is_some_and(|c| char_width(c) > 1);
    !asked || row_width(above) + if wide { EDGE_SLACK } else { WRAP_MARGIN } >= cols
}
