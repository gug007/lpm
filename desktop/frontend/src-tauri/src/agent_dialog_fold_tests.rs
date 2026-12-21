// A dialog taller than the screen, as Claude Code 2.1.353 draws it (2026-12-21).
// The twin of src/agentDialogFold.test.ts.
use super::{answer_keys, drops_answers, parse, AgentDialog};

const COLS: usize = 80;

fn rule() -> String {
    "─".repeat(COLS)
}

fn folded_ask() -> Vec<String> {
    let findings = (1..=33).map(|i| format!("  │ {i}. Finding {i} about the checkout."));
    let rest = [
        "  │",
        "  │ Which parts should I fix?",
        "  ❯ 1. [✔] Payment",
        "           It loses orders",
        "    2. [ ] Cart",
        "           Slow on phones",
        "    3. [ ] Type something else",
        "       Submit",
        " ↑ 6 more lines",
        "  ↑/↓ to navigate · space to toggle · esc to cancel",
    ];
    findings.chain(rest.map(String::from)).collect()
}

fn read(lines: &[String]) -> AgentDialog {
    parse(lines, COLS).expect("a dialog")
}

#[test]
fn a_folded_question_says_so_and_can_still_be_submitted() {
    let dialog = read(&folded_ask());
    assert_eq!(dialog.folded, 6);
    assert!(dialog.question.starts_with("1. Finding 1 about"));
    let labels: Vec<&str> = dialog.options.iter().map(|o| o.label.as_str()).collect();
    assert_eq!(labels, ["Payment", "Cart", "Type something."]);
    assert_eq!(dialog.options[0].checked, Some(true));
    let submit = dialog.submit.clone().expect("a way on");
    assert_eq!(answer_keys(&dialog, &submit), "\t\r");
}

#[test]
fn it_reads_from_its_first_line_once_drawn_whole() {
    let mut rows = vec![
        "⏺ Reading the checkout.".to_string(),
        String::new(),
        rule(),
        "  Ask · Audit".into(),
        String::new(),
        "  │ I went through the whole checkout:".into(),
        "  │".into(),
    ];
    rows.extend(folded_ask().into_iter().filter(|r| !r.contains("↑ 6")));
    let dialog = read(&rows);
    assert_eq!(dialog.folded, 0);
    assert_eq!(dialog.question.lines().count(), 35);
    assert!(dialog
        .question
        .starts_with("I went through the whole checkout:"));
}

#[test]
fn a_sub_agents_file_shows_every_line_and_whose_it_is() {
    let dashes = "╌".repeat(COLS);
    let mut rows = vec![
        rule(),
        " Create file · from the general-purpose agent".into(),
        " src/prices.js".into(),
        dashes.clone(),
    ];
    rows.extend((1..=70).map(|i| format!("  {i:2} export const item{i} = {i};")));
    rows.push(dashes);
    rows.extend(
        [
            " Do you want to create prices.js?",
            " ❯ 1. Yes",
            "   2. No",
            "",
            " tab to amend · esc to cancel",
        ]
        .map(String::from),
    );
    let dialog = read(&rows);
    assert_eq!(
        dialog.details[0],
        "Create file · from the general-purpose agent"
    );
    assert_eq!(dialog.details[2], "1 export const item1 = 1;");
    assert_eq!(dialog.details.len() + dialog.more.len(), 72);
}

#[test]
fn a_dialog_with_nothing_over_it_keeps_to_its_last_rows() {
    let mut rows: Vec<String> = (1..=60)
        .map(|i| format!("  Line {i} of what the agent said."))
        .collect();
    rows.extend(["", "  Run the tests?", "  › 1. Yes", "    2. No"].map(String::from));
    let dialog = read(&rows);
    assert_eq!(dialog.details.len() + dialog.more.len(), 23);
}

fn asked(labels: &[&str]) -> AgentDialog {
    let mut rows = vec![
        rule(),
        "  Ask · Pick".into(),
        String::new(),
        "  Which one?".into(),
    ];
    for (i, label) in labels.iter().enumerate() {
        let marker = if i == 0 { "❯" } else { " " };
        rows.push(format!("  {marker} {}. {label}", i + 1));
        rows.push("       What it means".into());
    }
    rows.push(format!("    {}. Type something else", labels.len() + 1));
    rows.push(String::new());
    rows.push("  ↑/↓ to navigate · enter to select · esc to cancel".into());
    read(&rows)
}

#[test]
fn an_answer_keeps_its_own_ending_and_start() {
    let dialog = asked(&["Close (Esc)", "Close (Q)", "Close ✔", "[x] Both"]);
    let labels: Vec<&str> = dialog.options.iter().map(|o| o.label.as_str()).collect();
    assert_eq!(
        labels,
        [
            "Close (Esc)",
            "Close (Q)",
            "Close ✔",
            "[x] Both",
            "Type something."
        ]
    );
    assert!(dialog
        .options
        .iter()
        .all(|o| o.checked.is_none() && !o.chosen));
}

#[test]
fn only_the_last_is_a_text_box_whatever_the_answers_are_called() {
    let dialog = asked(&["Type something", "Chat about this"]);
    let kinds: Vec<_> = dialog.options.iter().map(|o| (o.input, o.chat)).collect();
    assert_eq!(kinds, [(false, false), (false, false), (true, false)]);
    assert_eq!(answer_keys(&dialog, &dialog.options[0]), "1");
}

#[test]
fn only_a_forms_cancel_drops_its_answers() {
    let rows = |last: &str| {
        [
            &rule(),
            "  Ask  Color ✔   Size ✔   Submit",
            "",
            "  Color:  Mint",
            "  Size:   Large",
            "",
            "  ❯ 1. Submit answers",
            last,
            "",
            "  ↑/↓ to navigate · ←/→ to switch · enter to select · esc to cancel",
        ]
        .map(String::from)
        .to_vec()
    };
    let review = read(&rows("    2. Cancel"));
    assert!(!drops_answers(&review, "1") && drops_answers(&review, "2"));
    let asked = asked(&["Keep", "Cancel"]);
    assert!(!drops_answers(&asked, "2"));
}

#[test]
fn a_first_answer_called_submit_answers_leaves_the_question_alone() {
    let dialog = asked(&["Submit answers", "Cancel"]);
    assert_eq!(dialog.question, "Which one?");
    let labels: Vec<&str> = dialog.options.iter().map(|o| o.label.as_str()).collect();
    assert_eq!(labels, ["Submit answers", "Cancel", "Type something."]);
    assert!(dialog.options[2].input);
}
