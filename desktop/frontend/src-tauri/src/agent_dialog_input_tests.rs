use super::*;

const COLS: usize = 80;
const UP: &str = "\x1b[A";
const DOWN: &str = "\x1b[B";

fn pasted(text: &str) -> String {
    format!("\x1b[200~{text}\x1b[201~")
}

fn rule() -> String {
    "─".repeat(80)
}

fn city(third: &str, marked: u8) -> Vec<String> {
    let mark = |n: u8| if n == marked { "❯" } else { " " };
    vec![
        rule(),
        " ☐ Launch city".into(),
        String::new(),
        "Which city first?".into(),
        String::new(),
        format!("{} 1. Berlin", mark(1)),
        "     Start with Berlin.".into(),
        "  2. Paris".into(),
        "     Start with Paris.".into(),
        format!("{} 3. {third}", mark(3)),
        rule(),
        "  4. Chat about this".into(),
        String::new(),
        "Enter to select · ↑/↓ to navigate · Esc to cancel".into(),
    ]
}

fn extras() -> Vec<String> {
    vec![
        "←  ☐ Extras  ✔ Submit  →".into(),
        String::new(),
        "Which extras?".into(),
        String::new(),
        "  1. [ ] Gift wrap".into(),
        "         Wrap the order in gift paper.".into(),
        "  2. [ ] Card".into(),
        "         Include a greeting card.".into(),
        "❯ 3. [✔] Bow tie".into(),
        "     Submit".into(),
        rule(),
        "  4. Chat about this".into(),
        String::new(),
        "Enter to select · ↑/↓ to navigate · ctrl+g to edit in Vim · Esc to cancel".into(),
    ]
}

fn plan(third: &str) -> Vec<String> {
    vec![
        "   1. Overwrite notes.txt in the project root with one line: hello.".into(),
        "  ──────────────────────────────────────────────────────────────────────────".into(),
        "   Would you like to proceed?".into(),
        "     1. Yes, and use auto mode".into(),
        "     2. Yes, manually approve edits".into(),
        format!("   ❯ 3. {third}"),
        "        shift+tab to approve with this feedback".into(),
        String::new(),
        "   ctrl+g to edit in Vim · …pillow-of-506eefa9.md".into(),
    ]
}

fn banner(chat: bool) -> Vec<String> {
    vec![
        rule(),
        " ☐ Banner".into(),
        String::new(),
        "Which banner style?".into(),
        String::new(),
        "  1. Bold                         ┌────────────────────────────┐".into(),
        "❯ 2. Calm                         │ ~  Seasonal Collection  ~  │".into(),
        "                                  └────────────────────────────┘".into(),
        String::new(),
        "                                  Notes: press n to add notes".into(),
        String::new(),
        rule(),
        format!("{} Chat about this", if chat { "❯" } else { " " }),
        String::new(),
        "Enter to select · ↑/↓ to navigate · n to add notes · Esc to cancel".into(),
    ]
}

#[test]
fn a_text_box_is_read_with_its_placeholder_holding_nothing() {
    let dialog = parse(&city("Type something.", 1), COLS).unwrap();
    let own = &dialog.options[2];
    assert_eq!(
        (own.label.as_str(), own.input, own.typed),
        ("Type something.", true, true)
    );
    assert_eq!(own.text.as_deref(), Some(""));
    assert!(dialog.options[3].chat && !dialog.options[3].input);
}

#[test]
fn a_typed_in_box_is_still_known_by_the_row_over_chat_about_this() {
    let empty = parse(&city("Type something.", 3), COLS).unwrap();
    let typed = parse(&city("Лиссабон", 3), COLS).unwrap();
    let own = &typed.options[2];
    assert_eq!(
        (own.label.as_str(), own.text.as_deref()),
        ("Type something.", Some("Лиссабон"))
    );
    assert!(own.input && own.selected);
    assert_eq!(fingerprint(&empty), fingerprint(&typed));
}

