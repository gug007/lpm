// Claude Code's dialogs drawn without numbers. Most mark the answer Enter picks
// and move the marker with the arrow keys: computer use, trusting a folder, or
// an approval auto mode couldn't check ("Do you want to proceed?" over No and
// Yes). One ticks boxes with Space over a row that goes on with them, the new
// MCP servers of a project, and one is a notice whose hint names a key for each
// answer. The twin of src/agentDialogUnnumbered.ts.
use super::{
    indent, input, is_blank, join_rows,
    label::in_columns,
    re, read_body, read_remarks, says_nothing, split_body,
    wrap::{carries_on, join_wrapped},
    AgentDialog, AgentDialogOption, ANY_RULE, CANCEL_HINT, GUTTER, KEY_HINT, MAX_DETAILS,
    SOLID_RULE, SUBMIT_KEY, TYPED,
};
use crate::agent_box::PANEL_EDGE;
use crate::agentapprove::capitalized;
use regex::Regex;
use std::sync::LazyLock;

static MARKED: LazyLock<Regex> = LazyLock::new(|| re(r"^(\s*[❯›▶]\s+)\S"));
static CONFIRM_HINT: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)\benter to (?:confirm|select)\b"));
// A list to look through, such as the plugins: Esc closes it, as nothing waits on it.
static CLOSE_HINT: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)\besc to close\b"));
// What it says once words and Enter went to it: Enter is ignored until an arrow key.
static STALLED: LazyLock<Regex> =
    LazyLock::new(|| re(r"(?i)^\s*Not answered yet · ↑/↓ to choose\s*$"));
static STALLED_HINT: LazyLock<Regex> =
    LazyLock::new(|| re(r"(?i)^\s*To .+, press [↑↓] to .+, then Enter\b"));
// A second row of the hint: "ctrl+g to edit script in $EDITOR".
static MORE_HINT: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)^\s*ctrl\+\S+ to \S"));
// How much of a dialog taller than the screen is above it, between its options
// and its hint.
static CUT_ROW: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*↑ \d+ more lines?\s*$"));
static TICK_HINT: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)^\s*space to select\b"));
static BOX: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*([❯›▶]\s+)?\[(.)\]\s+(\S.*?)\s*$"));
static GO_ROW: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*([❯›▶]\s+)?(\S.*?)\s*$"));
static KEY_ACTION: LazyLock<Regex> =
    LazyLock::new(|| re(r"(?i)^(enter|shift\+tab|esc) to (\S.*)$"));
// Between a label and its value set apart in columns: "Started as    another account".
static GAP: LazyLock<Regex> = LazyLock::new(|| re(r" {2,}"));
const MAX_HINT_LINES: usize = 3;

/// The column the marked row's label starts in.
fn marked_column(line: &str) -> Option<usize> {
    Some(MARKED.captures(line)?.get(1)?.as_str().chars().count())
}

/// A dialog without numbers says what it is in its top row ("Claude wants to
/// use Calculator"), and about it in the paragraphs under that, where a label
/// and its value make a line of their own.
fn split_titled(body: &[String], cols: usize) -> (String, Vec<String>, Vec<String>) {
    let rows: Vec<String> = body
        .iter()
        .flat_map(|row| {
            let text = GUTTER.replace(row, "").trim().to_string();
            if GAP.is_match(&text) {
                vec![
                    String::new(),
                    GAP.replace_all(&text, " ").into_owned(),
                    String::new(),
                ]
            } else {
                vec![row.clone()]
            }
        })
        .collect();
    let Some(top) = rows.iter().position(|row| !says_nothing(row)) else {
        return (String::new(), Vec::new(), Vec::new());
    };
    let mut details = join_rows(&rows[top + 1..], cols);
    let more = details.split_off(details.len().min(MAX_DETAILS));
    let question = GUTTER.replace(&rows[top], "").trim().to_string();
    (question, details, more)
}

fn last_filled<S: AsRef<str>>(lines: &[S]) -> Option<usize> {
    lines.iter().rposition(|line| !is_blank(line.as_ref()))
}

/// A dialog without numbers at the end of `lines`.
pub(super) fn read<S: AsRef<str>>(lines: &[S], cols: usize) -> Option<AgentDialog> {
    let hint = last_filled(lines)?;
    read_ticks(lines, hint, cols)
        .or_else(|| read_notice(lines, hint, cols))
        .or_else(|| read_marked(lines, hint, cols))
}

