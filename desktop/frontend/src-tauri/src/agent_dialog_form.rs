// Claude Code's question form, when it asks several questions at once: a row of
// tabs over the question (one per question, then Submit), a preview beside the
// options when they have one, and a note to go with the answer. The twin of
// src/agentDialogForm.ts: keep the two in step.
use super::{
    re, AgentDialog, OPTION, PREVIEW_BOTTOM, PREVIEW_EDGE, PREVIEW_TOP, SOLID_RULE, TRANSCRIPT_LINE,
};
use crate::termgrid::Grid;
#[cfg(test)]
use crate::termvt::Parser;
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::sync::LazyLock;

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct AgentDialogTab {
    pub label: String,
    /// A question answered (☒), or the form's last tab, Submit (✔).
    pub done: bool,
    /// The question on screen now, drawn highlighted.
    pub current: bool,
}

/// What a phone asks of a form: move to a tab, to the next or previous
/// question, move the highlight, write the note, or cancel.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum FormAction {
    Tab { to: usize },
    Step { by: i64 },
    Move { by: i64 },
    Note { text: String },
    Cancel,
}

// "☐ Color", or "←  ☐ Color  ☒ Size  ✔ Submit  →". From Claude Code 2.1.339,
// "Ask · Color", or "Ask  Color   Size ✔   Submit".
pub(super) static FORM_TABS: LazyLock<Regex> =
    LazyLock::new(|| re(r"^\s*(?:(?:←\s*)?[☐☒✔]\s|Ask(?: · | {2,})\S)"));
static ASK_TITLE: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*Ask(?: · | {2,})"));
// Two spaces can stand in a label: Claude leaves two columns to an emoji newer than
// the terminal's widths, which draws it over one.
static ASK_GAP: LazyLock<Regex> = LazyLock::new(|| re(r"\s{3,}"));
// "Color:  Red", under the "Ask" tabs.
static ASK_REVIEW: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*(\S.*?):\s{2,}(\S.*)$"));
static TAB_SPLIT: LazyLock<Regex> = LazyLock::new(|| re(r"\s{2,}[☐☒✔]\s"));
static NOTE: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*Notes:\s?(.*?)\s*$"));
// What the notes row says while it holds nothing: before n, and once open.
static NO_NOTE: LazyLock<Regex> =
    LazyLock::new(|| re(r"(?i)^(?:press n to add notes|add notes on this design…?)$"));
static REVIEW_QUESTION: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*●\s+(.*)$"));
static REVIEW_ANSWER: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*→\s+(.*)$"));
static PREVIEW_ROW: LazyLock<Regex> = LazyLock::new(|| re(r"\s│(.*)│\s*$"));

const RIGHT: &str = "\x1b[C";
const LEFT: &str = "\x1b[D";
const UP: &str = "\x1b[A";
const DOWN: &str = "\x1b[B";
const ESC: &str = "\x1b";
const CLEAR_LINE: &str = "\x15";

const MARKS: [char; 3] = ['☐', '☒', '✔'];
const REVIEW_TITLE: &str = "Review your answers";

/// Whether a form's row of tabs is the "Ask" one.
pub(super) fn is_ask(row: &str) -> bool {
    FORM_TABS.is_match(row) && ASK_TITLE.is_match(row)
}

fn read_ask_tabs(row: &str) -> Vec<AgentDialogTab> {
    let row = ASK_TITLE.replace(row, "");
    let labels: Vec<&str> = ASK_GAP.split(row.trim()).collect();
    labels
        .iter()
        .enumerate()
        .map(|(i, tab)| {
            let (label, chosen) = chosen_label(tab);
            AgentDialogTab {
                label: label.to_string(),
                done: chosen || i + 1 == labels.len(),
                current: false,
            }
        })
        .collect()
}

fn indent(row: &str) -> Option<usize> {
    row.chars().position(|ch| !ch.is_whitespace())
}

/// Whether `row` is one a form's tabs row wrapped onto, when its tabs didn't
/// fit: right under it, indented past it. A blank row parts the tabs from the
/// question.
fn wraps_tabs(row: &str, tabs: &str) -> bool {
    indent(row).is_some_and(|at| indent(tabs).is_some_and(|tabs| at > tabs))
        && !FORM_TABS.is_match(row)
}

