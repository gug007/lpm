use super::screen_tail;

fn rows(rows: &[&str]) -> Vec<String> {
    rows.iter().map(|row| row.to_string()).collect()
}

#[test]
fn keeps_the_last_rows_that_hold_words_without_their_shared_indent() {
    let rule = "─".repeat(40);
    let screen = rows(&[
        &rule,
        " Sign in",
        "",
        " Your session expired.",
        " ❯ 1. Open the browser",
        "   2. Paste a code",
        "",
    ]);
    assert_eq!(
        screen_tail(&screen),
        [
            "Sign in",
            "Your session expired.",
            "❯ 1. Open the browser",
            "  2. Paste a code"
        ]
    );
}

#[test]
fn drops_the_box_drawn_around_a_question_and_keeps_its_words() {
    let screen = rows(&[
        "╭──────────╮",
        "│ Continue? │",
        "│ Press Enter │",
        "╰──────────╯",
    ]);
    assert_eq!(screen_tail(&screen), ["Continue?", "Press Enter"]);
}

#[test]
fn keeps_only_the_last_eight() {
    let screen: Vec<String> = (1..=12).map(|i| format!("line {i}")).collect();
    assert_eq!(screen_tail(&screen), screen[4..]);
}

#[test]
fn shows_nothing_when_the_agents_own_input_box_waits_at_the_bottom() {
    let rule = "─".repeat(40);
    let screen = rows(&[
        "⏺ Done. Want me to push it?",
        "",
        &rule,
        "❯ ",
        &rule,
        "  ? for shortcuts",
    ]);
    assert!(screen_tail(&screen).is_empty());
}

#[test]
fn shows_nothing_for_a_blank_screen() {
    assert!(screen_tail(&rows(&["", "   ", ""])).is_empty());
}

#[test]
fn keeps_only_opencodes_question_without_its_sidebar() {
    let screen = rows(&[
        "     Build · Big Pickle",
        "                                                                  ⬖ Getting started",
        "  ┃",
        "  ┃  △ Permission required                                        use other models, including",
        "  ┃                                                               Claude, GPT, Gemini etc",
        "  ┃  $ rm -rf dist",
        "  ┃           && npm run build",
        "  ┃",
        "  ┃   Allow once   Always allow   Reject          ctrl+f fullscreen  ⇆ select  enter confirm",
        "  ┃                                                               /repo:main",
        "",
    ]);
    assert_eq!(
        screen_tail(&screen),
        [
            "△ Permission required",
            "$ rm -rf dist",
            "         && npm run build",
            " Allow once   Always allow   Reject"
        ]
    );
}
