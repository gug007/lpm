// An agent CLI's choice dialog — a permission prompt, an approval, a question
// form, computer use asking for an app — read off the bottom of its terminal
// screen, so a phone can show it and answer it with no lpm window open. The twin of src/agentDialog.ts, which the
// desktop sidebar reads from its own xterm: keep the two in step. A form of
// several questions adds tabs, a preview and a note (agent_dialog_form.rs), and
// Claude Code's questions and plans a text box to answer in
// (agent_dialog_input.rs).
#[cfg(test)]
use crate::termgrid::Grid;
#[cfg(test)]
use crate::termvt::Parser;
use regex::Regex;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::sync::LazyLock;

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct AgentDialogOption {
    /// The key that picks it: its number.
    pub key: String,
    pub label: String,
    pub description: String,
    /// Highlighted: what Enter picks, and the option a preview shows.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub selected: bool,
    /// Picking it doesn't answer: a text box, or "Chat about this".
    pub typed: bool,
    /// In a pick-many question, whether its box is ticked: its key toggles it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub checked: Option<bool>,
    /// In a form, the answer already given to this question.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub chosen: bool,
    /// A text box: the answer is what's written in it (`input_writes`).
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub input: bool,
    /// What the box holds now, written in the terminal ("" for nothing).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    /// Shift+Tab sends the box's text with a yes: a plan approved with feedback.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub approves: bool,
    /// "Chat about this": ends the question, to talk it over in a message.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub chat: bool,
    /// Tab opens a text box on it, to answer with words for the agent: a yes
    /// with what to do next, a no with what to do instead (`input_writes`).
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub amends: bool,
    /// Drawn without a number beside a preview, or with a box that may be open on
    /// it and would take one as text: only the arrow keys reach it, or leave it.
    #[serde(skip)]
    pub unnumbered: bool,
    /// The key that answers with it, of a notice that only names its keys.
    #[serde(skip)]
    pub press: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct AgentDialog {
    pub question: String,
    /// What the dialog is about — the command, the file, the reason — top first.
    pub details: Vec<String>,
    /// The rest of what it is about, past `details`, for a reader with room for
    /// it: an MCP tool's description under its name, say.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub more: Vec<String>,
    /// What Claude says about the call under its last dashed rule, above the
    /// question (a command's warning, an MCP tool's description), for a card
    /// that shows the call itself in place of `details`.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub remarks: Vec<String>,
    /// Which of the prompts waiting it is, when there are several: "1 of 3".
    #[serde(skip_serializing_if = "Option::is_none")]
    pub place: Option<String>,
    pub options: Vec<AgentDialogOption>,
    /// Claude Code draws a preview beside the options: a number only moves to
    /// its option, and Enter answers.
    #[serde(skip)]
    pub previews: bool,
    /// A pick-many question's way on, its "Submit" or "Next" row, taken with Tab.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub submit: Option<AgentDialogOption>,
    /// Drawn without numbers: each option's key is its place, and the arrow
    /// keys move the marker there before Enter.
    #[serde(skip)]
    pub unnumbered: bool,
    /// A form's tabs: its questions, then Submit.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tabs: Option<Vec<AgentDialogTab>>,
    /// The preview beside the options, the highlighted option's: its rows.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub preview: Option<Vec<String>>,
    /// The note a preview's question takes with its answer ("" for none yet).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    /// What the agent has to say before it goes on, rather than a question about
    /// a call it waits on.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub notice: bool,
    /// Asked beside the agent's input box, which still takes messages
    /// (agent_dialog_sandbox.rs).
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub aside: bool,
    /// An MCP server's form, in place of options: `question` is its message.
    #[serde(rename = "mcpForm", skip_serializing_if = "Option::is_none")]
    pub mcp_form: Option<McpForm>,
    /// How many rows of its top Claude folded away, as the screen can't hold it
    /// whole (remote/chat_size.rs makes room). 0 for none.
    #[serde(skip_serializing_if = "is_zero")]
    pub folded: u16,
}

fn is_zero(n: &u16) -> bool {
    *n == 0
}

pub use draft::{above_draft, PUT_AWAY};
pub use fold::folded_rows;
#[cfg(test)]
pub use form::read_screen;
pub use form::{dialog_grid, form_writes, read_grid, AgentDialogTab, FormAction};
pub use input::{input_writes, off_chat_row, off_own_answer};
pub use mcp::{McpForm, McpFormAction, McpFormField};
pub use mcp_keys::{plain_text, writes as mcp_form_writes};
pub use sandbox::read_sandbox_ask;
pub use ticks::still_answers;

/// The key a pick-many question's `submit` types.
pub const SUBMIT_KEY: &str = "\t";

fn re(pattern: &str) -> Regex {
    Regex::new(pattern).expect("agent dialog pattern")
}

static OPTION: LazyLock<Regex> =
    LazyLock::new(|| re(r"^(\s*)([❯›>▶]\s*)?(\d{1,2})\.\s+(\S.*?)\s*$"));
// A panel's top edge (▔) also starts a dialog: what Claude Code asks on resuming one.
static SOLID_RULE: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*[─━═▔]{20,}\s*$"));
static ANY_RULE: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*[─━═╌┄┈┅╍-]{8,}\s*$"));
static TRANSCRIPT_LINE: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*[•⏺✔✓✗✻✶▸]\s"));
static TYPED: LazyLock<Regex> =
    LazyLock::new(|| re(r"(?i)^(?:type something\.?|chat about this)$"));
static KEY_HINT: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)\s\((?:[a-z]|esc|shift\+tab|tab)\)$"));
// A pick-many question's box before each label: "[ ] Red", "[✔] Green".
static CHECKBOX: LazyLock<Regex> = LazyLock::new(|| re(r"^\[(.)\]\s+"));
static SUBMIT_ROW: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*([❯›>▶]\s*)?(Submit|Next)\s*$"));
// A preview's box, drawn beside the options from option 1's row down.
static PREVIEW_TOP: LazyLock<Regex> = LazyLock::new(|| re(r"\s┌─+┐\s*$"));
static PREVIEW_BOTTOM: LazyLock<Regex> = LazyLock::new(|| re(r"\s└─+┘\s*$"));
static PREVIEW_EDGE: LazyLock<Regex> = LazyLock::new(|| re(r"\s+[┌│└].*$"));
// Claude draws a question longer than one row beside a │ gutter, with a lone │
// between its paragraphs.
static GUTTER: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*│ ?"));
static TIP: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)^\s*Tip:"));
// The row an agent takes messages on, in the first column: the text box of a
// dialog (Codex's notes) has the marker too, indented like the options.
static PROMPT_ROW: LazyLock<Regex> = LazyLock::new(|| re(r"^[❯›](?:\s|$)"));
// The keys a panel of Codex's says it takes, on its last rows.
static PANEL_KEYS: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)\b(?:enter|esc)\b.* to\b"));
static INDENTED: LazyLock<Regex> = LazyLock::new(|| re(r"^\s{2,}\S"));
// The rule a named session's name is drawn in, under the dialog's hint.
pub(crate) static NAMED_RULE: LazyLock<Regex> =
    LazyLock::new(|| re(r"^\s*[─━]{2,} \S.*? [─━]+\s*$"));
