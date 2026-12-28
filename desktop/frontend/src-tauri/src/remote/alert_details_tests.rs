use super::*;
use crate::agent_dialog;

/// Claude Code 2.1.358 asking to run five commands at once.
fn five_commands() -> AgentDialog {
    let solid = "─".repeat(80);
    let dashed = "╌".repeat(80);
    let rows = [
        solid.as_str(),
        " Bash command",
        " Build and check the storefront",
        "",
        dashed.as_str(),
        " │ npm run build",
        " │ npm run lint",
        " │ npm test",
        " │ npm run clean -- --everything",
        " │ npm run deploy -- --production",
        dashed.as_str(),
        "",
        " Rule Bash(npm run deploy*) from project local settings says to ask.",
        " /permissions to update rules",
        "",
        " Do you want to proceed?",
        " ❯ 1. Yes",
        "   2. Yes, and don't ask again for npm run * and npm test * commands in",
        "      /Users/me/Projects/storefront",
        "   3. No",
        "",
        " tab to amend · esc to cancel",
    ];
    agent_dialog::parse(&rows, 80).unwrap()
}

#[test]
fn a_longer_command_says_how_much_of_it_is_missing() {
    let dialog = five_commands();
    let shown = of(&dialog);
    let (last, lines) = shown.split_last().unwrap();
    assert_eq!(lines, dialog.details);
    assert!(
        !lines.iter().any(|l| l.contains("--production")),
        "{lines:?}"
    );
    let missing = dialog.more.len() + usize::from(dialog.folded);
    assert!(missing > 1);
    assert_eq!(*last, format!("… {missing} more lines"));
}

#[test]
fn what_is_whole_says_nothing_more() {
    let dialog = AgentDialog {
        details: vec!["Bash command".into(), "npm test".into()],
        ..Default::default()
    };
    assert_eq!(of(&dialog), ["Bash command", "npm test"]);
    let one_left = AgentDialog {
        more: vec!["npm run lint".into()],
        ..dialog
    };
    assert_eq!(of(&one_left), ["Bash command", "npm test", "… 1 more line"]);
}

#[test]
fn a_line_left_out_is_counted_with_the_others() {
    let lines = |lines: &[&str]| lines.iter().map(|l| json!(l)).collect::<Vec<_>>();
    let mut details = lines(&["Bash command", "npm test", "… 3 more lines"]);
    assert!(leave_out_one(&mut details));
    assert_eq!(details, lines(&["Bash command", "… 4 more lines"]));
    assert!(leave_out_one(&mut details));
    assert_eq!(details, lines(&["… 5 more lines"]));
    assert!(!leave_out_one(&mut details));
    assert_eq!(details, lines(&["… 5 more lines"]));

    let mut whole = lines(&["npm test"]);
    assert!(leave_out_one(&mut whole));
    assert_eq!(whole, lines(&["… 1 more line"]));
    assert!(!leave_out_one(&mut Vec::new()));
}
