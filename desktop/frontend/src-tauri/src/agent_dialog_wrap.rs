//! Rows an agent's CLI wrapped, put back together (agent_dialog.rs). It moves a
//! word that doesn't fit to the next row, and breaks one longer than a row at the
//! edge: a path, or a sentence in Chinese or Japanese, which has no spaces in it.
//! The twin of src/agentDialogWrap.ts.
use super::re;
use crate::termwidth::char_width;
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
// A command, a table's row: nothing else starts a row so.
static OWN_LINE: LazyLock<Regex> = LazyLock::new(|| re(r"^(?:\$ \S|\|)"));
// A row that holds one path or link and nothing more.
static LONE_PATH: LazyLock<Regex> = LazyLock::new(|| re(r"^\S*[^\s/]/\S+$|^[~/]\S+$"));
static SENTENCE_END: LazyLock<Regex> = LazyLock::new(|| re(r"[:?.!…]$"));

/// What the character at a place in a row is drawn in, its last one without a place;
/// None where the screen doesn't say.
pub(super) type Ink<'a> = &'a dyn Fn(&str, Option<usize>) -> Option<u32>;

pub(super) fn text_width(text: &str) -> usize {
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

/// Whether `row`, under `above` ("" for none), starts a line of its own, which a long
/// command, path or link in a list does though it wouldn't have fit up there.
/// `listed` is whether the line above is one.
pub(super) fn starts_line(above: &str, row: &str, cols: usize, listed: bool) -> bool {
    if !above.is_empty() && broke_word(above, row, cols) {
        return false;
    }
    let text = row_text(row);
    if OWN_LINE.is_match(text) {
        return true;
    }
    if LONE_PATH.is_match(text) {
        return above.is_empty() || listed || SENTENCE_END.is_match(above.trim_end());
    }
    listed
        && LONE_PATH.is_match(row_text(above))
        && text.chars().next().is_some_and(char::is_uppercase)
}

/// What the number of the answer in `row`, at `number`, is drawn in, which Claude
/// also draws what describes the answer in. None where its label, at `label`, is
/// too, and so says nothing.
pub(super) fn describing_ink(row: &str, number: usize, label: usize, ink: Ink) -> Option<u32> {
    let drawn = ink(row, Some(number));
    drawn.filter(|_| drawn != ink(row, Some(label)))
}

/// Whether `row`, under `above`, carries a label on, by what it's drawn in; None
/// where that doesn't say. A label can end in the grey of `describing` too: "Yes, and
/// switch to auto mode · auto mode handles these prompts".
pub(super) fn drawn_on(above: &str, row: &str, describing: Option<u32>, ink: Ink) -> Option<bool> {
    let describing = describing?;
    let start = row.chars().position(|c| !c.is_whitespace())?;
    if ink(row, Some(start))? != describing {
        return Some(true);
    }
    (ink(above, None) != Some(describing)).then_some(false)
}
