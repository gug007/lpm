// The cases of src/agentDialog.test.ts, so both readers agree on the same screens.
use super::fixtures::*;
use super::*;

pub(super) const COLS: usize = 100;

pub(super) fn option(
    key: &str,
    label: &str,
    description: &str,
    selected: bool,
    typed: bool,
) -> AgentDialogOption {
    AgentDialogOption {
        key: key.into(),
        label: label.into(),
        description: description.into(),
        selected,
        typed,
        ..Default::default()
    }
}

pub(super) fn labels(dialog: &AgentDialog) -> Vec<&str> {
    dialog.options.iter().map(|o| o.label.as_str()).collect()
}

#[test]
fn reads_claude_codes_bash_prompt_with_a_wrapped_label() {
    assert_eq!(
        parse(CLAUDE_BASH, COLS),
        Some(AgentDialog {
            question: "Do you want to proceed?".into(),
            details: vec![
                "Bash command".into(),
                "Write test string to out.txt".into(),
                "echo lpm-dialog-test > out.txt".into(),
            ],
            options: vec![
                AgentDialogOption { amends: true, ..option("1", "Yes", "", true, false) },
                option(
                    "2",
                    "Yes, and always allow access to /Users/dev/projects/acme-platform/services/billing-api/handlerbilling-api/handlers/stripe/webhooks/v2/inbound from this project",
                    "",
                    false,
                    false,
                ),
                option(
                    "3",
                    "Yes, and switch to auto mode · auto mode handles these prompts for you",
                    "",
                    false,
                    false,
                ),
                AgentDialogOption { amends: true, ..option("4", "No", "", false, false) },
            ],
            previews: false,
            submit: None,
            unnumbered: false,
            ..Default::default()
        })
    );
}

#[test]
fn reads_claude_codes_file_prompt_and_drops_the_key_hint() {
    let dialog = parse(CLAUDE_WRITE, COLS).unwrap();
    assert_eq!(dialog.question, "Do you want to create notes.md?");
    assert_eq!(dialog.details, ["Create file", "notes.md", "1 hello"]);
    assert_eq!(
        labels(&dialog),
        [
            "Yes",
            "Yes, and switch to accept edits (auto-approve file edits and common file commands) for this session",
            "No",
        ]
    );
}

#[test]
fn reads_a_question_form_with_descriptions_apart_from_labels() {
    let dialog = parse(CLAUDE_ASK, COLS).unwrap();
    assert_eq!(dialog.question, "Which color do you prefer?");
    assert!(dialog.details.is_empty());
    assert_eq!(
        dialog.options,
        [
            option("1", "Red", "Choose red", true, false),
            option("2", "Green", "Choose green", false, false),
            option("3", "Blue", "Choose blue", false, false),
            AgentDialogOption {
                input: true,
                text: Some(String::new()),
                ..option("4", "Type something.", "", false, true)
            },
            AgentDialogOption {
                chat: true,
                ..option("5", "Chat about this", "", false, true)
            },
        ]
    );
}

#[test]
fn reads_a_question_wrapped_beside_a_gutter_as_one_question() {
    let dialog = parse(CLAUDE_ASK_LONG, 70).unwrap();
    assert_eq!(
        dialog.question,
        "To ship the latest lpm Link Android code, the build needs the Play upload keystore (plus its 4 passwords in ~/.gradle/gradle.properties) and app/google-services.json from Firebase. Neither is on this Mac. The Oct 17 build was signed with them somewhere else. How do you want to get them?"
    );
    assert!(dialog.details.is_empty());
    assert_eq!(
        labels(&dialog),
        [
            "I'll put them back",
            "Reset the upload key",
            "Built on another computer",
            "Type something.",
            "Chat about this",
        ]
    );
}

#[test]
fn keeps_a_gutter_questions_paragraphs_apart() {
    let dialog = parse(CLAUDE_ASK_PARAGRAPHS, 70).unwrap();
    assert_eq!(
        dialog.question,
        "The staging deploy failed twice on the same migration step and the logs point at a lock held by the nightly backup job.\nWhich do you want me to try next?"
    );
    assert!(dialog.details.is_empty());
}

#[test]
fn joins_a_question_the_cli_wrapped_at_the_edge_without_a_gutter() {
    let lines = [
        "──────────────────────────────────────────────────",
        " Environment: local",
        "",
        " The migration holds a lock the nightly backup job",
        " needs. Do you want to stop the backup?",
        "",
        " ❯ 1. Yes",
        "   2. No",
    ];
    let dialog = parse(&lines, 50).unwrap();
    assert_eq!(
        dialog.question,
        "The migration holds a lock the nightly backup job needs. Do you want to stop the backup?"
    );
    assert_eq!(dialog.details, ["Environment: local"]);
}

