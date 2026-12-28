// The cases of src/agentDialogUnnumbered.test.ts.
use super::tests::labels;
use super::unnumbered_fixtures::*;
use super::*;

const UP: &str = "\x1b[A";
const DOWN: &str = "\x1b[B";

fn read(lines: &[&str]) -> AgentDialog {
    parse(lines, 80).expect("a dialog")
}

#[test]
fn the_new_mcp_servers_of_a_project_are_a_list_to_tick_over_the_row_that_goes_on() {
    let dialog = read(CLAUDE_NEW_MCP_SERVERS);
    assert_eq!(dialog.question, "2 new MCP servers found in this project");
    assert_eq!(dialog.details[0], "Select any you wish to enable.");
    let ticks: Vec<_> = dialog
        .options
        .iter()
        .map(|o| (o.label.as_str(), o.checked, o.selected))
        .collect();
    assert_eq!(
        ticks,
        [
            ("inventory", Some(true), true),
            ("payments", Some(true), false)
        ]
    );
    let submit = dialog.submit.as_ref().unwrap();
    assert_eq!(
        (submit.label.as_str(), submit.selected),
        ("Enable selected", false)
    );
    assert_eq!(answer_keys(&dialog, &dialog.options[0]), " ");
    assert_eq!(answer_keys(&dialog, &dialog.options[1]), format!("{DOWN} "));
    assert_eq!(answer_keys(&dialog, submit), format!("{DOWN}{DOWN}\r"));

    let rows: Vec<String> = CLAUDE_NEW_MCP_SERVERS
        .iter()
        .map(|line| {
            line.replace("❯ [✔] inventory", "  [ ] inventory")
                .replace("       Enable selected", "  ❯    Enable selected")
        })
        .collect();
    let on_go = parse(&rows, 80).unwrap();
    assert_eq!(on_go.options[0].checked, Some(false));
    assert_eq!(answer_keys(&on_go, &on_go.options[0]), format!("{UP}{UP} "));
    assert_eq!(answer_keys(&on_go, on_go.submit.as_ref().unwrap()), "\r");
}

#[test]
fn auto_modes_notice_puts_the_keys_of_its_hint_as_answers() {
    let dialog = read(CLAUDE_AUTO_MODE_NOTICE);
    assert!(dialog.notice);
    assert_eq!(
        dialog.question,
        "Auto mode can't check actions in this session"
    );
    assert_eq!(dialog.details.len() + dialog.more.len(), 4);
    assert_eq!(
        dialog.details[1],
        "You can stay in auto mode and approve each action that needs the check yourself."
    );
    assert_eq!(
        labels(&dialog),
        [
            "Stay in auto mode",
            "Leave for accept edits mode and stop",
            "Cancel"
        ]
    );
    let keys: Vec<String> = dialog
        .options
        .iter()
        .map(|o| answer_keys(&dialog, o))
        .collect();
    assert_eq!(keys, ["\r", "\x1b[Z", "\x1b"]);
    let json = serde_json::to_value(&dialog).unwrap();
    assert_eq!(json["notice"], true);
    assert_eq!(json["options"][1].get("press"), None);
}

#[test]
fn what_auto_mode_couldnt_check_is_approved_or_not_the_no_first() {
    let dialog = read(CLAUDE_AUTO_MODE_APPROVAL);
    assert_eq!(dialog.question, "Do you want to proceed?");
    assert!(dialog.details.iter().any(|d| d == "npm run dev"));
    let rows: Vec<_> = dialog
        .options
        .iter()
        .map(|o| (o.label.as_str(), o.selected, o.amends))
        .collect();
    assert_eq!(rows, [("No", true, true), ("Yes", false, true)]);
    let [no, yes] = &dialog.options[..] else {
        panic!()
    };
    assert_eq!(answer_keys(&dialog, no), "\r");
    assert_eq!(answer_keys(&dialog, yes), format!("{DOWN}\r"));
    assert_eq!(
        input_writes(&dialog, yes, "be quick", false),
        [DOWN, "\t", "\x1b[200~be quick\x1b[201~", "\r"]
    );
}

#[test]
fn the_box_tab_opened_on_its_answer_is_written_in() {
    let dialog = read(CLAUDE_AUTO_MODE_APPROVAL_BOX);
    let yes = &dialog.options[1];
    assert_eq!(
        (yes.input, yes.text.as_deref(), yes.selected),
        (true, Some(""), true)
    );
    assert_eq!(answer_keys(&dialog, &dialog.options[0]), format!("{UP}\r"));

    let rows: Vec<String> = CLAUDE_AUTO_MODE_APPROVAL_BOX
        .iter()
        .map(|line| {
            line.replace("   No", " ❯ No, and tell Claude what to do differently")
                .replace(" ❯ Yes, and tell Claude what to do next", "   Yes")
        })
        .collect();
    assert!(parse(&rows, 80).unwrap().options[0].input);
}

#[test]
fn neither_claudes_own_prompt_nor_a_commands_output_is_an_answer() {
    let prompt = [
        "Do you want to proceed?",
        "❯ No",
        "  Yes",
        "",
        "esc to cancel",
    ];
    assert_eq!(parse(&prompt, 80), None);
    let output = [" Files:", " ❯ one", "   two", "", " esc to cancel"];
    assert_eq!(parse(&output, 80), None);
}

#[test]
fn a_question_under_its_tabs_leaves_out_where_the_plan_goes_and_needs_no_question_mark() {
    let planning = read(CLAUDE_PLANNING_QUESTION);
    assert_eq!(planning.question, "Which database should the API use?");
    assert!(planning.details.is_empty());
    assert_eq!(planning.options.len(), 4);
    let statement = read(CLAUDE_STATEMENT_QUESTION);
    assert_eq!(statement.question, "Pick the colour for the new button");
    assert!(statement.details.is_empty());
}
