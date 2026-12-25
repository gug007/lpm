// The cases of src/agentDialog.test.ts for dialogs drawn without numbers.
use super::fixtures::*;
use super::tests::{labels, option, COLS};
use super::*;

#[test]
fn reads_computer_uses_request_without_numbers_its_title_as_the_question() {
    assert_eq!(
        parse(CLAUDE_COMPUTER_USE, COLS),
        Some(AgentDialog {
            question: "Claude wants to use Calculator".into(),
            details: vec![
                "Switch lpm between its chat and terminal views and between projects while measuring CPU, to put numbers on each battery fix (Calculator is only brought forward to test lpm while unfocused).".into(),
                "◉ Calculator (full access)".into(),
                "4 other apps will be hidden while Claude works. With full access, Claude can change or delete files on your computer without asking first. This approval lasts up to 24 hours.".into(),
            ],
            options: vec![
                option("1", "Deny, and tell Claude what to do differently", "", true, false),
                option("2", "Allow for this session (1 app)", "", false, false),
            ],
            previews: false,
            submit: None,
            unnumbered: true,
            ..Default::default()
        })
    );
}

#[test]
fn paragraphs_beside_a_gutter_stay_apart_where_a_lone_gutter_is_between_them() {
    let rule = "─".repeat(80);
    let dialog = parse(
        &[
            rule.as_str(),
            "  Claude wants to use Calculator",
            "",
            "   │ Add up the invoices from March, and write the total down where the report",
            "   │ expects it.",
            "   │",
            "   │ Then close the window.",
            "",
            "   ❯ Deny, and tell Claude what to do differently (esc)",
            "     Allow for this session (1 app)",
            "",
            "  Enter to confirm · Esc to cancel",
        ],
        80,
    )
    .unwrap();
    assert_eq!(dialog.question, "Claude wants to use Calculator");
    assert_eq!(
        dialog.details,
        [
            "Add up the invoices from March, and write the total down where the report expects it.",
            "Then close the window.",
        ]
    );
}

#[test]
fn joins_an_unnumbered_option_wrapped_into_the_next_ones_column_not_a_long_one_above_it() {
    let dialog = parse(CLAUDE_COMPUTER_USE_NARROW, 50).unwrap();
    assert_eq!(dialog.question, "Claude wants to use these apps");
    assert_eq!(
        labels(&dialog),
        [
            "Deny, and tell Claude what to do differently",
            "Allow for this session (2 apps)"
        ]
    );
    let unwrapped = parse(CLAUDE_COMPUTER_USE, 60).unwrap();
    assert_eq!(
        labels(&unwrapped),
        [
            "Deny, and tell Claude what to do differently",
            "Allow for this session (1 app)"
        ]
    );
}

#[test]
fn reads_the_folder_trust_prompt_with_the_highlight_moved() {
    let moved: Vec<String> = CLAUDE_TRUST
        .iter()
        .map(|row| {
            row.replace(" ❯ No, exit", "   No, exit")
                .replace("   Yes, I trust", " ❯ Yes, I trust")
        })
        .collect();
    let dialog = parse(&moved, COLS).unwrap();
    assert_eq!(dialog.question, "Accessing workspace:");
    assert_eq!(dialog.details[0], "/Users/dev/projects/acme-platform");
    assert_eq!(labels(&dialog), ["No, exit", "Yes, I trust this folder"]);
    assert!(dialog.options[1].selected && !dialog.options[0].selected);
    assert_eq!(
        fingerprint(&dialog),
        fingerprint(&parse(CLAUDE_TRUST, COLS).unwrap())
    );
}

#[test]
fn reads_unnumbered_options_only_above_the_hint_that_enter_confirms() {
    let rows = |last: &'static str| vec!["Pick one", "", "  ❯ Stacked", "    Grid", "", last];
    assert_eq!(
        parse(&rows("  Enter to confirm · Esc to cancel"), COLS).map(|d| d.options.len()),
        Some(2)
    );
    assert_eq!(parse(&rows("  Esc to cancel"), COLS), None);
    assert_eq!(
        parse(&["  ❯ Stacked", "  Grid", "", "  Enter to confirm"], COLS),
        None
    );
    assert_eq!(
        parse(&["  ❯ Stacked", "", "  Enter to confirm"], COLS),
        None
    );
}

#[test]
fn tells_a_no_from_the_rest() {
    let dialog = parse(CLAUDE_COMPUTER_USE, COLS).unwrap();
    assert!(refuses(&dialog.options[0]));
    assert!(!refuses(&dialog.options[1]));
    assert!(refuses(&parse(CLAUDE_BASH, COLS).unwrap().options[3]));
    let later = option("1", "Not now, later", "", false, false);
    assert!(!refuses(&later));
}

#[test]
fn moves_the_highlight_with_the_arrow_keys_where_options_carry_no_numbers() {
    let dialog = parse(CLAUDE_COMPUTER_USE, COLS).unwrap();
    assert_eq!(answer_keys(&dialog, &dialog.options[1]), "\x1b[B\r");
    assert_eq!(answer_keys(&dialog, &dialog.options[0]), "\r");
    let mut moved = dialog.clone();
    for o in &mut moved.options {
        o.selected = !o.selected;
    }
    assert_eq!(answer_keys(&moved, &dialog.options[0]), "\x1b[A\r");
}

#[test]
fn reads_a_dialog_without_numbers_over_a_named_sessions_rule() {
    let mut lines = CLAUDE_TRUST.to_vec();
    let rule = format!("{} acme-setup ─", "─".repeat(80));
    lines.push(&rule);
    lines.push("");
    let dialog = parse(&lines, COLS).unwrap();
    assert_eq!(labels(&dialog), ["No, exit", "Yes, I trust this folder"]);
    assert!(dialog.unnumbered);
}

#[test]
fn reads_the_account_question_from_the_panel_edge_down_each_line_about_it_apart() {
    let dialog = parse(CLAUDE_OTHER_ACCOUNT, COLS).unwrap();
    assert_eq!(dialog.question, "This session belongs to another account");
    assert_eq!(
        dialog.details,
        ["Started as another account", "Logged in as dev@example.com"]
    );
    assert_eq!(
        labels(&dialog),
        [
            "Exit Claude Code",
            "Change login",
            "Copy to dev@example.com and continue"
        ]
    );
    assert!(dialog.unnumbered && dialog.options[0].selected);
    assert_eq!(answer_keys(&dialog, &dialog.options[2]), "\x1b[B\x1b[B\r");
}

#[test]
fn reads_the_copy_it_asks_to_confirm_its_reason_joined_from_the_rows_it_wraps() {
    let dialog = parse(CLAUDE_COPY_SESSION, COLS).unwrap();
    assert_eq!(dialog.question, "Copy this session to dev@example.com?");
    assert_eq!(
        dialog.details,
        ["Continuing this conversation in a new account shares its history, including the files that Claude read, with that account."]
    );
    assert_eq!(labels(&dialog), ["Continue", "Go Back"]);
    assert!(dialog.options[1].selected);
    assert_eq!(answer_keys(&dialog, &dialog.options[0]), "\x1b[A\r");
}
