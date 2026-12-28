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
        [
            "\x1b[B\x1b[B\x1b[B",
            "\x15",
            "\x1b[200~blonde\x1b[201~",
            "\r"
        ]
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

// Captured from Claude Code 2.1.353 (2026-12-19): answers whose descriptions
// start with a numbered step, indented past the options' own numbers.
const ASK_NUMBERED: &[&str] = &[
    "────────────────────────────────────────────────────────────────────────────────",
    "  Ask · Deploy",
    "",
    "  How should we deploy the storefront?",
    "  ❯ 1. Blue-green",
    "       1. Deploy to green 2. Switch traffic",
    "    2. Canary",
    "       2. Send 5% of traffic first",
    "    3. Rolling",
    "       Replace pods one at a time",
    "    4. Type something else",
    "",
    "  ↑/↓ to navigate · enter to select · esc to cancel",
];

#[test]
fn a_description_that_starts_with_a_number_is_the_options_own() {
    let dialog = read(ASK_NUMBERED);
    assert!(!dialog.unnumbered);
    let options: Vec<_> = dialog
        .options
        .iter()
        .map(|o| (o.key.as_str(), o.label.as_str(), o.description.as_str()))
        .collect();
    assert_eq!(
        options,
        [
            ("1", "Blue-green", "1. Deploy to green 2. Switch traffic"),
            ("2", "Canary", "2. Send 5% of traffic first"),
            ("3", "Rolling", "Replace pods one at a time"),
            ("4", "Type something.", ""),
        ]
    );
    assert!(dialog.options[3].input);
}

#[test]
fn the_last_option_is_found_above_a_numbered_description_of_its_own() {
    let dialog = read(&[
        "  Merge the branch?",
        "  ❯ 1. Merge",
        "       Keep every commit",
        "    2. Squash",
        "       2. Then push the single commit",
        "",
        "  Enter to select · Esc to cancel",
    ]);
    assert_eq!(dialog.question, "Merge the branch?");
    assert!(!dialog.unnumbered);
    let labels: Vec<_> = dialog
        .options
        .iter()
        .map(|o| (o.key.as_str(), o.label.as_str()))
        .collect();
    assert_eq!(labels, [("1", "Merge"), ("2", "Squash")]);
}

// Four questions under twelve-character headers, whose ticks push Submit onto
// a row of its own (2.1.353, 2026-12-20).
const ASK_WRAPPED: &[&str] = &[
    "────────────────────────────────────────────────────────────────────────────────",
    "  Ask  Database eng ✔   Hosting prov ✔   Payment prov ✔   Analytics to ",
    "   Submit",
    "",
    "  Which payment provider?",
    "    1. Stripe",
    "       Cards",
    "  ❯ 2. Adyen ✔",
    "       Enterprise",
    "    3. Type something else",
    "",
    "  ↑/↓ to navigate · ←/→ to switch · enter to select · esc to cancel",
];

const ASK_WRAPPED_REVIEW: &[&str] = &[
    "────────────────────────────────────────────────────────────────────────────────",
    "  Ask  Database eng ✔   Hosting prov ✔   Payment prov ✔   Analytics to ✔",
    "   Submit ",
    "",
    "  Database eng:  MySQL",
    "  Hosting prov:  Fly",
    "  Payment prov:  Adyen",
    "  Analytics to:  Plausible",
    "       ",
    "  ❯ 1. Submit answers",
    "    2. Cancel",
    "",
    "  ↑/↓ to navigate · ←/→ to switch · enter to select · esc to cancel",
];

// The same form in a 39-column pane, its tabs over three rows.
const ASK_WRAPPED_NARROW: &[&str] = &[
    "───────────────────────────────────────",
    "  Ask  Database eng   Hosting prov",
    "   Payment prov   Analytics to",
    "   Submit",
    "",
    "  Which database engine?",
    "  ❯ 1. Postgres",
    "       Relational",
    "    2. MySQL",
    "       Relational too",
    "    3. Type something else",
    "",
    "  enter to select · esc to cancel",
];

const WRAPPED_LABELS: [&str; 5] = [
    "Database eng",
    "Hosting prov",
    "Payment prov",
    "Analytics to",
    "Submit",
];

fn labels(dialog: &AgentDialog) -> Vec<&str> {
    dialog
        .tabs
        .iter()
        .flatten()
        .map(|t| t.label.as_str())
        .collect()
}

#[test]
fn a_tabs_row_too_wide_for_the_screen_is_read_with_the_row_it_wrapped_onto() {
    let dialog = read(ASK_WRAPPED);
    assert_eq!(labels(&dialog), WRAPPED_LABELS);
    let done: Vec<bool> = dialog.tabs.iter().flatten().map(|t| t.done).collect();
    assert_eq!(done, [true, true, true, false, true]);
    assert_eq!(dialog.question, "Which payment provider?");
    assert!(dialog.details.is_empty());
}

#[test]
fn the_review_under_wrapped_tabs_moves_to_the_tab_picked_with_submit_counted() {
    let dialog = read(ASK_WRAPPED_REVIEW);
    assert_eq!(labels(&dialog), WRAPPED_LABELS);
    let current: Vec<bool> = dialog.tabs.iter().flatten().map(|t| t.current).collect();
    assert_eq!(current, [false, false, false, false, true]);
    assert_eq!(dialog.details.len(), 4);
    assert_eq!(
        form_writes(dialog.tabs.as_deref(), &FormAction::Tab { to: 1 }),
        Some(vec!["\x1b[D".repeat(3)])
    );
}

#[test]
fn tabs_wrapped_over_several_rows_are_joined_and_the_current_one_found_on_any() {
    let dialog = parse(ASK_WRAPPED_NARROW, 39).expect("a dialog");
    assert_eq!(labels(&dialog), WRAPPED_LABELS);
    assert_eq!(dialog.question, "Which database engine?");
    let mut tabs = dialog.tabs.unwrap();
    form::with_current_tab(&mut tabs, " Analytics to ", "");
    let current: Vec<bool> = tabs.iter().map(|t| t.current).collect();
    assert_eq!(current, [false, false, false, true, false]);
}

// Two questions under one header (2.1.353, 2026-12-20), the second on screen.
const ASK_SAME_HEADER: &[&str] = &[
    "────────────────────────────────────────────────────────────────────────────────",
    "  Ask  Choice ✔   Choice   Submit",
    "",
    "  Which bundler?",
    "  ❯ 1. Vite",
    "       Fast",
    "    2. Webpack",
    "       Classic",
    "    3. Type something else",
    "",
    "  ↑/↓ to navigate · ←/→ to switch · enter to select · esc to cancel",
];

#[test]
fn tabs_that_share_a_label_are_told_apart_by_where_the_highlight_is() {
    let screen = ASK_SAME_HEADER
        .join("\r\n")
        .replace("   Choice   Submit", "  \x1b[7m Choice \x1b[27m  Submit");
    let dialog = read_screen(&screen, 80, 24).expect("a dialog");
    assert_eq!(
        tabs(&dialog),
        [
            ("Choice", true, false),
            ("Choice", false, true),
            ("Submit", true, false)
        ]
    );
    assert_eq!(
        form_writes(dialog.tabs.as_deref(), &FormAction::Tab { to: 0 }),
        Some(vec!["\x1b[D".to_string()])
    );
}