/// How many rows under the tabs row `lines[row]` its tabs wrapped onto.
pub(super) fn wrapped_tabs<S: AsRef<str>>(lines: &[S], row: usize) -> usize {
    let tabs = lines[row].as_ref();
    lines[row + 1..]
        .iter()
        .take_while(|line| wraps_tabs(line.as_ref(), tabs))
        .count()
}

/// The tabs a form's tabs row names, none of them current: the screen's text
/// can't tell which is (see `with_current_tab`).
pub(super) fn read_tabs(row: &str) -> Vec<AgentDialogTab> {
    if is_ask(row) {
        return read_ask_tabs(row);
    }
    let row = row.trim();
    let row = row.strip_prefix('←').unwrap_or(row).trim_start();
    let row = row.strip_suffix('→').unwrap_or(row).trim_end();
    let mut starts: Vec<usize> = TAB_SPLIT
        .find_iter(row)
        .map(|m| m.start() + m.as_str().find(MARKS).unwrap_or(0))
        .collect();
    starts.insert(0, 0);
    starts
        .iter()
        .enumerate()
        .map(|(i, &start)| {
            let tab = row[start..starts.get(i + 1).copied().unwrap_or(row.len())].trim();
            let mut chars = tab.chars();
            let mark = chars.next().unwrap_or('☐');
            AgentDialogTab {
                label: chars.as_str().trim().to_string(),
                done: mark != '☐',
                current: false,
            }
        })
        .collect()
}

/// Marks current the tab drawn highlighted: `lit` is the text of the tabs
/// row's highlighted cells, its box and label, and `before` the row's text left
/// of them, which tells apart tabs that share a label.
pub(super) fn with_current_tab(tabs: &mut [AgentDialogTab], lit: &str, before: &str) {
    let (label, _) = chosen_label(lit.trim().trim_start_matches(MARKS).trim());
    if label.is_empty() {
        return;
    }
    let same: Vec<usize> = (0..tabs.len())
        .filter(|&i| tabs[i].label == label)
        .collect();
    let earlier = before.matches(label).count();
    let Some(&at) = same.get(earlier).or(same.last()) else {
        return;
    };
    for (i, tab) in tabs.iter_mut().enumerate() {
        tab.current = i == at;
    }
}

/// A label without the tick that says it was the answer given, and whether it had one.
pub(super) fn chosen_label(label: &str) -> (&str, bool) {
    match label.strip_suffix('✔') {
        Some(rest) if rest.ends_with(char::is_whitespace) => (rest.trim_end(), true),
        _ => (label, false),
    }
}

/// The form's last step, its answers to review before Submit: the title over
/// them, and each question with its answer. None when `body` lists none.
pub(super) fn read_review(body: &[String]) -> Option<(String, Vec<String>)> {
    let rows: Vec<&str> = body
        .iter()
        .map(String::as_str)
        .filter(|r| !r.is_empty())
        .collect();
    let first = rows.iter().position(|row| REVIEW_QUESTION.is_match(row))?;
    if !rows[first..].iter().any(|row| REVIEW_ANSWER.is_match(row)) {
        return None;
    }
    let mut pairs: Vec<(String, String)> = Vec::new();
    for row in &rows[first..] {
        if let Some(asked) = REVIEW_QUESTION.captures(row) {
            pairs.push((asked[1].trim().to_string(), String::new()));
        } else if let Some(pair) = pairs.last_mut() {
            match REVIEW_ANSWER.captures(row) {
                Some(answer) => pair.1 = answer[1].trim().to_string(),
                None if pair.1.is_empty() => pair.0 = format!("{} {}", pair.0, row.trim()),
                None => pair.1 = format!("{} {}", pair.1, row.trim()),
            }
        }
    }
    let title: Vec<&str> = rows[..first].iter().map(|row| row.trim()).collect();
    let details = pairs
        .into_iter()
        .map(|(asked, answer)| format!("{asked} → {answer}"))
        .collect();
    Some((title.join(" "), details))
}

