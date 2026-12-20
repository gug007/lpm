use super::*;

// Captured from Claude Code 2.1.336 in a 100-column tmux pane (2026-12-04), as
// src/agentDialogForm.fixtures.ts holds them: keep the two in step.
const FORM_PREVIEW: &[&str] = &[
    "────────────────────────────────────────────────────────────────────────────────────────────────────",
    "←  ☒ Layout  ☒ Channels  ☒ Retention  ✔ Submit  →",
    "",
    "Where should the channel list go?",
    "",
    "  1. Left sidebar                 ┌──────────────────────────────────────────┐",
    "❯ 2. Tabs along the top ✔         │ [#gen] [#dev] [#random]                  │",
    "  3. Behind a menu                │                                          │",
    "                                  │  messages...                             │",
    "                                  └──────────────────────────────────────────┘",
    "",
    "                                  Notes: keep it compact",
    "",
    "────────────────────────────────────────────────────────────────────────────────────────────────────",
    "  Chat about this",
    "",
    "Enter to select · ↑/↓ to navigate · n to add notes · Tab to switch questions · Esc to cancel",
];

const FORM_ANSWERED: &[&str] = &[
    "────────────────────────────────────────────────────────────────────────────────────────────────────",
    "←  ☒ Layout  ☒ Channels  ☒ Retention  ✔ Submit  →",
    "",
    "How long do we keep messages?",
    "",
    "  1. 30 days",
    "     Messages are deleted after a month; least storage, least history.",
    "❯ 2. 1 year ✔",
    "     A year of searchable history before messages are removed.",
    "  3. Forever",
    "     Never delete messages; full history, growing storage costs.",
    "  4. Type something.",
    "────────────────────────────────────────────────────────────────────────────────────────────────────",
    "  5. Chat about this",
    "",
    "Enter to select · Tab/Arrow keys to navigate · Esc to cancel",
];

const FORM_REVIEW: &[&str] = &[
    "────────────────────────────────────────────────────────────────────────────────────────────────────",
    "←  ☒ Layout  ☒ Channels  ☒ Retention  ✔ Submit  →",
    "",
    "Review your answers",
    "",
    " ● Where should the channel list go?",
    "   → Tabs along the top",
    " ● Which channels come first?",
    "   → Busiest",
    " ● How long do we keep messages?",
    "   → 1 year",
    "",
    "❯ 1. Submit answers",
    "  2. Cancel",
];

const FORM_MANY: &[&str] = &[
    "────────────────────────────────────────────────────────────────────────────────────────────────────",
    "←  ☐ Layout  ☐ Channels  ☐ Retention  ✔ Submit  →",
    "",
    "Which channels come first?",
    "",
    "❯ 1. [ ] Busiest",
    "         Sort by recent activity so the most active channels sit at the top.",
    "  2. [ ] Alphabetical",
    "         Sort by name for a stable, predictable order.",
    "  3. [ ] Type something",
    "     Next",
    "────────────────────────────────────────────────────────────────────────────────────────────────────",
    "  4. Chat about this",
    "",
    "Enter to select · Tab/Arrow keys to navigate · Esc to cancel",
];

// The same pick-many question's tabs row as drawn, its current tab in black on bright blue.
const FORM_MANY_TABS_DRAWN: &str =
    "←  ☐ Layout \x1b[30m\x1b[104m ☐ Channels \x1b[39m\x1b[49m ☐ Retention  ✔ Submit  →";
const COLS: usize = 100;

fn labels(dialog: &AgentDialog) -> Vec<&str> {
    dialog
        .tabs
        .iter()
        .flatten()
        .map(|tab| tab.label.as_str())
        .collect()
}

#[test]
fn reads_a_forms_tabs_the_preview_beside_the_options_and_the_note() {
    let dialog = parse(FORM_PREVIEW, COLS).unwrap();
    assert_eq!(dialog.question, "Where should the channel list go?");
    assert_eq!(
        labels(&dialog),
        ["Layout", "Channels", "Retention", "Submit"]
    );
    assert!(dialog
        .tabs
        .iter()
        .flatten()
        .all(|tab| tab.done && !tab.current));
    assert!(dialog.previews);
    assert_eq!(
        dialog.preview.as_deref(),
        Some(
            &[
                "[#gen] [#dev] [#random]".to_string(),
                String::new(),
                " messages...".into()
            ][..]
        )
    );
    assert_eq!(dialog.note.as_deref(), Some("keep it compact"));
    let chosen: Vec<_> = dialog
        .options
        .iter()
        .map(|o| (o.label.as_str(), o.chosen))
        .collect();
    assert_eq!(
        chosen,
        [
            ("Left sidebar", false),
            ("Tabs along the top", true),
            ("Behind a menu", false),
            ("Chat about this", false)
        ]
    );
}

#[test]
fn marks_the_answer_a_question_has_and_takes_no_note_without_a_preview() {
    let dialog = parse(FORM_ANSWERED, COLS).unwrap();
    assert_eq!(dialog.question, "How long do we keep messages?");
    let chosen: Vec<_> = dialog
        .options
        .iter()
        .filter(|o| o.chosen)
        .map(|o| o.label.as_str())
        .collect();
    assert_eq!(chosen, ["1 year"]);
    assert_eq!(dialog.note, None);
    assert_eq!(dialog.preview, None);
}

