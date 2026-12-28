// The cases of src/agentDialogAuto.test.ts, and of a question's lines in
// src/agentDialogAsk.test.ts.
use super::approval_fixtures::*;
use super::tests::labels;
use super::*;

const COLS: usize = 128;
const UP: &str = "\x1b[A";
const DOWN: &str = "\x1b[B";
const UNCHECKED: &str =
    "Auto mode can't check actions in this session, so this one needs your approval";

fn read(lines: &[&str]) -> AgentDialog {
    parse(lines, COLS).expect("a dialog")
}

fn about(dialog: &AgentDialog) -> Vec<&str> {
    dialog
        .details
        .iter()
        .chain(&dialog.more)
        .map(String::as_str)
        .collect()
}

#[test]
fn a_page_to_fetch_is_asked_right_over_the_answers_that_enter_confirms() {
    let dialog = read(CLAUDE_AUTO_FETCH);
    assert_eq!(
        dialog.question,
        "Do you want to allow Claude to fetch this content?"
    );
    assert!(about(&dialog).contains(&"url: https://example.com/prices"));
    assert_eq!(dialog.remarks, [UNCHECKED]);
    assert_eq!(
        labels(&dialog),
        ["No, and tell Claude what to do differently", "Yes"]
    );
    assert!(dialog.options.iter().all(|o| !o.typed));
    assert_eq!(answer_keys(&dialog, &dialog.options[0]), "\r");
    assert_eq!(
        answer_keys(&dialog, &dialog.options[1]),
        format!("{DOWN}\r")
    );
}

#[test]
fn a_workflow_is_asked_at_the_top_over_a_hint_of_two_rows() {
    let dialog = read(CLAUDE_AUTO_WORKFLOW);
    assert_eq!(dialog.question, "Run a dynamic workflow?");
    assert!(about(&dialog).contains(&UNCHECKED));
    let rows: Vec<_> = dialog
        .options
        .iter()
        .map(|o| (o.label.as_str(), o.selected, o.amends))
        .collect();
    assert_eq!(
        rows,
        [
            ("No", true, true),
            ("Yes, run it", false, true),
            ("View raw script", false, false)
        ]
    );
    assert_eq!(
        answer_keys(&dialog, &dialog.options[2]),
        format!("{DOWN}{DOWN}\r")
    );
    assert_eq!(
        input_writes(&dialog, &dialog.options[1], "be quick", false),
        [DOWN, "\t", "\x1b[200~be quick\x1b[201~", "\r"]
    );
}

#[test]
fn a_workflow_is_what_is_asked_not_why_it_needs_approval_beside_a_gutter() {
    let rows: Vec<&str> = CLAUDE_AUTO_WORKFLOW
        .iter()
        .flat_map(|row| match row.trim() == UNCHECKED {
            true => vec![
                "  │ Auto mode can't check actions in this session, so this one needs your",
                "  │ approval",
            ],
            false => vec![*row],
        })
        .collect();
    let dialog = read(&rows);
    assert_eq!(dialog.question, "Run a dynamic workflow?");
    assert!(dialog.more.iter().any(|row| row == "approval"));
}

#[test]
fn a_workflow_is_still_one_with_its_script_shown() {
    let rows: Vec<String> = CLAUDE_AUTO_WORKFLOW
        .iter()
        .map(|row| {
            row.replace("  ❯ No", "    No")
                .replace("    View raw script", "  ❯ View workflow summary")
                .replace("tab to amend · ", "")
        })
        .collect();
    let dialog = parse(&rows, COLS).expect("a dialog");
    assert_eq!(dialog.question, "Run a dynamic workflow?");
    assert_eq!(
        labels(&dialog),
        ["No", "Yes, run it", "View workflow summary"]
    );
    assert_eq!(answer_keys(&dialog, &dialog.options[1]), format!("{UP}\r"));
}

#[test]
fn a_workflow_is_still_one_with_the_box_of_its_answer_open() {
    let rows: Vec<String> = CLAUDE_AUTO_WORKFLOW
        .iter()
        .map(|line| {
            line.replace("  ❯ No", "    No")
                .replace(
                    "    Yes, run it",
                    "  ❯ Yes, and tell Claude what to do next",
                )
                .replace("tab to amend · ", "")
        })
        .collect();
    let dialog = parse(&rows, COLS).unwrap();
    let yes = &dialog.options[1];
    assert_eq!(
        (yes.input, yes.text.as_deref(), yes.selected),
        (true, Some(""), true)
    );
    assert_eq!(answer_keys(&dialog, &dialog.options[0]), format!("{UP}\r"));
}

#[test]
fn a_command_taller_than_the_screen_is_approved_too() {
    let dialog = read(CLAUDE_AUTO_TALL);
    assert_eq!(dialog.question, "Do you want to proceed?");
    assert_eq!(dialog.remarks, [UNCHECKED]);
    assert_eq!(labels(&dialog), ["No", "Yes"]);
    assert!(dialog.options.iter().all(|o| o.amends));
}

#[test]
fn a_list_in_a_commands_output_asks_nothing() {
    let list = [" Which one?", "", " ❯ one", "   two", "", " esc to cancel"];
    assert_eq!(parse(&list, COLS), None);
    let files = [
        " Files:",
        " ❯ one",
        "   two",
        "",
        " enter to confirm · esc to cancel",
    ];
    assert_eq!(parse(&files, COLS), None);
}

#[test]
fn a_question_keeps_the_lines_of_a_list_and_of_code() {
    let question = read(CLAUDE_ASK_LINES).question;
    assert_eq!(
        question.lines().collect::<Vec<_>>(),
        [
            "I looked at how the totals are worked out, and there are a few things that do not add up, so here is the part of the code that I think is wrong and what I would do about it:",
            "```js",
            "function total(cart) {",
            "  for (const line of cart) {",
            "    sum += line.price;",
            "  }",
            "  return sum;",
            "}",
            "```",
            "1. Round once, at the very end, so that the price on the page always matches the price on the receipt and the card",
            "2. Leave it",
            "Which one do you want?",
        ]
    );
}
