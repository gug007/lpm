use super::*;

fn dialog() -> AgentDialog {
    agent_dialog::parse(&["Do you want to proceed?", " ❯ 1. Yes", "   2. No"], 60).unwrap()
}

#[test]
fn a_pick_needs_the_dialog_the_phone_was_shown() {
    let shown = agent_dialog::fingerprint(&dialog());
    assert_eq!(check(&dialog(), &shown, "2"), Ok("2".into()));
    assert!(check(&dialog(), "0123456789abcdef", "2").is_err());
}

#[test]
fn an_alert_names_the_highlighted_choice() {
    let alert = alert_json(&dialog()).unwrap();
    assert_eq!(alert["question"], "Do you want to proceed?");
    assert_eq!(alert["allow"], "Yes");
    assert_eq!(alert["allowKey"], "1");
    assert_eq!(alert["id"], agent_dialog::fingerprint(&dialog()));
}

#[test]
fn an_alert_offers_no_allow_where_enter_says_no() {
    let deny = agent_dialog::parse(
        &[
            "Claude wants to use Calculator",
            "",
            "  ❯ Deny, and tell Claude what to do differently (esc)",
            "    Allow for this session (1 app)",
            "",
            "Enter to confirm · Esc to cancel",
        ],
        60,
    )
    .unwrap();
    assert!(alert_json(&deny).is_none());
    let shown = agent_dialog::fingerprint(&deny);
    assert_eq!(check(&deny, &shown, "2"), Ok("\x1b[B\r".into()));
}

#[test]
fn allow_needs_the_same_dialog_and_choice() {
    let shown = agent_dialog::fingerprint(&dialog());
    assert!(check_allow(&dialog(), &shown, "1").is_ok());
    assert!(check_allow(&dialog(), &shown, "2").is_err());
    assert!(check_allow(&dialog(), "0123456789abcdef", "1").is_err());
}

#[test]
fn a_pick_must_be_one_of_the_options() {
    let shown = agent_dialog::fingerprint(&dialog());
    assert!(check(&dialog(), &shown, "3").is_err());
    assert!(check(&dialog(), &shown, "\r").is_err());
    assert!(check(&dialog(), &shown, agent_dialog::SUBMIT_KEY).is_err());
}

#[test]
fn a_form_action_needs_the_tab_the_phone_was_shown() {
    let form = agent_dialog::parse(
        &[
            "←  ☐ Layout  ☐ Size  ✔ Submit  →",
            "",
            "Which one?",
            "❯ 1. Stacked   ┌──────┐",
            "  2. Grid      │ a  b │",
            "               └──────┘",
            "               Notes: press n to add notes",
        ],
        60,
    )
    .unwrap();
    let shown = agent_dialog::fingerprint(&form);
    let step = FormAction::Step { by: 1 };
    assert_eq!(check_form(&form, &shown, &step), Ok(vec!["\t".into()]));
    let tab = FormAction::Tab { to: 1 };
    assert!(check_form(&form, &shown, &tab).is_err());
    let note = FormAction::Note {
        text: "wide".into(),
    };
    assert_eq!(
        check_form(&form, &shown, &note),
        Ok(vec!["n".into(), "\x15".into(), "wide\x1b".into()])
    );

    let mut on_layout = form.clone();
    on_layout.tabs.as_mut().unwrap()[0].current = true;
    assert!(check_form(&on_layout, &shown, &step).is_err());
    let shown = agent_dialog::fingerprint(&on_layout);
    assert_eq!(
        check_form(&on_layout, &shown, &tab),
        Ok(vec!["\x1b[C".into()])
    );
    assert!(check_form(&on_layout, &shown, &FormAction::Tab { to: 3 }).is_err());
    assert!(check_form(&dialog(), &agent_dialog::fingerprint(&dialog()), &note).is_err());
}