/// The options over the hint: the block of rows above it, one of them marked,
/// each option's label starting in the column the marked row's does, where a
/// label the CLI wrapped also carries on. Rows indented further describe the
/// option above. The question may sit right on the options, further out than
/// them, and has to over a hint that only Esc cancels, unless Tab amends the
/// answer or a key edits what's asked about: a workflow asks at the top, over
/// what it will do or its script. Right under a rule it may have a blank row
/// under it too, as over a helper's plan.
fn read_marked<S: AsRef<str>>(lines: &[S], last: usize, cols: usize) -> Option<AgentDialog> {
    let line = |i: usize| lines[i].as_ref();
    let wraps = !STALLED_HINT.is_match(line(last))
        && last > 0
        && STALLED_HINT.is_match(&format!(
            "{} {}",
            line(last - 1).trim_end(),
            line(last).trim()
        ));
    let hint = if wraps || (last > 0 && MORE_HINT.is_match(line(last))) {
        last - 1
    } else {
        last
    };
    let end = lines[..hint]
        .iter()
        .map(AsRef::as_ref)
        .rposition(|line| !is_blank(line) && !CUT_ROW.is_match(line) && !STALLED.is_match(line))?;
    let stalled = wraps
        || STALLED_HINT.is_match(line(hint))
        || (end + 1..hint).any(|i| STALLED.is_match(line(i)));
    let confirms = stalled || CONFIRM_HINT.is_match(line(hint));
    if CLOSE_HINT.is_match(line(hint)) || (!confirms && !CANCEL_HINT.is_match(line(hint))) {
        return None;
    }
    let mut start = lines[..end]
        .iter()
        .rposition(|line| is_blank(line.as_ref()))
        .map_or(0, |i| i + 1);
    let mut marks = (start..=end).filter_map(|i| marked_column(line(i)).map(|column| (i, column)));
    let (marked, column) = marks.next()?;
    if marks.next().is_some() {
        return None;
    }
    // Claude's own prompt is marked in the first column.
    if !confirms && indent(line(marked)) == 0 {
        return None;
    }
    let top = start;
    while start < marked && indent(line(start)) < column {
        start += 1;
    }
    let rule = if start > top {
        None
    } else {
        rule_over_question(lines, start)
    };
    let asked = rule.is_some() || (start > top && line(start - 1).trim_end().ends_with('?'));
    if start > top && !asked {
        return None;
    }
    let mut body = rule.map_or_else(Vec::new, |rule| panel_over(lines, rule));
    body.extend(read_body(lines, start, false));
    let says_so = || {
        let label: String = line(marked).chars().skip(column).collect();
        (hint < last
            || input::AMEND_HINT.is_match(line(hint))
            || input::AMENDED.is_match(label.trim()))
            && body.iter().any(|row| row.ends_with('?'))
    };
    let asked_above = !confirms && !asked;
    if asked_above && !says_so() {
        return None;
    }
    let mut options: Vec<AgentDialogOption> = Vec::new();
    let mut above = "";
    for line in (start..=end).map(line) {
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
            if option.description.is_empty() {
                option.description = text.to_string();
            } else {
                join_wrapped(&mut option.description, above, line, cols);
            }
        } else if let Some(option) = option.filter(|o| {
            mark.is_none() && o.description.is_empty() && carries_on(above, line, cols, false)
        }) {
            join_wrapped(&mut option.label, above, line, cols);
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
                selected: mark.is_some(),
                ..Default::default()
            });
        }
        above = line;
    }
    if options.len() < 2 {
        return None;
    }
    in_columns(&mut options);
    for option in &mut options {
        option.label = KEY_HINT.replace(&option.label, "").into_owned();
        option.typed = TYPED.is_match(&option.label);
    }
    let titled = confirms && !asked;
    let (question, details, more) = if titled {
        split_titled(&body, cols)
    } else {
        options = input::with_inputs(options, &[], &lines[hint..=hint], false, false);
        if asked_above {
            // There a gutter holds why it needs approval, not the question.
            for row in &mut body {
                *row = GUTTER.replace(row, "").into_owned();
            }
        }
        split_body(&body, cols)
    };
    let remarks = if titled {
        Vec::new()
    } else {
        read_remarks(lines, start, cols)
    };
    Some(AgentDialog {
        question,
        details,
        more,
        remarks,
        options,
        unnumbered: true,
        stalled,
        ..Default::default()
    })
}

/// The rule right over a question that has a blank row between it and the options at
/// `start`.
fn rule_over_question<S: AsRef<str>>(lines: &[S], start: usize) -> Option<usize> {
    let end = start.checked_sub(2)?;
    if !lines[end].as_ref().trim_end().ends_with('?') {
        return None;
    }
    let ruled = |line: &S| SOLID_RULE.is_match(line.as_ref());
    lines[..end]
        .iter()
        .rposition(|line| is_blank(line.as_ref()) || ruled(line))
        .filter(|&at| ruled(&lines[at]))
}