#[test]
fn reads_the_review_before_submit_on_the_submit_tab() {
    let dialog = parse(FORM_REVIEW, COLS).unwrap();
    assert_eq!(dialog.question, "Review your answers");
    assert_eq!(
        dialog.details,
        [
            "Where should the channel list go? → Tabs along the top",
            "Which channels come first? → Busiest",
            "How long do we keep messages? → 1 year",
        ]
    );
    let current: Vec<_> = dialog
        .tabs
        .iter()
        .flatten()
        .map(|tab| tab.current)
        .collect();
    assert_eq!(current, [false, false, false, true]);
}

// Claude Code 2.1.340: on a form of several questions Tab goes straight on to
// the next one, so an Enter after it would answer that question unasked.
#[test]
fn next_on_a_pick_many_question_of_several_is_tab_alone() {
    let dialog = parse(FORM_MANY, COLS).unwrap();
    let next = dialog.submit.as_ref().unwrap();
    assert!(!next.selected);
    assert_eq!(answer_keys(&dialog, next), "\t");
}

#[test]
fn reads_the_current_tab_from_the_one_drawn_highlighted() {
    let mut rows: Vec<&str> = FORM_MANY.to_vec();
    rows[1] = FORM_MANY_TABS_DRAWN;
    let output = rows.join("\r\n");
    let dialog = read_screen(&output, COLS as u16, rows.len() as u16).unwrap();
    assert_eq!(dialog.question, "Which channels come first?");
    let current: Vec<_> = dialog
        .tabs
        .iter()
        .flatten()
        .map(|tab| tab.current)
        .collect();
    assert_eq!(current, [false, true, false, false]);
    assert_eq!(
        dialog.submit.as_ref().map(|s| s.label.as_str()),
        Some("Next")
    );
}

#[test]
fn an_extended_colour_does_not_read_as_a_highlight() {
    let rows = [
        "\x1b[38;2;0;180;255m←  ☐ Layout\x1b[0m  \x1b[7m☐ Size\x1b[27m  ✔ Submit  →",
        "",
        "Which size?",
        "❯ 1. Small",
        "  2. Large",
    ];
    let dialog = read_screen(&rows.join("\r\n"), 60, 6).unwrap();
    let current: Vec<_> = dialog
        .tabs
        .iter()
        .flatten()
        .map(|tab| tab.current)
        .collect();
    assert_eq!(current, [false, true, false]);
}

#[test]
fn fingerprints_the_tab_on_screen() {
    let shown = parse(FORM_PREVIEW, COLS).unwrap();
    let mut moved = shown.clone();
    moved.tabs.as_mut().unwrap()[1].current = true;
    assert_ne!(fingerprint(&shown), fingerprint(&moved));
    let mut highlight = shown.clone();
    highlight.options[0].selected = true;
    highlight.preview = None;
    assert_eq!(fingerprint(&shown), fingerprint(&highlight));
}

#[test]
fn types_each_form_action() {
    let mut tabs = form::read_tabs("←  ☐ A  ☐ B  ☐ C  ✔ Submit  →");
    form::with_current_tab(&mut tabs, " ☐ B ", "");
    let writes = |action: FormAction| form_writes(Some(&tabs), &action);
    assert_eq!(
        writes(FormAction::Tab { to: 3 }),
        Some(vec!["\x1b[C\x1b[C".into()])
    );
    assert_eq!(writes(FormAction::Tab { to: 1 }), Some(vec![]));
    assert_eq!(writes(FormAction::Tab { to: 4 }), None);
    assert_eq!(
        writes(FormAction::Step { by: -1 }),
        Some(vec!["\x1b[D".into()])
    );
    assert_eq!(
        writes(FormAction::Move { by: 1 }),
        Some(vec!["\x1b[B".into()])
    );
    assert_eq!(writes(FormAction::Cancel), Some(vec!["\x1b".into()]));
    assert_eq!(
        writes(FormAction::Note {
            text: " keep it\ncompact ".into()
        }),
        Some(vec![
            "n".into(),
            "\x15".into(),
            "keep it compact\x1b".into()
        ])
    );
    assert_eq!(
        writes(FormAction::Note { text: "  ".into() }),
        Some(vec!["n".into(), "\x15\x1b".into()])
    );
    assert_eq!(form_writes(None, &FormAction::Tab { to: 0 }), None);
}

#[test]
fn takes_a_form_action_as_the_phone_sends_it() {
    let action: FormAction =
        serde_json::from_value(serde_json::json!({ "kind": "tab", "to": 2 })).unwrap();
    assert_eq!(action, FormAction::Tab { to: 2 });
    let action: FormAction =
        serde_json::from_value(serde_json::json!({ "kind": "cancel" })).unwrap();
    assert_eq!(action, FormAction::Cancel);
}

#[test]
fn sends_the_phone_only_what_a_form_has() {
    let json = serde_json::to_value(parse(FORM_PREVIEW, COLS).unwrap()).unwrap();
    assert_eq!(
        json["tabs"][0],
        serde_json::json!({ "label": "Layout", "done": true, "current": false })
    );
    assert_eq!(json["note"], "keep it compact");
    assert_eq!(json["options"][1]["chosen"], true);
    assert_eq!(json["options"][1]["selected"], true);
    assert!(json["options"][0].get("chosen").is_none());
    assert!(json["options"][0].get("selected").is_none());
    let plain = serde_json::to_value(
        parse(&["Do you want to proceed?", " ❯ 1. Yes", "   2. No"], 60).unwrap(),
    )
    .unwrap();
    assert!(
        plain.get("tabs").is_none()
            && plain.get("preview").is_none()
            && plain.get("note").is_none()
    );
}