// The box takes ← → and Tab as its own: the form stayed on its question.
#[test]
fn a_form_leaves_the_box_of_an_own_answer_to_go_on() {
    let mut form = agent_dialog::parse(
        &[
            "←  ☐ Layout  ☐ Size  ✔ Submit  →",
            "",
            "Which one?",
            "  1. Stacked",
            "  2. Grid",
            "❯ 3. Type something.",
        ],
        60,
    )
    .unwrap();
    form.tabs.as_mut().unwrap()[0].current = true;
    let shown = agent_dialog::fingerprint(&form);
    assert!(form.options[2].input && form.options[2].selected);
    assert_eq!(
        check_form(&form, &shown, &FormAction::Step { by: 1 }),
        Ok(vec!["\x1b[A".into(), "\t".into()])
    );
    assert_eq!(
        check_form(&form, &shown, &FormAction::Tab { to: 1 }),
        Ok(vec!["\x1b[A".into(), "\x1b[C".into()])
    );
    assert_eq!(
        check_form(&form, &shown, &FormAction::Move { by: 1 }),
        Ok(vec!["\x1b[B".into()])
    );
}

#[test]
fn a_pick_types_what_the_dialog_takes() {
    let preview = agent_dialog::parse(
        &[
            "Which one?",
            "❯ 1. Stacked   ┌──────┐",
            "  2. Grid      │ a  b │",
            "               └──────┘",
            "               Notes: press n to add notes",
        ],
        60,
    )
    .unwrap();
    let shown = agent_dialog::fingerprint(&preview);
    assert_eq!(check(&preview, &shown, "2"), Ok("2\r".into()));

    let many = agent_dialog::parse(
        &[
            "Which ones?",
            "❯ 1. [ ] Red",
            "  2. [✔] Green",
            "     Submit",
            "  3. Chat about this",
        ],
        60,
    )
    .unwrap();
    let shown = agent_dialog::fingerprint(&many);
    assert_eq!(check(&many, &shown, "1"), Ok("1".into()));
    assert_eq!(
        check(&many, &shown, agent_dialog::SUBMIT_KEY),
        Ok("\t".into())
    );
}

#[test]
fn a_written_answer_goes_in_its_box_only_while_shown() {
    let city = agent_dialog::parse(
        &[
            "Which city first?",
            "❯ 1. Berlin",
            "  2. Paris",
            "  3. Type something.",
            "──────────────────────────",
            "  4. Chat about this",
            "",
            "Enter to select · Esc to cancel",
        ],
        60,
    )
    .unwrap();
    let shown = agent_dialog::fingerprint(&city);
    assert_eq!(
        check_input(&city, &shown, "3", "Lisbon", false),
        Ok(vec![
            "\x1b[B\x1b[B".into(),
            "\x15".into(),
            "Lisbon".into(),
            "\r".into()
        ])
    );
    assert!(check_input(&city, &shown, "1", "Lisbon", false).is_err());
    assert!(check_input(&city, &shown, "3", "  ", false).is_err());
    assert!(check_input(&city, &shown, "3", "Lisbon", true).is_err());
    assert!(check_input(&city, "0123456789abcdef", "3", "Lisbon", false).is_err());
    assert_eq!(check(&city, &shown, "4"), Ok("4".into()));
}

#[test]
fn a_plan_takes_feedback_or_a_yes_with_it() {
    let plan = agent_dialog::parse(
        &[
            " Would you like to proceed?",
            "   ❯ 1. Yes, and use auto mode",
            "     2. Yes, manually approve edits",
            "     3. Tell Claude what to change",
            "        shift+tab to approve with this feedback",
        ],
        60,
    )
    .unwrap();
    let shown = agent_dialog::fingerprint(&plan);
    assert_eq!(
        check_input(&plan, &shown, "3", "Say hi", true),
        Ok(vec![
            "\x1b[B\x1b[B".into(),
            "\x15".into(),
            "Say hi".into(),
            "\x1b[Z".into()
        ])
    );
}

#[test]
fn a_permission_prompts_no_takes_what_to_do_instead() {
    let prompt = agent_dialog::parse(
        &[
            " Do you want to proceed?",
            " ❯ 1. Yes",
            "   2. No",
            "",
            " Esc to cancel · Tab to amend",
        ],
        60,
    )
    .unwrap();
    let shown = agent_dialog::fingerprint(&prompt);
    assert_eq!(
        check_input(&prompt, &shown, "2", "Use printf", false),
        Ok(vec!["\x1b[B".into(), "\t".into(), "Use printf".into(), "\r".into()])
    );
    assert!(check_input(&prompt, &shown, "2", "Use printf", true).is_err());
    assert!(check_input(&prompt, &shown, "2", " ", false).is_err());
}