// An answer that says no: the agent then waits to hear what to do instead.
static REFUSAL: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)^(?:no|deny)\b"));
// Claude Code's and Codex's yes that also stops the question coming back:
// "Yes, and don't ask again for …", "Yes, and always allow access to …",
// "Yes, allow all edits during this session".
static ALWAYS: LazyLock<Regex> =
    LazyLock::new(|| re(r"(?i)^yes,\s+(?:and\s+)?(don['’]t ask again|always allow|allow all)\b"));
// Under the "Ask" tabs the last option is the text box, whose text wraps over
// as many rows as it needs, down to this hint.
static ASK_HINT: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*↑/↓ to navigate · "));
static SUBMIT_ANSWERS: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)^submit answers$"));
static CANCEL: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)^cancel$"));

const MAX_FOOTER_LINES: usize = 3;
const MAX_BOX_LINES: usize = 20;
const MAX_DETAILS: usize = 3;

fn is_blank(line: &str) -> bool {
    line.trim().is_empty()
}

fn last_option_row<S: AsRef<str>>(lines: &[S]) -> Option<usize> {
    let hint = lines
        .iter()
        .map(AsRef::as_ref)
        .rfind(|line| !is_blank(line));
    let most = if hint.is_some_and(|hint| ASK_HINT.is_match(hint)) {
        MAX_BOX_LINES
    } else {
        MAX_FOOTER_LINES
    };
    let mut footer = 0;
    for (i, line) in lines.iter().enumerate().rev() {
        let line = line.as_ref();
        if OPTION.is_match(line) && !describes(lines, i) {
            return Some(i);
        }
        // A numbered message the user just sent reads like options, but has the
        // prompt below it.
        if PROMPT_ROW.is_match(line) {
            return None;
        }
        if !is_blank(line) && !ANY_RULE.is_match(line) {
            footer += 1;
            if footer > most {
                return None;
            }
        }
    }
    None
}