/// What the panel that asks under `rule` says over it, from its top edge: whose plan it
/// is, and the plan.
fn panel_over<S: AsRef<str>>(lines: &[S], rule: usize) -> Vec<String> {
    let edge = lines[..rule]
        .iter()
        .rposition(|line| PANEL_EDGE.is_match(line.as_ref()));
    let rows = edge.map_or(&[][..], |edge| &lines[edge + 1..=rule]);
    rows.iter()
        .map(AsRef::as_ref)
        .map(|line| match ANY_RULE.is_match(line) {
            true => String::new(),
            false => line.trim_end().to_string(),
        })
        .collect()
}

/// A list of boxes over the row that goes on with the ones ticked.
fn read_ticks<S: AsRef<str>>(lines: &[S], hint: usize, cols: usize) -> Option<AgentDialog> {
    if !TICK_HINT.is_match(lines[hint].as_ref()) {
        return None;
    }
    let end = last_filled(&lines[..hint])?;
    if BOX.is_match(lines[end].as_ref()) {
        return None;
    }
    let go = GO_ROW.captures(lines[end].as_ref())?;
    let last = last_filled(&lines[..end])?;
    let first = lines[..=last]
        .iter()
        .rposition(|line| !BOX.is_match(line.as_ref()))
        .map_or(0, |i| i + 1);
    let options: Vec<AgentDialogOption> = lines[first..=last]
        .iter()
        .filter_map(|line| BOX.captures(line.as_ref()))
        .enumerate()
        .map(|(i, row)| AgentDialogOption {
            key: (i + 1).to_string(),
            label: row[3].to_string(),
            selected: row.get(1).is_some(),
            checked: Some(&row[2] != " "),
            ..Default::default()
        })
        .collect();
    let submit = AgentDialogOption {
        key: SUBMIT_KEY.into(),
        label: go[2].to_string(),
        selected: go.get(1).is_some(),
        ..Default::default()
    };
    if options.is_empty()
        || options
            .iter()
            .chain([&submit])
            .filter(|o| o.selected)
            .count()
            != 1
    {
        return None;
    }
    let (question, details, more) = split_titled(&read_body(lines, first, false), cols);
    Some(AgentDialog {
        question,
        details,
        more,
        options,
        submit: Some(submit),
        unnumbered: true,
        ..Default::default()
    })
}

fn press(key: &str) -> &'static str {
    match key.to_lowercase().as_str() {
        "enter" => "\r",
        "esc" => "\x1b",
        _ => input::SHIFT_TAB,
    }
}

/// A notice right under its rule, answered with the keys its hint names: "enter
/// to stay in auto mode · shift+tab to leave for accept edits mode".
fn read_notice<S: AsRef<str>>(lines: &[S], hint: usize, cols: usize) -> Option<AgentDialog> {
    let rows = lines[..hint]
        .iter()
        .rev()
        .take(MAX_HINT_LINES)
        .take_while(|line| !is_blank(line.as_ref()))
        .count();
    let start = hint - rows;
    let says: Vec<&str> = lines[start..=hint]
        .iter()
        .map(|line| line.as_ref().trim())
        .collect();
    let says = says.join(" ");
    let options = says
        .split(" · ")
        .enumerate()
        .map(|(i, part)| {
            let key = KEY_ACTION.captures(part)?;
            let press = press(&key[1]);
            Some(AgentDialogOption {
                key: (i + 1).to_string(),
                label: capitalized(&key[2]),
                selected: press == "\r",
                press: Some(press.into()),
                ..Default::default()
            })
        })
        .collect::<Option<Vec<_>>>()?;
    if !options
        .iter()
        .any(|o| o.press.as_deref() == Some(input::SHIFT_TAB))
    {
        return None;
    }
    let rule = lines[..start]
        .iter()
        .rposition(|line| SOLID_RULE.is_match(line.as_ref()))?;
    let body = read_body(lines, start, false);
    let title = body.iter().find(|row| !row.is_empty())?;
    if lines.get(rule + 1)?.as_ref().trim_end() != title {
        return None;
    }
    let (question, details, more) = split_titled(&body, cols);
    Some(AgentDialog {
        question,
        details,
        more,
        options,
        notice: true,
        ..Default::default()
    })
}

/// What picks `option`: the arrow keys from the highlighted one, then Space to
/// tick a box, nothing more for a text box, or Enter.
pub(super) fn answer_keys(dialog: &AgentDialog, option: &AgentDialogOption) -> String {
    let mut arrows = input::arrows_to(dialog, option).unwrap_or_default();
    if arrows.is_empty() && dialog.stalled {
        let first = dialog.options.first().is_some_and(|o| o.key == option.key);
        arrows = if first {
            [input::DOWN, input::UP].concat()
        } else {
            [input::UP, input::DOWN].concat()
        };
    }
    if option.input {
        arrows
    } else {
        arrows + if option.checked.is_some() { " " } else { "\r" }
    }
}
