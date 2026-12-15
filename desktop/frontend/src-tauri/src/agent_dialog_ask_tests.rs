use super::*;

// Captured from Claude Code 2.1.339 in an 80-column pane (2026-12-08), as
// src/agentDialogAsk.fixtures.ts holds them: keep the two in step.
const ASK_FIRST: &[&str] = &[
    "────────────────────────────────────────────────────────────────────────────────",
    "  Ask  Roast   Add-ons   Submit",
    "",
    "  Which roast?",
    "  ❯ 1. Light",
    "       Brighter, more acidic, fruit-forward flavour",
    "    2. Medium",
    "       Balanced sweetness and body",
    "    3. Dark",
    "       Bold, smoky, with caramel and bittersweet notes",
    "    4. Type something else",
    "",
    "  ↑/↓ to navigate · ←/→ to switch · Enter to select · Esc to cancel",
];

const ASK_MANY: &[&str] = &[
    "────────────────────────────────────────────────────────────────────────────────",
    "  Ask  Roast ✔   Add-ons ✔   Submit",
    "",
    "  Which add-ons?",
    "    1. [✔] Milk",
    "           Add milk to the cup",
    "    2. [ ] Sugar",
    "           Add sugar to the cup",
    "    3. [✔] oat",
    "  ❯    Next",
    "",
    "  ↑/↓ to navigate · Enter to confirm · Esc to cancel",
];

const ASK_REVIEW: &[&str] = &[
    "────────────────────────────────────────────────────────────────────────────────",
    "  Ask  Opening hours   Add-ons ✔   Submit",
    "",
    "  Opening hours:  Not answered",
    "  Add-ons:        Milk, oat",
    "",
    "  ❯ 1. Submit answers",
    "    2. Cancel",
    "",
    "  ↑/↓ to navigate · ←/→ to switch · Enter to select · Esc to cancel",
];

const ASK_ONE: &[&str] = &[
    "────────────────────────────────────────────────────────────────────────────────",
    "  Ask · Brew method",
    "",
    "  Which brew method should the cafe use for the morning rush?",
    "    1. Drip",
    "       Brews a large batch",
    "    2. Espresso",
    "       Made to order",
    "  ❯ 3. cold brew concentrate that we make the evening before and then dilute",
    "       in the morning for speed",
    "",
    "  ↑/↓ to navigate · Enter to submit · ctrl+g to edit in Vim · Esc to cancel",
];

fn read(lines: &[&str]) -> AgentDialog {
    parse(lines, 80).expect("a dialog")
}

fn tabs(dialog: &AgentDialog) -> Vec<(&str, bool, bool)> {
    let tabs = dialog.tabs.iter().flatten();
    tabs.map(|t| (t.label.as_str(), t.done, t.current))
        .collect()
}

#[test]
fn the_tabs_are_read_apart_from_the_question() {
    let dialog = read(ASK_FIRST);
    assert_eq!(dialog.question, "Which roast?");
    assert!(dialog.details.is_empty());
    assert_eq!(
        tabs(&dialog),
        [
            ("Roast", false, false),
            ("Add-ons", false, false),
            ("Submit", true, false)
        ]
    );
}

#[test]
fn an_answered_questions_tab_is_current_when_its_cells_are_highlighted() {
    let screen = ASK_MANY
        .join("\r\n")
        .replace(" Add-ons ✔ ", "\x1b[7m Add-ons ✔ \x1b[27m");
    let dialog = read_screen(&screen, 80, 24).expect("a dialog");
    assert_eq!(
        tabs(&dialog),
        [
            ("Roast", true, false),
            ("Add-ons", true, true),
            ("Submit", true, false)
        ]
    );
}

#[test]
fn the_last_option_is_the_box_for_an_answer_of_ones_own() {
    let dialog = read(ASK_FIRST);
    let boxes: Vec<bool> = dialog.options.iter().map(|o| o.input).collect();
    assert_eq!(boxes, [false, false, false, true]);
    let own = &dialog.options[3];
    assert_eq!(
        (own.label.as_str(), own.text.as_deref()),
        ("Type something.", Some(""))
    );
    assert_eq!(
        input_writes(&dialog, own, "blonde", false),
        ["\x1b[B\x1b[B\x1b[B", "\x15", "blonde", "\r"]
    );
}

#[test]
fn a_pick_many_questions_way_on_sits_under_its_boxes() {
    let dialog = read(ASK_MANY);
    let submit = dialog.submit.clone().expect("a way on");
    assert_eq!((submit.label.as_str(), submit.selected), ("Next", true));
    assert_eq!(answer_keys(&dialog, &submit), "\r");
    let checked: Vec<Option<bool>> = dialog.options.iter().map(|o| o.checked).collect();
    assert_eq!(checked, [Some(true), Some(false), Some(true)]);
    assert_eq!(dialog.options[2].text.as_deref(), Some("oat"));
}

#[test]
fn the_review_before_submit_has_no_box() {
    let dialog = read(ASK_REVIEW);
    assert_eq!(dialog.question, "Review your answers");
    assert_eq!(
        dialog.details,
        ["Opening hours → Not answered", "Add-ons → Milk, oat"]
    );
    assert!(tabs(&dialog)[2].2);
    assert!(dialog.options.iter().all(|o| !o.typed));
}

#[test]
fn a_question_on_its_own_has_no_tabs_and_its_long_answer_is_read_whole() {
    let dialog = read(ASK_ONE);
    assert!(dialog.tabs.is_none() && dialog.details.is_empty());
    assert_eq!(dialog.options[2].description, "");
    assert_eq!(
        dialog.options[2].text.as_deref(),
        Some("cold brew concentrate that we make the evening before and then dilute in the morning for speed")
    );
}
