// The answers of a dialog read off its rows (agent_dialog.rs): where the numbered list
// starts and ends, each answer's label, description and tick, and the row that submits
// a pick-many question. The twin of src/agentDialogOptions.ts.
use super::wrap::{self, Ink};
use super::{form, indent, input, is_blank, label, re, AgentDialogOption};
use super::{ANY_RULE, CHECKBOX, KEY_HINT, OPTION, PROMPT_ROW, SUBMIT_KEY};
use regex::Regex;
use std::sync::LazyLock;

static SUBMIT_ROW: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*([❯›>▶]\s*)?(Submit|Next)\s*$"));
static INDENTED: LazyLock<Regex> = LazyLock::new(|| re(r"^\s{2,}\S"));

const MAX_FOOTER_LINES: usize = 3;
/// What a tick takes at the end of a row.
const TICK_COLS: usize = 2;

/// The last option's row. Few rows come under it as far out as its number, however
/// many its description or the text in its box takes.
pub(super) fn last_option_row<S: AsRef<str>>(lines: &[S]) -> Option<usize> {
    let mut under: Vec<usize> = Vec::new();
    for (i, line) in lines.iter().enumerate().rev() {
        let line = line.as_ref();
        if let Some(m) = OPTION.captures(line).filter(|_| !describes(lines, i)) {
            let column = number_column(&m);
            let footer = under.iter().filter(|&&indent| indent <= column).count();
            return (footer <= MAX_FOOTER_LINES).then_some(i);
        }
        // A numbered message the user just sent reads like options, but has the
        // prompt below it.
        if PROMPT_ROW.is_match(line) {
            return None;
        }
        if !is_blank(line) && !ANY_RULE.is_match(line) {
            under.push(indent(line));
        }
    }
    None
}

// The column an option's number starts in, past its indent and the highlight.
fn number_column(m: &regex::Captures) -> usize {
    m[1].chars().count() + m.get(2).map_or(0, |marker| marker.as_str().chars().count())
}

fn label_column(m: &regex::Captures) -> usize {
    m.get(4)
        .map_or(0, |label| m[0][..label.start()].chars().count())
}

/// `line` as an option row whose number sits in `column`, the options' own: a
/// description that starts "2. " is indented past the number of the option it
/// describes. A number a digit wider may sit a column to the left.
fn option_at(line: &str, column: usize) -> Option<regex::Captures<'_>> {
    OPTION
        .captures(line)
        .filter(|m| number_column(m) <= column + 1)
}

/// Whether the numbered row `i` is in the description of an option above it, or in
/// the answer written in its box, over the rows its label and description take: a
/// list there starts in the label's column or further in.
fn describes<S: AsRef<str>>(lines: &[S], i: usize) -> bool {
    let Some(column) = OPTION
        .captures(lines[i].as_ref())
        .map(|m| number_column(&m))
    else {
        return false;
    };
    let mut nearest = true;
    for line in lines[..i].iter().rev().map(AsRef::as_ref) {
        if is_blank(line) {
            return false;
        }
        if let Some(m) = OPTION.captures(line) {
            let inside = if std::mem::take(&mut nearest) {
                column > number_column(&m) + 1
            } else {
                column >= label_column(&m)
            };
            if inside {
                return true;
            }
        } else if !INDENTED.is_match(line) {
            return false;
        }
    }
    false
}

fn option_number(line: &str, column: usize) -> Option<u32> {
    option_at(line, column)?.get(3)?.as_str().parse().ok()
}

/// The row of option 1, walking up from the last option through the rows
/// between them: descriptions, wrapped labels, rules and blank lines. With
/// answers `unlisted`, the first one shown, whose number says how many of those
/// come before it.
pub(super) fn first_option_row<S: AsRef<str>>(
    lines: &[S],
    last: usize,
    unlisted: u16,
) -> Option<usize> {
    let m = OPTION.captures(lines[last].as_ref())?;
    let column = number_column(&m);
    let mut expected: u32 = m[3].parse().ok()?;
    let mut shown = None;
    for i in (0..=last).rev() {
        let line = lines[i].as_ref();
        if let Some(number) = option_number(line, column) {
            if number != expected {
                break;
            }
            if expected == 1 {
                return Some(i);
            }
            expected = expected.checked_sub(1)?;
            shown = (expected <= unlisted.into()).then_some(i);
        } else if is_blank(line) && shown.is_some() {
            break;
        } else if !is_blank(line)
            && !ANY_RULE.is_match(line)
            && !INDENTED.is_match(line)
            && !SUBMIT_ROW.is_match(line)
        {
            break;
        }
    }
    shown
}

