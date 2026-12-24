// The cases of src/agentDialogCodex.test.ts.
use super::tests::labels;
use super::*;

const PUBLISH: &[&str] = &[
    "• Three products. Now the publish step.",
    "",
    "    ▸ Running npm publish --access public --tag next",
    "",
    "",
    "  Would you like to run the following command?",
    "",
    "  Environment: local",
    "",
    "  Reason: Publish the storefront package?",
    "",
    "  $ npm publish --access public --tag next",
    "",
    "",
    "› 1. Yes, proceed (y)",
    "  2. Yes, and don't ask again for commands that start with `npm publish --access",
    "     public --tag next` (p)",
    "  3. No, and tell Codex what to do differently (esc)",
    "",
    "  Press enter to confirm or esc to cancel",
];

const TOUCH: &[&str] = &[
    "› ask to write",
    "",
    "",
    "    ▸ Running touch approved.txt",
    "",
    "",
    "  Would you like to run the following command?",
    "",
    "  Environment: local",
    "",
    "  Reason: Create approved.txt for the release?",
    "",
    "  $ touch approved.txt",
    "",
    "",
    "› 1. Yes, proceed (y)",
    "  2. Yes, and don't ask again for commands that start with `touch approved.txt`",
    "     (p)",
    "  3. No, and tell Codex what to do differently (esc)",
    "",
    "  Press enter to confirm or esc to cancel",
];

const LONG_WORD: &[&str] = &[
    "  Would you like to run the following command?",
    "",
    "› 1. Yes, proceed (y)",
    "  2. Yes, always run /work/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "     aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "  3. No, and tell Codex what to do differently (esc)",
    "",
    "  Press enter to confirm or esc to cancel",
];

fn read(lines: &[&str]) -> AgentDialog {
    parse(lines, 80).expect("a dialog")
}

#[test]
fn the_row_of_the_running_command_is_no_part_of_the_question() {
    for screen in [PUBLISH, TOUCH] {
        let dialog = read(screen);
        assert_eq!(
            dialog.question,
            "Would you like to run the following command?"
        );
        assert_eq!(dialog.details[0], "Environment: local");
    }
}

#[test]
fn a_label_keeps_the_space_it_was_broken_at() {
    assert_eq!(
        labels(&read(PUBLISH))[1],
        "Yes, and don't ask again for commands that start with `npm publish --access public --tag next`"
    );
    assert_eq!(
        labels(&read(TOUCH))[1],
        "Yes, and don't ask again for commands that start with `touch approved.txt`"
    );
}

#[test]
fn a_word_cut_in_two_is_put_back_together() {
    let label = format!("Yes, always run /work/{}", "a".repeat(90));
    assert_eq!(labels(&read(LONG_WORD))[1], label);
}