// The column an option's number starts in, past its indent and the highlight.
fn number_column(m: &regex::Captures) -> usize {
    m[1].chars().count() + m.get(2).map_or(0, |marker| marker.as_str().chars().count())
}

/// `line` as an option row whose number sits in `column`, the options' own: a
/// description that starts "2. " is indented past the number of the option it
/// describes. A number a digit wider may sit a column to the left.
fn option_at(line: &str, column: usize) -> Option<regex::Captures<'_>> {
    OPTION
        .captures(line)
        .filter(|m| number_column(m) <= column + 1)
}

/// Whether the numbered row `i` is the description of the option above it,
/// over the rows that option's label and description wrap onto.
fn describes<S: AsRef<str>>(lines: &[S], i: usize) -> bool {
    for line in lines[..i].iter().rev().map(AsRef::as_ref) {
        if is_blank(line) {
            return false;
        }
        if let Some(m) = OPTION.captures(line) {
            return option_at(lines[i].as_ref(), number_column(&m)).is_none();
        }
        if !INDENTED.is_match(line) {
            return false;
        }
    }
    false
}

fn option_number(line: &str, column: usize) -> Option<u32> {
    option_at(line, column)?.get(3)?.as_str().parse().ok()
}

/// The row of option 1, walking up from the last option through the rows
/// between them: descriptions, wrapped labels, rules and blank lines.
fn first_option_row<S: AsRef<str>>(lines: &[S], last: usize) -> Option<usize> {
    let m = OPTION.captures(lines[last].as_ref())?;
    let column = number_column(&m);
    let mut expected: u32 = m[3].parse().ok()?;
    for i in (0..=last).rev() {
        let line = lines[i].as_ref();
        if let Some(number) = option_number(line, column) {
            if number != expected {
                return None;
            }
            if expected == 1 {
                return Some(i);
            }
            expected = expected.checked_sub(1)?;
        } else if !is_blank(line)
            && !ANY_RULE.is_match(line)
            && !INDENTED.is_match(line)
            && !SUBMIT_ROW.is_match(line)
        {
            return None;
        }
    }
    None
}