#[test]
fn reads_codexs_command_approval() {
    assert_eq!(
        parse(CODEX_COMMAND, COLS),
        Some(AgentDialog {
            question: "Would you like to run the following command?".into(),
            details: vec![
                "Environment: local".into(),
                "Reason: Allow the exact requested command to write out.txt?".into(),
                "$ echo lpm-dialog-test > out.txt".into(),
            ],
            options: vec![
                option("1", "Yes, proceed", "", true, false),
                option(
                    "2",
                    "Yes, and don't ask again for commands that start with `echo lpm-dialog-test > out.txt`",
                    "",
                    false,
                    false,
                ),
                option("3", "No, and tell Codex what to do differently", "", false, false),
            ],
            previews: false,
            submit: None,
            unnumbered: false,
            ..Default::default()
        })
    );
}

#[test]
fn reads_options_with_a_preview_beside_them() {
    let dialog = parse(CLAUDE_ASK_PREVIEW, COLS).unwrap();
    assert_eq!(
        dialog.question,
        "Your screenshots did not reach me, so I cannot see how it should look. At the default 260px sidebar there is only room for More or for two full-size count badges. Which version do you mean?"
    );
    assert!(dialog.details.is_empty());
    assert!(dialog.previews);
    assert_eq!(
        dialog.options,
        vec![
            option("1", "More only", "", true, false),
            option("2", "Two full badges", "", false, false),
            option("3", "Compact badges", "", false, false),
            AgentDialogOption {
                chat: true,
                unnumbered: true,
                ..option("4", "Chat about this", "", false, true)
            },
        ]
    );
}

#[test]
fn reads_a_pick_many_questions_boxes_and_submit_row() {
    let dialog = parse(CLAUDE_ASK_MANY, COLS).unwrap();
    assert_eq!(dialog.question, "Which colors do you like?");
    assert!(!dialog.previews);
    assert_eq!(
        labels(&dialog),
        ["Red", "Green", "Blue", "Type something", "Chat about this"]
    );
    let checked: Vec<_> = dialog.options.iter().map(|o| o.checked).collect();
    assert_eq!(
        checked,
        [Some(false), Some(true), Some(false), Some(false), None]
    );
    assert!(dialog.options[3].typed);
    assert_eq!(dialog.options[3].description, "");
    let submit = dialog.submit.unwrap();
    assert_eq!(
        (submit.key.as_str(), submit.label.as_str(), submit.selected),
        (SUBMIT_KEY, "Submit", false)
    );
}

#[test]
fn reads_a_pick_many_question_with_the_cursor_on_next() {
    let dialog = parse(CLAUDE_ASK_MANY_NEXT, COLS).unwrap();
    assert!(dialog.options.iter().all(|o| !o.selected));
    let submit = dialog.submit.unwrap();
    assert_eq!((submit.label.as_str(), submit.selected), ("Next", true));
}

#[test]
fn types_the_number_enter_beside_a_preview_and_tab_and_enter_for_submit() {
    let plain = parse(CLAUDE_ASK, COLS).unwrap();
    assert_eq!(answer_keys(&plain, &plain.options[1]), "2");
    let preview = parse(CLAUDE_ASK_PREVIEW, COLS).unwrap();
    assert_eq!(answer_keys(&preview, &preview.options[1]), "2\r");
    let many = parse(CLAUDE_ASK_MANY, COLS).unwrap();
    assert_eq!(answer_keys(&many, &many.options[0]), "1");
    assert_eq!(answer_keys(&many, many.submit.as_ref().unwrap()), "\t\r");
}

#[test]
fn a_ticked_box_changes_the_fingerprint() {
    let ticked = parse(CLAUDE_ASK_MANY, COLS).unwrap();
    let clear: Vec<String> = CLAUDE_ASK_MANY
        .iter()
        .map(|row| row.replace("[✔]", "[ ]"))
        .collect();
    assert_ne!(
        fingerprint(&ticked),
        fingerprint(&parse(&clear, COLS).unwrap())
    );
}

#[test]
fn finds_nothing_once_the_dialog_is_answered() {
    let rule = "─".repeat(100);
    let answered = [
        "⏺ Bash(echo lpm-dialog-test > out.txt)",
        "  ⎿  (No output)",
        "",
        rule.as_str(),
        "❯ ",
        rule.as_str(),
        "  ⏸ manual mode on · ? for shortcuts",
    ];
    assert_eq!(parse(&answered, COLS), None);
}

