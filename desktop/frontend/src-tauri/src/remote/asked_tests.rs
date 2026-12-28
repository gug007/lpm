use super::*;

/// Two sub-agents' commands, as Claude Code 2.1.358 shows them one after the other.
fn command(place: &str, what: &str, command: &str, marker: [&str; 2], width: usize) -> Asked {
    let solid = "─".repeat(width);
    let dashed = "╌".repeat(width);
    let pad = width - 14;
    let rows = [
        solid,
        format!(" Bash command{place:>pad$}"),
        format!(" {what}"),
        dashed.clone(),
        format!(" {command}"),
        dashed,
        " Do you want to proceed?".into(),
        format!(" {} 1. Yes", marker[0]),
        format!(" {} 2. No", marker[1]),
        " esc to cancel · tab to amend".into(),
    ];
    Asked::of(&agent_dialog::parse(&rows, width).expect("a command to approve"))
}

const ON_YES: [&str; 2] = ["❯", " "];

#[test]
fn the_next_question_is_another_though_it_reads_alike() {
    let first = command(
        "1 of 2",
        "Clean the build output",
        "npm run clean",
        ON_YES,
        80,
    );
    let second = command("", "Install what is missing", "npm install", ON_YES, 80);
    assert!(second.another(&first));
    let same_again = command("", "Clean the build output", "npm run clean", ON_YES, 80);
    let third = command(
        "2 of 3",
        "Clean the build output",
        "npm run clean",
        ON_YES,
        80,
    );
    assert!(
        !same_again.another(&first),
        "the last of them has no number"
    );
    assert!(
        third.another(&same_again),
        "asked again, further down the line"
    );
}

#[test]
fn the_same_question_drawn_otherwise_is_no_other() {
    let what = "Clean the build output before the storefront is built once more";
    let shown = command("", what, "npm run clean", ON_YES, 80);
    assert!(!command("", what, "npm run clean", [" ", "❯"], 80).another(&shown));
    assert!(!command("", what, "npm run clean", ON_YES, 110).another(&shown));
}