/// The same, under the "Ask" tabs: each question's tab and its answer.
pub(super) fn read_ask_review(body: &[String]) -> (String, Vec<String>) {
    let mut details: Vec<String> = Vec::new();
    for row in body.iter().filter(|row| !row.is_empty()) {
        if let Some(pair) = ASK_REVIEW.captures(row) {
            details.push(format!("{} → {}", &pair[1], pair[2].trim()));
        } else if let Some(last) = details.last_mut() {
            *last = format!("{last} {}", row.trim());
        }
    }
    (REVIEW_TITLE.into(), details)
}

/// The preview box's rows between its top (`top`) and bottom (`bottom`)
/// borders, without the borders and the space inside them.
pub(super) fn read_preview<S: AsRef<str>>(lines: &[S], top: usize, bottom: usize) -> Vec<String> {
    let rows: Vec<String> = lines[top + 1..bottom]
        .iter()
        .map(|line| {
            PREVIEW_ROW
                .captures(line.as_ref())
                .map_or(String::new(), |m| m[1].to_string())
        })
        .collect();
    let padded = rows
        .iter()
        .all(|row| row.is_empty() || row.starts_with(' '));
    let mut inner: Vec<String> = rows
        .iter()
        .map(|row| {
            let row = if padded {
                row.strip_prefix(' ').unwrap_or(row)
            } else {
                row
            };
            row.trim_end().to_string()
        })
        .collect();
    while inner.last().is_some_and(String::is_empty) {
        inner.pop();
    }
    let lead = inner.iter().take_while(|row| row.is_empty()).count();
    inner.drain(..lead);
    inner
}

/// The note under a preview, "" while there is none, from the rows under the
/// box in its column; None when the form takes no note there.
pub(super) fn read_note<S: AsRef<str>>(lines: &[S], from: usize, edge: usize) -> Option<String> {
    lines.iter().skip(from).find_map(|line| {
        let line = line.as_ref();
        if indent(line)? < edge {
            return None;
        }
        let note = NOTE.captures(line)?;
        Some(if NO_NOTE.is_match(&note[1]) {
            String::new()
        } else {
            note[1].to_string()
        })
    })
}

/// The keys that do `action` on a form showing `tabs`, or None for a tab it
/// can't move to: one out of range, or any while no tab is current. A note is
/// several writes, so the terminal reads n as the key that opens it.
pub fn form_writes(tabs: Option<&[AgentDialogTab]>, action: &FormAction) -> Option<Vec<String>> {
    let writes: Vec<&str> = match action {
        FormAction::Tab { to } => {
            let tabs = tabs?;
            let at = tabs.iter().position(|tab| tab.current)?;
            if *to >= tabs.len() {
                return None;
            }
            let key = if *to > at { RIGHT } else { LEFT };
            return Some(
                vec![key.repeat(to.abs_diff(at))]
                    .into_iter()
                    .filter(|k| !k.is_empty())
                    .collect(),
            );
        }
        FormAction::Step { by } => vec![if *by > 0 { "\t" } else { LEFT }],
        FormAction::Move { by } => vec![if *by > 0 { DOWN } else { UP }],
        FormAction::Cancel => vec![ESC],
        FormAction::Note { text } => {
            let line: String = text.split_whitespace().collect::<Vec<_>>().join(" ");
            // Esc goes with what comes before it: one written alone is the key
            // that stops the agent (agentturn.rs).
            return Some(if line.is_empty() {
                vec!["n".into(), format!("{CLEAR_LINE}{ESC}")]
            } else {
                vec!["n".into(), CLEAR_LINE.into(), format!("{line}{ESC}")]
            });
        }
    };
    Some(writes.into_iter().map(String::from).collect())
}