#[test]
fn ignores_a_numbered_list_in_the_agents_reply() {
    let rule = "─".repeat(100);
    let reply = [
        "⏺ Two ways to do it:",
        "  1. Add an index",
        "  2. Cache the query",
        "",
        "✻ Brewed for 7s",
        rule.as_str(),
        "❯ ",
        rule.as_str(),
    ];
    assert_eq!(parse(&reply, COLS), None);
}

#[test]
fn ignores_a_numbered_message_the_user_just_sent() {
    let rule = "─".repeat(100);
    let sent = [
        "❯ 1. Fix the login test",
        "  2. Fix the logout test",
        "",
        "✽ Mulling…",
        "",
        rule.as_str(),
        "❯ ",
        rule.as_str(),
        "  ⏵⏵ auto mode on (shift+tab to cycle) · esc to interrupt",
    ];
    assert_eq!(parse(&sent, COLS), None);
}

#[test]
fn ignores_a_numbered_list_typed_in_claudes_own_box() {
    let rule = "─".repeat(100);
    let named = format!("{} Cart rounding ──", "─".repeat(80));
    for over in [&rule, &named] {
        let typed = [
            "✻ Worked for 0s · done 2:43 AM",
            "",
            over,
            "❯ 1. Fix the rounding",
            "  2. Add a test for it",
            &rule,
            "  ⏵⏵ accept edits on (shift+tab to cycle)",
        ];
        assert!(parse(&typed, COLS).is_none());
    }
}

#[test]
fn ignores_a_numbered_list_typed_in_codexs_own_box() {
    let typed = [
        "• The cart and the server agree.",
        "",
        "",
        "› 1. Fix the rounding",
        "  2. Add a test for it",
        "",
        "  GPT-6.3 Astra medium · ~/storefront · say hi",
    ];
    assert!(parse(&typed, COLS).is_none());
}

#[test]
fn reads_codexs_question_form_with_its_notes_open() {
    let dialog = parse(CODEX_NOTES, COLS).unwrap();
    assert_eq!(dialog.question, "Which color do you prefer?");
    assert_eq!(dialog.options.len(), 3);
}

#[test]
fn ignores_options_that_skip_a_number_or_sit_far_above_the_bottom() {
    assert_eq!(parse(&["Pick one?", "❯ 1. Yes", "  3. No"], COLS), None);
    assert_eq!(
        parse(
            &["Pick one?", "❯ 1. Yes", "  2. No", "a", "b", "c", "d"],
            COLS
        ),
        None
    );
}

#[test]
fn fingerprint_follows_the_question_and_choices_not_the_cursor() {
    let bash = parse(CLAUDE_BASH, COLS).unwrap();
    assert_eq!(
        fingerprint(&bash),
        fingerprint(&parse(CLAUDE_BASH, COLS).unwrap())
    );
    assert_ne!(
        fingerprint(&bash),
        fingerprint(&parse(CLAUDE_WRITE, COLS).unwrap())
    );

    let mut moved = bash.clone();
    moved.options[0].selected = false;
    moved.options[1].selected = true;
    assert_eq!(fingerprint(&bash), fingerprint(&moved));
}

#[test]
fn reads_the_dialog_off_a_replayed_screen() {
    let mut output = String::new();
    for i in 0..40 {
        output.push_str(&format!("⏺ earlier line {i}\r\n"));
    }
    output.push_str(&"─".repeat(60));
    output.push_str("\r\n Bash command\r\n   npm run build\r\n Do you want to proceed?\r\n");
    output.push_str(" ❯ 1. Yes\r\n   2. No\r\n\r\n Esc to cancel");
    let rows = screen_rows(&output, 60, 24);
    assert_eq!(rows.len(), 24);
    let dialog = parse(&rows, 60).unwrap();
    assert_eq!(dialog.question, "Do you want to proceed?");
    assert_eq!(dialog.details, ["Bash command", "npm run build"]);
    assert_eq!(labels(&dialog), ["Yes", "No"]);
}

#[test]
fn a_redrawn_dialog_replaces_the_one_under_it() {
    let mut output = String::from(" Pick one?\r\n ❯ 1. Red\r\n   2. Blue");
    output.push_str("\x1b[2A\r\x1b[J Pick a size?\r\n ❯ 1. Small\r\n   2. Large");
    let rows = screen_rows(&output, 40, 6);
    let dialog = parse(&rows, 40).unwrap();
    assert_eq!(dialog.question, "Pick a size?");
    assert_eq!(labels(&dialog), ["Small", "Large"]);
}

#[test]
fn an_option_numbered_zero_at_the_bottom_is_not_a_dialog() {
    assert_eq!(parse(&[" ❯ 1. Yes", "   0. foo"], COLS), None);
    assert_eq!(parse(&[" ❯ 1. Yes", "   00. foo"], COLS), None);
}