#[test]
fn a_pick_many_box_is_ticked_by_its_text() {
    let dialog = parse(&extras(), COLS).unwrap();
    let own = &dialog.options[2];
    assert_eq!(
        (own.text.as_deref(), own.checked),
        (Some("Bow tie"), Some(true))
    );
    assert!(own.input && !dialog.options[0].input);
}

#[test]
fn a_plans_feedback_is_known_by_the_shift_tab_hint_under_it() {
    let empty = parse(&plan("Tell Claude what to change"), COLS).unwrap();
    let typed = parse(&plan("Say hi instead"), COLS).unwrap();
    for (dialog, text) in [(&empty, ""), (&typed, "Say hi instead")] {
        let box_ = &dialog.options[2];
        assert_eq!(box_.label, "Tell Claude what to change");
        assert_eq!(box_.text.as_deref(), Some(text));
        assert!(box_.input && box_.approves);
    }
    assert!(!empty.options[0].input);
}

#[test]
fn a_plain_last_option_is_left_alone() {
    let lines = [
        "Do you want to proceed?",
        "❯ 1. Yes",
        "  2. No",
        "",
        "Esc to cancel",
    ];
    let dialog = parse(&lines, COLS).unwrap();
    assert!(dialog.options.iter().all(|o| !o.input && !o.chat));
}

#[test]
fn a_previews_chat_about_this_is_read_after_the_options() {
    let dialog = parse(&banner(false), COLS).unwrap();
    let read: Vec<_> = dialog
        .options
        .iter()
        .map(|o| (o.key.as_str(), o.label.as_str(), o.selected))
        .collect();
    assert_eq!(
        read,
        [
            ("1", "Bold", false),
            ("2", "Calm", true),
            ("3", "Chat about this", false)
        ]
    );
    assert!(dialog.options[2].chat && dialog.options[2].unnumbered);
    assert_eq!(
        answer_keys(&dialog, &dialog.options[2]),
        format!("{DOWN}\r")
    );
    assert_eq!(answer_keys(&dialog, &dialog.options[0]), "1\r");
}

#[test]
fn a_named_sessions_rule_under_the_hint_keeps_chat_about_this() {
    let mut lines = banner(false);
    lines.push(format!("{} banner-test ─", "─".repeat(60)));
    let dialog = parse(&lines, COLS).unwrap();
    let labels: Vec<_> = dialog.options.iter().map(|o| o.label.as_str()).collect();
    assert_eq!(labels, ["Bold", "Calm", "Chat about this"]);
    assert!(dialog.options[2].chat);
}

#[test]
fn a_highlighted_chat_about_this_keeps_the_dialog_and_leads_back() {
    let dialog = parse(&banner(true), COLS).unwrap();
    let selected: Vec<_> = dialog.options.iter().map(|o| o.selected).collect();
    assert_eq!(selected, [false, false, true]);
    assert_eq!(
        dialog.preview.as_deref(),
        Some(&["~  Seasonal Collection  ~".to_string()][..])
    );
    assert_eq!(
        answer_keys(&dialog, &dialog.options[0]),
        format!("{UP}{UP}\r")
    );
    assert_eq!(answer_keys(&dialog, &dialog.options[2]), "\r");
    assert_eq!(off_chat_row(&dialog), Some(UP));
}

#[test]
fn a_pick_from_a_text_box_moves_off_it_with_the_arrows() {
    let dialog = parse(&city("Lisb", 3), COLS).unwrap();
    assert_eq!(
        answer_keys(&dialog, &dialog.options[0]),
        format!("{UP}{UP}\r")
    );
    assert_eq!(
        answer_keys(&dialog, &dialog.options[3]),
        format!("{DOWN}\r")
    );
    let many = parse(&extras(), COLS).unwrap();
    assert_eq!(answer_keys(&many, &many.options[0]), format!("{UP}{UP}\r"));
    assert_eq!(
        answer_keys(&many, many.submit.as_ref().unwrap()),
        format!("{DOWN}\r")
    );
    assert_eq!(
        answer_keys(&many, &many.options[3]),
        format!("{DOWN}{DOWN}\r")
    );
}