fn read_options<S: AsRef<str>>(
    lines: &[S],
    first: usize,
    last: usize,
    cols: usize,
    ask: bool,
    answered: bool,
) -> (Vec<AgentDialogOption>, Option<AgentDialogOption>) {
    let mut options: Vec<AgentDialogOption> = Vec::new();
    let mut ruled = Vec::new();
    let mut rule = false;
    let mut submit = None;
    let mut above = "";
    let below = lines[last + 1..].iter();
    let rest = below
        .take_while(|line| ask && !is_blank(line.as_ref()))
        .count();
    let column = OPTION
        .captures(lines[first].as_ref())
        .map_or(0, |m| number_column(&m));
    for line in &lines[first..=last + rest] {
        let line = line.as_ref();
        if let Some(m) = option_at(line, column) {
            options.push(AgentDialogOption {
                key: m[3].to_string(),
                label: m[4].to_string(),
                description: String::new(),
                selected: m.get(2).is_some(),
                ..Default::default()
            });
            ruled.push(std::mem::take(&mut rule));
            above = line;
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
        if let Some(row) = SUBMIT_ROW.captures(line) {
            if CHECKBOX.is_match(&option.label) {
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
        } else if wrap::carries_on(above, line, cols, ask) {
            wrap::join_wrapped(&mut option.label, above, line, cols);
        } else {
            option.description = line.trim().to_string();
        }
        above = line;
    }
    // The agent's own words can end like a key hint or a tick, or start like a box:
    // those are Claude's only where it draws them.
    let boxes = !ask || options.iter().all(|o| CHECKBOX.is_match(&o.label));
    for option in &mut options {
        let hinted = if ask {
            option.label.clone()
        } else {
            KEY_HINT.replace(&option.label, "").into_owned()
        };
        let (label, chosen) = if answered {
            form::chosen_label(&hinted)
        } else {
            (hinted, false)
        };
        option.chosen = chosen;
        let boxed = CHECKBOX
            .captures(&label)
            .filter(|_| boxes)
            .map(|m| (&m[1] != " ", m[0].len()));
        option.checked = boxed.map(|(checked, _)| checked);
        option.label = boxed.map_or(label.clone(), |(_, len)| label[len..].to_string());
    }
    let options = input::with_inputs(options, &ruled, &lines[last + 1..], ask);
    (options, submit)
}

/// Whether a dialog whose tabs are folded away is one of the "Ask" questions.
fn ask_hinted<S: AsRef<str>>(lines: &[S]) -> bool {
    let mut said = lines.iter().map(AsRef::as_ref);
    said.rfind(|line| !is_blank(line))
        .is_some_and(|hint| ASK_HINT.is_match(hint))
}

/// Whether the numbered rows are a list typed in the agent's own message box,
/// which marks its first row as a dialog does its highlighted option: Claude's
/// sits right under the box's rule, where a dialog says something first, and
/// Codex's has none of a panel's keys under it.
fn typed_in_box<S: AsRef<str>>(lines: &[S], first: usize, last: usize) -> bool {
    let row = lines[first].as_ref();
    if !PROMPT_ROW.is_match(row) {
        return false;
    }
    if row.starts_with('›') {
        let mut under = lines[last + 1..].iter();
        return !under.any(|line| PANEL_KEYS.is_match(line.as_ref()));
    }
    let above = first.checked_sub(1).map_or("", |at| lines[at].as_ref());
    SOLID_RULE.is_match(above) || NAMED_RULE.is_match(above)
}

fn read_dialog<S: AsRef<str>>(lines: &[S], cols: usize, folded: bool) -> Option<AgentDialog> {
    let last = last_option_row(lines)?;
    let first = first_option_row(lines, last)?;
    if typed_in_box(lines, first, last) {
        return None;
    }
    let row = form::tabs_row(lines, first);
    let ask = row
        .as_deref()
        .map_or_else(|| folded && ask_hinted(lines), form::is_ask);
    let tabs = row.as_deref().map(form::read_tabs);
    // Of a form's questions, only one already answered has its answer ticked.
    let answered = !ask
        || tabs
            .as_ref()
            .is_none_or(|tabs| tabs.iter().rev().skip(1).any(|tab| tab.done));
    // The review ends at Cancel; a question whose first answer reads the same ends
    // at the box for one's own.
    let labelled = |row: usize, label: &Regex| {
        OPTION
            .captures(lines[row].as_ref())
            .is_some_and(|m| label.is_match(&m[4]))
    };
    let submits = ask && labelled(first, &SUBMIT_ANSWERS) && labelled(last, &CANCEL);
    let (options, submit) = read_options(lines, first, last, cols, ask && !submits, answered);
    let options: Vec<AgentDialogOption> = options
        .into_iter()
        .filter(|option| option.key.chars().count() == 1)
        .collect();
    let selected = options.iter().any(|option| option.selected)
        || submit.as_ref().is_some_and(|submit| submit.selected);
    if options.len() < 2 || !selected {
        return None;
    }
    let body = read_body(lines, first, folded);
    let tabs = tabs.filter(|tabs| tabs.len() > 1);
    let review = if submits {
        Some(form::read_ask_review(&body))
    } else {
        tabs.as_ref().and_then(|_| form::read_review(&body))
    };
    let tabs = match (tabs, &review) {
        (Some(mut tabs), Some(_)) => {
            let last = tabs.len() - 1;
            tabs.iter_mut()
                .enumerate()
                .for_each(|(i, tab)| tab.current = i == last);
            Some(tabs)
        }
        (tabs, _) => tabs,
    };
    let (question, details, more) = match review {
        Some((question, details)) => (question, details, Vec::new()),
        None if ask => split_asked(&body, cols),
        None => split_body(&body, cols),
    };
    let place = if ask { None } else { place_in_line(&body) };
    let remarks = if ask || tabs.is_some() {
        Vec::new()
    } else {
        read_remarks(lines, first, cols)
    };
    Some(AgentDialog {
        question,
        details,
        more,
        remarks,
        place,
        options,
        submit,
        tabs,
        ..Default::default()
    })
}

/// The dialog at the bottom of `lines` (the screen's rows, top first), or None
/// when the screen ends in anything else. `cols` is the screen's width.
pub fn parse<S: AsRef<str>>(lines: &[S], cols: usize) -> Option<AgentDialog> {
    match draft::asked_over_draft(lines) {
        Some(rows) => parse_drawn(&rows, cols),
        None => parse_drawn(lines, cols),
    }
}

fn parse_drawn<S: AsRef<str>>(lines: &[S], cols: usize) -> Option<AgentDialog> {
    let end = lines
        .iter()
        .rposition(|line| !is_blank(line.as_ref()))
        .filter(|&at| NAMED_RULE.is_match(lines[at].as_ref()))
        .unwrap_or(lines.len());
    let (rows, folded) = fold::cut_fold(&lines[..end]);
    let dialog = parse_rows(&rows, cols, folded > 0)?;
    Some(AgentDialog { folded, ..dialog })
}

fn parse_rows<S: AsRef<str>>(lines: &[S], cols: usize, folded: bool) -> Option<AgentDialog> {
    if let Some(chat) = input::cut_chat_row(lines) {
        if let Some(dialog) = read_numbered(&chat.rows, cols, folded) {
            return Some(input::with_chat_row(dialog, chat.selected));
        }
    }
    read_numbered(lines, cols, folded).or_else(|| unnumbered::read(lines, cols))
}

fn read_numbered<S: AsRef<str>>(lines: &[S], cols: usize, folded: bool) -> Option<AgentDialog> {
    let beside = form::without_preview(lines)
        .and_then(|cut| read_dialog(&cut.rows, cols, folded).map(|dialog| (dialog, cut)));
    match beside {
        Some((dialog, cut)) => Some(AgentDialog {
            previews: true,
            preview: Some(cut.preview),
            note: cut.note,
            ..dialog
        }),
        None => read_dialog(lines, cols, folded),
    }
}

/// Whether picking `option` says no to what the agent asked.
pub fn refuses(option: &AgentDialogOption) -> bool {
    REFUSAL.is_match(&option.label)
}

/// Whether picking the option `key` drops the answers already given instead of
/// sending them: Cancel on a form's last step, or "Chat about this".
pub fn drops_answers(dialog: &AgentDialog, key: &str) -> bool {
    let tabs = dialog.tabs.iter().flatten();
    let review = tabs.last().is_some_and(|tab| tab.current);
    let mut options = dialog.options.iter();
    options
        .find(|option| option.key == key)
        .is_some_and(|o| o.chat || (review && o.label.eq_ignore_ascii_case("cancel")))
}

/// Whether picking `option` says yes and asks not to be asked this again.
pub fn always_allows(option: &AgentDialogOption) -> bool {
    !option.typed && ALWAYS.is_match(&option.label)
}

/// Such a yes as a button names it: "Don't ask again for `npm test`
/// commands", without the "Yes, and" a button doesn't need.
pub fn always_label(option: &AgentDialogOption) -> String {
    let start = ALWAYS
        .captures(&option.label)
        .and_then(|c| c.get(1))
        .map_or(0, |m| m.start());
    crate::agentapprove::capitalized(&option.label[start..])
}

/// What to type to pick `option` of `dialog`, as `dialog` shows on screen now:
/// without numbers, the arrow keys from the highlighted option to it, and Enter
/// — as also where a number can't pick, from a text box or to a row drawn
/// without one (`input::arrow_answer`). On a question of its own Tab only moves
/// the highlight to Submit, which Enter then presses; on a form of several it
/// goes straight on to the next question, where Enter would answer that one.
pub fn answer_keys(dialog: &AgentDialog, option: &AgentDialogOption) -> String {
    if let Some(press) = &option.press {
        press.clone()
    } else if dialog.unnumbered {
        unnumbered::answer_keys(dialog, option)
    } else if let Some(keys) = input::arrow_answer(dialog, option) {
        keys
    } else if (dialog.previews && !option.typed)
        || (option.key == SUBMIT_KEY && !several_questions(dialog))
    {
        format!("{}\r", option.key)
    } else {
        option.key.clone()
    }
}

/// A form's tabs are its questions, then Submit; a question of its own has
/// none, or its one beside Submit.
fn several_questions(dialog: &AgentDialog) -> bool {
    dialog.tabs.as_ref().is_some_and(|tabs| tabs.len() > 2)
}

/// Names a dialog by its question and choices, as `sameDialog` compares them:
/// the cursor moving between options leaves it unchanged, a box ticked doesn't.
pub fn fingerprint(dialog: &AgentDialog) -> String {
    let mut text = format!("{}\0{}", dialog.question, dialog.details.join("\n"));
    for line in &dialog.more {
        text.push('\n');
        text.push_str(line);
    }
    if let Some(form) = &dialog.mcp_form {
        text.push_str(&mcp::fingerprint(form));
    }
    for option in &dialog.options {
        text.push('\0');
        text.push_str(&option.key);
        text.push('\u{1}');
        text.push_str(&option.label);
        if let Some(checked) = option.checked {
            text.push(if checked { '\u{2}' } else { '\u{3}' });
        }
    }
    if let Some(submit) = &dialog.submit {
        text.push('\0');
        text.push_str(&submit.label);
    }
    for tab in dialog.tabs.iter().flatten() {
        text.push('\u{4}');
        text.push(if tab.done { '+' } else { '-' });
        if tab.current {
            text.push('*');
        }
        text.push_str(&tab.label);
    }
    hex::encode(&Sha256::digest(text.as_bytes())[..8])
}

/// The rows a screen of `cols` × `rows` shows once `output` is drawn on it.
#[cfg(test)]
pub fn screen_rows(output: &str, cols: u16, rows: u16) -> Vec<String> {
    let mut grid = Grid::new(cols.into(), rows.into());
    Parser::default().feed(output.as_bytes(), &mut grid);
    grid.screen_rows()
}

/// `screen_rows`, with what is drawn faint left blank: an agent's input box as
/// typed, without the suggestion Claude shows faint in it.
#[cfg(test)]
pub fn typed_screen_rows(output: &str, cols: u16, rows: u16) -> Vec<String> {
    let mut grid = Grid::new(cols.into(), rows.into());
    grid.track_faint();
    Parser::default().feed(output.as_bytes(), &mut grid);
    grid.screen_rows()
}

#[path = "agent_dialog_unnumbered.rs"]
mod unnumbered;

#[path = "agent_dialog_body.rs"]
mod body;

#[path = "agent_dialog_input.rs"]
mod input;
use body::{join_rows, place_in_line, read_body, read_remarks, says_nothing, split_asked, split_body};

#[path = "agent_dialog_draft.rs"]
mod draft;

#[path = "agent_dialog_fold.rs"]
mod fold;

#[path = "agent_dialog_ticks.rs"]
mod ticks;

#[path = "agent_dialog_wrap.rs"]
mod wrap;

#[path = "agent_dialog_sandbox.rs"]
mod sandbox;

#[path = "agent_dialog_form.rs"]
mod form;

#[path = "agent_dialog_mcp.rs"]
mod mcp;

#[path = "agent_dialog_mcp_keys.rs"]
mod mcp_keys;

#[cfg(test)]
#[path = "agent_dialog_fixtures.rs"]
mod fixtures;

#[cfg(test)]
#[path = "agent_dialog_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "agent_dialog_unnumbered_tests.rs"]
mod unnumbered_tests;

#[cfg(test)]
#[path = "agent_dialog_ticks_tests.rs"]
mod ticks_tests;

#[cfg(test)]
#[path = "agent_dialog_form_tests.rs"]
mod form_tests;

#[cfg(test)]
#[path = "agent_dialog_ask_tests.rs"]
mod ask_tests;

#[cfg(test)]
#[path = "agent_dialog_fold_tests.rs"]
mod fold_tests;

#[cfg(test)]
#[path = "agent_dialog_input_tests.rs"]
mod input_tests;

#[cfg(test)]
#[path = "agent_dialog_titles_tests.rs"]
mod titles_tests;

#[cfg(test)]
#[path = "agent_dialog_remarks_tests.rs"]
mod remarks_tests;

#[cfg(test)]
#[path = "agent_dialog_place_tests.rs"]
mod place_tests;

#[cfg(test)]
#[path = "agent_dialog_mcp_tests.rs"]
mod mcp_tests;

#[cfg(test)]
#[path = "agent_dialog_mcp_lower_tests.rs"]
mod mcp_lower_tests;

#[cfg(test)]
#[path = "agent_dialog_mcp_long_tests.rs"]
mod mcp_long_tests;

#[cfg(test)]
#[path = "agent_dialog_unnumbered_fixtures.rs"]
mod unnumbered_fixtures;

#[cfg(test)]
#[path = "agent_dialog_auto_tests.rs"]
mod auto_tests;

#[cfg(test)]
#[path = "agent_dialog_approval_fixtures.rs"]
mod approval_fixtures;

#[cfg(test)]
#[path = "agent_dialog_approval_tests.rs"]
mod approval_tests;

#[cfg(test)]
#[path = "agent_dialog_wrap_tests.rs"]
mod wrap_tests;

#[cfg(test)]
#[path = "agent_dialog_sandbox_tests.rs"]
mod sandbox_tests;

#[cfg(test)]
#[path = "agent_dialog_draft_tests.rs"]
mod draft_tests;

#[cfg(test)]
#[path = "agent_dialog_codex_tests.rs"]
mod codex_tests;