/// A form's row of tabs above the question, up to where the dialog starts,
/// with the rows it wrapped onto joined back.
pub(super) fn tabs_row<S: AsRef<str>>(lines: &[S], first: usize) -> Option<String> {
    for i in (0..first).rev() {
        let line = lines[i].as_ref();
        if SOLID_RULE.is_match(line) || TRANSCRIPT_LINE.is_match(line) {
            return None;
        }
        if FORM_TABS.is_match(line) {
            let rows = &lines[i..=i + wrapped_tabs(lines, i)];
            return Some(
                rows.iter()
                    .map(AsRef::as_ref)
                    .collect::<Vec<_>>()
                    .join("   "),
            );
        }
    }
    None
}

/// What a preview box beside the options holds, and the rows with it and the
/// notes row under it cut away.
pub(super) struct Preview {
    pub(super) rows: Vec<String>,
    pub(super) preview: Vec<String>,
    pub(super) note: Option<String>,
}

/// The rows with the preview box beside the options cut away, and the notes
/// row under it; None when no box starts on an option's row.
pub(super) fn without_preview<S: AsRef<str>>(lines: &[S]) -> Option<Preview> {
    let bottom = lines
        .iter()
        .rposition(|line| PREVIEW_BOTTOM.is_match(line.as_ref()))?;
    let top = lines[..bottom]
        .iter()
        .rposition(|line| PREVIEW_TOP.is_match(line.as_ref()))?;
    if !OPTION.is_match(&PREVIEW_EDGE.replace(lines[top].as_ref(), "")) {
        return None;
    }
    let edge = lines[bottom].as_ref().chars().position(|c| c == '└')?;
    let rows = lines.iter().enumerate().map(|(i, line)| {
        let line = line.as_ref();
        if (top..=bottom).contains(&i) {
            PREVIEW_EDGE.replace(line, "").into_owned()
        } else if i > bottom && indent(line) >= Some(edge) {
            String::new()
        } else {
            line.to_string()
        }
    });
    Some(Preview {
        rows: rows.collect(),
        preview: read_preview(lines, top, bottom),
        note: read_note(lines, bottom + 1, edge),
    })
}

/// The dialog a screen of `cols` × `rows` shows once `output` is drawn on it.
#[cfg(test)]
pub fn read_screen(output: &str, cols: u16, rows: u16) -> Option<AgentDialog> {
    let mut grid = dialog_grid(cols, rows);
    Parser::default().feed(output.as_bytes(), &mut grid);
    read_grid(&grid)
}

/// A screen of `cols` × `rows` that keeps what a dialog is read by: which cells
/// are drawn highlighted, which faint, and what each is drawn in.
pub fn dialog_grid(cols: u16, rows: u16) -> Grid {
    let mut grid = Grid::new(cols.into(), rows.into());
    grid.track_highlight();
    grid.track_faint();
    grid.track_red();
    grid.track_ink();
    grid
}

/// The dialog a `dialog_grid` shows, a form's current tab read from the one
/// drawn highlighted.
pub fn read_grid(grid: &Grid) -> Option<AgentDialog> {
    let lines = grid.drawn_rows();
    let cols = grid.own_cols();
    let ink = grid.inks(&lines);
    let held = super::above_draft(&lines);
    let (rows, lacks) = super::fold::cut_fold(held.unwrap_or(&lines));
    let wrong = |i| grid.starts_red(i);
    if let Some(form) = super::mcp::read(&rows, &wrong, cols, &ink, held.is_some()) {
        return Some(AgentDialog {
            question: form.message.clone(),
            mcp_form: Some(form),
            folded: lacks.folded,
            ..Default::default()
        });
    }
    let mut dialog = super::parse_inked(&lines, cols, &ink)?;
    if let Some(tabs) = dialog
        .tabs
        .as_mut()
        .filter(|tabs| !tabs.iter().any(|t| t.current))
    {
        if let Some(row) = lines.iter().rposition(|line| FORM_TABS.is_match(line)) {
            let rows = row..=row + wrapped_tabs(&lines, row);
            let lit: String = rows.clone().map(|row| grid.lit_text(row)).collect();
            let mut before = String::new();
            for row in rows {
                match grid.unlit_before(row) {
                    Some(text) => {
                        before += &text;
                        break;
                    }
                    None => before += &lines[row],
                }
            }
            with_current_tab(tabs, &lit, &before);
        }
    }
    Some(dialog)
}