#[test]
fn picking_a_text_box_only_moves_into_it() {
    let dialog = parse(&city("Lisb", 1), COLS).unwrap();
    assert_eq!(
        answer_keys(&dialog, &dialog.options[2]),
        format!("{DOWN}{DOWN}")
    );
    assert_eq!(answer_keys(&dialog, &dialog.options[1]), "2");
}

#[test]
fn an_answer_is_written_in_cleared_then_entered() {
    let dialog = parse(&city("Lisb", 1), COLS).unwrap();
    assert_eq!(
        input_writes(
            &dialog,
            &dialog.options[2],
            " Lisbon,\r\n\n then  Porto\x1b ",
            false
        ),
        [
            format!("{DOWN}{DOWN}"),
            "\x15".into(),
            "\x1b[200~Lisbon,\rthen Porto\x1b[201~".into(),
            "\r".into()
        ]
    );
    let there = parse(&city("Type something.", 3), COLS).unwrap();
    assert_eq!(
        input_writes(&there, &there.options[2], " Lisbon\n", false),
        ["\x15".into(), pasted("Lisbon"), "\r".to_string()]
    );
    assert_eq!(
        input_writes(&there, &there.options[2], "C:\\work\\", false),
        ["\x15".into(), pasted("C:\\work\\ "), "\r".to_string()]
    );
}

#[test]
fn a_pictures_path_is_typed_as_pasted_it_goes_as_the_picture() {
    let dialog = parse(&city("Type something.", 3), COLS).unwrap();
    let typed = |text: &str| input_writes(&dialog, &dialog.options[2], text, false)[1].clone();
    assert_eq!(typed("/tmp/drop one.png"), "/tmp/drop one.png");
    assert_eq!(typed(" '/tmp/drop one.png' "), "'/tmp/drop one.png'");
    assert_eq!(typed(r"C:\Users\sam\drop.PNG"), r"C:\Users\sam\drop.PNG");
    assert_eq!(typed("like /tmp/drop.png"), pasted("like /tmp/drop.png"));
}

#[test]
fn a_long_answer_is_never_cut() {
    let dialog = parse(&city("Type something.", 3), COLS).unwrap();
    let text = "é".repeat(1400);
    let writes = input_writes(&dialog, &dialog.options[2], &text, false);
    assert_eq!(writes[1], pasted(&text));
}

fn on_submit() -> AgentDialog {
    let mut dialog = parse(&extras(), COLS).unwrap();
    dialog.options.iter_mut().for_each(|o| o.selected = false);
    dialog.submit.as_mut().unwrap().selected = true;
    dialog
}

#[test]
fn a_pick_from_submit_goes_there_with_the_arrows_as_a_number_does_nothing() {
    let dialog = on_submit();
    let keys: Vec<String> = dialog.options[..3]
        .iter()
        .map(|o| answer_keys(&dialog, o))
        .collect();
    assert_eq!(
        keys,
        [
            format!("{UP}{UP}{UP}\r"),
            format!("{UP}{UP}\r"),
            UP.to_string()
        ]
    );
    assert_eq!(answer_keys(&dialog, dialog.submit.as_ref().unwrap()), "\r");
}

#[test]
fn another_question_is_gone_to_from_submit_past_the_box_for_ones_own_words() {
    let mut dialog = on_submit();
    assert_eq!(off_own_answer(&dialog), Some(format!("{UP}{UP}")));
    dialog.options.retain(|o| !o.input);
    assert_eq!(off_own_answer(&dialog), Some(UP.into()));
    dialog.submit.as_mut().unwrap().selected = false;
    assert_eq!(off_own_answer(&dialog), None);
}