/// The options of the rows `first..=last`. `goes_on`: whether more come after them.
pub(super) fn read_options<S: AsRef<str>>(
    lines: &[S],
    (first, last): (usize, usize),
    cols: usize,
    ask: bool,
    answered: bool,
    goes_on: bool,
    ink: Ink,
) -> (Vec<AgentDialogOption>, Option<AgentDialogOption>) {
    let mut options: Vec<AgentDialogOption> = Vec::new();
    let mut ruled = Vec::new();
    let mut rule = false;
    let mut submit = None;
    let mut above = "";
    let mut edge = cols;
    let mut describing = None;
    let mut labelled = 0;
    let mut end = last;
    if ask {
        let filled = |line: &&S| !is_blank(line.as_ref());
        end += lines[last + 1..].iter().take_while(filled).count();
        // With answers left out, a blank row comes between them.
        let next = (end + 1..lines.len()).find(|&i| !is_blank(lines[i].as_ref()));
        if let Some(row) = next.filter(|&i| SUBMIT_ROW.is_match(lines[i].as_ref())) {
            end = row;
        }
    }
    let column = OPTION
        .captures(lines[first].as_ref())
        .map_or(0, |m| number_column(&m));
    for line in &lines[first..=end] {
        let line = line.as_ref();
        if let Some(m) = option_at(line, column) {
            let said = m.get(4).map_or("", |label| label.as_str());
            // The tick is at the end of its first row, in columns of its own.
            let (label, chosen) = Some(form::chosen_label(said))
                .filter(|_| answered)
                .unwrap_or((said, false));
            options.push(AgentDialogOption {
                key: m[3].to_string(),
                label: label.to_string(),
                description: String::new(),
                selected: m.get(2).is_some(),
                chosen,
                ..Default::default()
            });
            ruled.push(std::mem::take(&mut rule));
            above = form::chosen_label(line.trim_end()).0;
            edge = if chosen {
                cols.saturating_sub(TICK_COLS)
            } else {
                cols
            };
            let boxed = CHECKBOX.find(said).map_or(0, |b| b.end());
            labelled = line[..m.get(4).map_or(0, |label| label.start()) + boxed]
                .chars()
                .count();
            describing = wrap::describing_ink(line, number_column(&m), labelled, ink);
            continue;
        }
        rule |= ANY_RULE.is_match(line);
        let Some(option) = options.last_mut() else {
            above = "";
            continue;
        };
        if is_blank(line) || ANY_RULE.is_match(line) {
            above = "";
            continue;
        }
        // An answer in one's own words can have such a line too, further in.
        if let Some(row) = SUBMIT_ROW.captures(line) {
            let at = line[..row.get(2).map_or(0, |name| name.start())].chars();
            if CHECKBOX.is_match(&option.label) && at.count() < labelled {
                submit = Some(AgentDialogOption {
                    key: SUBMIT_KEY.into(),
                    label: row[2].to_string(),
                    description: String::new(),
                    selected: row.get(1).is_some(),
                    ..Default::default()
                });
                above = "";
                continue;
            }
        }
        if !option.description.is_empty() {
            wrap::join_wrapped(&mut option.description, above, line, cols);
        } else if wrap::drawn_on(above, line, describing, ink)
            .unwrap_or_else(|| wrap::carries_on(above, line, edge, ask))
        {
            wrap::join_wrapped(&mut option.label, above, line, edge);
        } else {
            option.description = line.trim().to_string();
        }
        above = line;
        edge = cols;
    }
    // The agent's own words can end like a key hint or a tick, or start like a box:
    // those are Claude's only where it draws them.
    let boxes = !ask || options.iter().all(|o| CHECKBOX.is_match(&o.label));
    if ask {
        options.iter_mut().for_each(label::as_written);
    } else {
        label::in_columns(&mut options);
    }
    for option in &mut options {
        let hinted = if ask {
            option.label.clone()
        } else {
            KEY_HINT.replace(&option.label, "").into_owned()
        };
        let (label, chosen) = if answered {
            form::chosen_label(&hinted)
        } else {
            (hinted.as_str(), false)
        };
        option.chosen |= chosen;
        let boxed = CHECKBOX
            .captures(label)
            .filter(|_| boxes)
            .map(|m| (&m[1] != " ", m[0].len()));
        option.checked = boxed.map(|(checked, _)| checked);
        option.label = label[boxed.map_or(0, |(_, len)| len)..].to_string();
    }
    let options = input::with_inputs(options, &ruled, &lines[last + 1..], ask, goes_on);
    (options, submit)
}
