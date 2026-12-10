// Some of Claude Code's dialogs (computer use, trusting a folder) draw their
// options without numbers: the arrow keys move the marker to the answer, and
// Enter picks it. The twin of readUnnumbered in src/agentDialog.ts.
use super::{
    is_blank, join_rows, re, read_body, width, AgentDialog, AgentDialogOption, GUTTER, KEY_HINT,
    MAX_DETAILS, TYPED,
};
use regex::Regex;
use std::sync::LazyLock;

static MARKED: LazyLock<Regex> = LazyLock::new(|| re(r"^(\s*[❯›▶]\s+)\S"));
static CONFIRM_HINT: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)\benter to (?:confirm|select)\b"));
// Between a label and its value set apart in columns: "Started as    another account".
static GAP: LazyLock<Regex> = LazyLock::new(|| re(r" {2,}"));
// How far in from the screen's edge a dialog may wrap its rows.
pub(super) const EDGE_SLACK: usize = 6;
const UP: &str = "\x1b[A";
const DOWN: &str = "\x1b[B";

fn indent(line: &str) -> usize {
    line.chars().take_while(|c| c.is_whitespace()).count()
}

/// The column the marked row's label starts in.
fn marked_column(line: &str) -> Option<usize> {
    Some(MARKED.captures(line)?.get(1)?.as_str().chars().count())
}

/// Whether `text`, in a label's column under a row `above` wide, carries that
/// label on: its first word wouldn't have fit up there, and it starts no new
/// label or description, each of which starts with a capital.
pub(super) fn carries_on(above: usize, text: &str, cols: usize) -> bool {
    let word = text
        .split_whitespace()
        .next()
        .map_or(0, |w| w.chars().count());
    above + 1 + word + EDGE_SLACK > cols && !text.chars().next().is_some_and(char::is_uppercase)
}

/// A dialog without numbers says what it is in its top row ("Claude wants to
/// use Calculator"), and about it in the paragraphs under that, where a label
/// and its value make a line of their own.
fn split_titled(body: &[String]) -> (String, Vec<String>) {
    let rows: Vec<String> = body
        .iter()
        .flat_map(|row| {
            let text = GUTTER.replace(row, "").trim().to_string();
            if GAP.is_match(&text) {
                vec![String::new(), GAP.replace_all(&text, " ").into_owned(), String::new()]
            } else {
                vec![text]
            }
        })
        .collect();
    let Some(top) = rows.iter().position(|row| !row.is_empty()) else {
        return (String::new(), Vec::new());
    };
    let details = join_rows(&rows[top + 1..])
        .split('\n')
        .filter(|p| !p.is_empty())
        .take(MAX_DETAILS)
        .map(str::to_string)
        .collect();
    (rows[top].clone(), details)
}

/// A dialog drawn without numbers, over the hint that Enter confirms: the block
/// of rows above the hint, one of them marked, each option's label starting in
/// the column the marked row's does, where a label the CLI wrapped also carries
/// on. Rows indented further describe the option above.
pub(super) fn read<S: AsRef<str>>(lines: &[S], cols: usize) -> Option<AgentDialog> {
    let hint = lines.iter().rposition(|line| !is_blank(line.as_ref()))?;
    if !CONFIRM_HINT.is_match(lines[hint].as_ref()) {
        return None;
    }
    let end = lines[..hint]
        .iter()
        .rposition(|line| !is_blank(line.as_ref()))?;
    let start = lines[..end]
        .iter()
        .rposition(|line| is_blank(line.as_ref()))
        .map_or(0, |i| i + 1);
    let block = &lines[start..=end];
    let mut marked = block.iter().filter_map(|line| marked_column(line.as_ref()));
    let column = marked.next()?;
    if block.len() < 2 || marked.next().is_some() {
        return None;
    }
    let mut options: Vec<AgentDialogOption> = Vec::new();
    let mut above = 0;
    for line in block {
        let line = line.as_ref();
        let mark = marked_column(line);
        let depth = indent(line);
        let text = line.trim();
        match mark {
            Some(at) if at != column => return None,
            None if depth < column => return None,
            _ => {}
        }
        let option = options.last_mut();
        if mark.is_none() && depth > column {
            let option = option?;
            option.description = if option.description.is_empty() {
                text.to_string()
            } else {
                format!("{} {text}", option.description)
            };
        } else if let Some(option) = option
            .filter(|o| mark.is_none() && o.description.is_empty() && carries_on(above, text, cols))
        {
            option.label.push(' ');
            option.label.push_str(text);
        } else {
            let label = match mark {
                Some(_) => line
                    .chars()
                    .skip(column)
                    .collect::<String>()
                    .trim()
                    .to_string(),
                None => text.to_string(),
            };
            options.push(AgentDialogOption {
                key: (options.len() + 1).to_string(),
                label,
                description: String::new(),
                selected: mark.is_some(),
                ..Default::default()
            });
        }
        above = width(line);
    }
    if options.len() < 2 {
        return None;
    }
    for option in &mut options {
        option.label = KEY_HINT.replace(&option.label, "").into_owned();
        option.typed = TYPED.is_match(&option.label);
    }
    let (question, details) = split_titled(&read_body(lines, start));
    Some(AgentDialog {
        question,
        details,
        options,
        unnumbered: true,
        ..Default::default()
    })
}

/// The arrow keys from the highlighted option of `dialog` to `option`, and Enter.
pub(super) fn answer_keys(dialog: &AgentDialog, option: &AgentDialogOption) -> String {
    let place = |found: Option<usize>| found.unwrap_or(0) as isize;
    let at = place(dialog.options.iter().position(|o| o.selected));
    let to = place(dialog.options.iter().position(|o| o.key == option.key));
    let step = if to < at { UP } else { DOWN };
    format!("{}\r", step.repeat(to.abs_diff(at)))
}