#[test]
fn only_a_listed_answer_empties_the_box_its_words_would_go_along_from() {
    let held = parse(&city("Lisb", 1), COLS).unwrap();
    let emptied = |dialog: &AgentDialog, at: usize| {
        box_to_empty(dialog, &dialog.options[at]).map(|o| o.key.clone())
    };
    assert_eq!(emptied(&held, 0).as_deref(), Some("3"));
    assert_eq!(emptied(&held, 2), None);
    assert_eq!(emptied(&held, 3), None);
    let empty = parse(&city("Type something.", 1), COLS).unwrap();
    assert_eq!(emptied(&empty, 0), None);
    let many = parse(&extras(), COLS).unwrap();
    assert_eq!(emptied(&many, 0), None);
    let plan = parse(&plan("Say hi instead"), COLS).unwrap();
    assert_eq!(emptied(&plan, 0).as_deref(), Some("3"));
}

#[test]
fn a_box_of_many_rows_is_emptied_a_few_keys_at_a_time() {
    let held: Vec<String> = (0..12).map(|i| format!("w{i}")).collect();
    let dialog = parse(&city(&held.join(" "), 1), COLS).unwrap();
    let writes = input_writes(&dialog, &dialog.options[2], "Lisbon", false);
    assert_eq!(
        writes[1..writes.len() - 2],
        ["\x15".repeat(16), "\x15".repeat(9)]
    );
}

#[test]
fn a_pick_many_box_waits_for_submit_and_a_plan_takes_shift_tab() {
    let many = parse(&extras(), COLS).unwrap();
    assert_eq!(
        input_writes(&many, &many.options[2], "Bow tie and card", false),
        ["\x15\x15\x15".into(), pasted("Bow tie and card")]
    );
    let plan = parse(&plan("Tell Claude what to change"), COLS).unwrap();
    assert_eq!(
        input_writes(&plan, &plan.options[2], "Say hi", true),
        ["\x15".into(), pasted("Say hi"), "\x1b[Z".to_string()]
    );
    assert_eq!(
        input_writes(&plan, &plan.options[2], "Say hi", false),
        ["\x15".into(), pasted("Say hi"), "\r".to_string()]
    );
}

#[test]
fn a_permission_prompts_yes_and_no_take_words_with_tab() {
    let dialog = parse(super::fixtures::CLAUDE_BASH, 100).unwrap();
    let amends: Vec<_> = dialog.options.iter().map(|o| o.amends).collect();
    assert_eq!(amends, [true, false, false, true]);
    assert_eq!(
        input_writes(
            &dialog,
            &dialog.options[3],
            "  Use printf\n instead ",
            false
        ),
        [
            format!("{DOWN}{DOWN}{DOWN}"),
            "\t".into(),
            "\x1b[200~Use printf\rinstead\x1b[201~".into(),
            "\r".into()
        ]
    );
    assert_eq!(
        input_writes(&dialog, &dialog.options[0], "then commit", false),
        ["\t".into(), pasted("then commit"), "\r".to_string()]
    );
    assert!(input_writes(&dialog, &dialog.options[0], " ", false).is_empty());
}

#[test]
fn an_amended_no_reads_as_its_text_box() {
    let lines = [
        " Do you want to proceed?",
        "   1. Yes",
        "   2. Yes, and always allow access to src/ from this project",
        " ❯ 3. No, and tell Claude what to do differently",
        "",
        " Esc to cancel · Tab to amend",
    ];
    let dialog = parse(&lines, COLS).unwrap();
    assert!(dialog.options[2].input && dialog.options[2].text.as_deref() == Some(""));
    assert!(dialog.options[0].amends && !dialog.options[1].amends);
}

#[test]
fn a_box_with_words_begun_in_it_is_left_by_the_arrows() {
    for hint in [
        " esc to cancel",
        " ctrl+x ctrl+k twice to stop background agents · esc to cancel",
    ] {
        let lines = [
            " Do you want to proceed?",
            " ❯ 1. Yes, be quick",
            "   2. Yes, and switch to auto mode",
            "   3. No",
            "",
            hint,
        ];
        let dialog = parse(&lines, COLS).unwrap();
        assert_eq!(dialog.options[0].label, "Yes, be quick");
        let keys: Vec<String> = dialog
            .options
            .iter()
            .map(|option| answer_keys(&dialog, option))
            .collect();
        assert_eq!(keys, ["\r", "\x1b[B\r", "\x1b[B\x1b[B\r"]);
    }
}
