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
    let alert = alert_json(&dialog(), Some("Claude")).unwrap();
    assert_eq!(alert["question"], "Do you want to proceed?");
    assert_eq!(alert["allow"], "Yes");
    assert_eq!(alert["allowKey"], "1");
    assert_eq!(alert["id"], agent_dialog::fingerprint(&dialog()));
    assert!(alert.get("inputKey").is_none(), "this no takes no words");
}

fn amendable() -> AgentDialog {
    agent_dialog::parse(
        &[
            " Bash command",
            "",
            "   rm -rf build",
            "   Clean the build folder",
            "",
            " Do you want to proceed?",
            " ❯ 1. Yes",
            "   2. No",
            "",
            " Esc to cancel · Tab to amend",
        ],
        60,
    )
    .unwrap()
}

#[test]
fn an_alert_names_the_no_that_tells_the_agent_what_to_do_instead() {
    let prompt = amendable();
    let alert = alert_json(&prompt, Some("Claude")).unwrap();
    assert_eq!(alert["allowKey"], "1");
    assert_eq!(alert["inputKey"], "2");
    assert_eq!(alert["input"], "Tell Claude");
    let shown = alert["id"].as_str().unwrap();
    assert_eq!(
        check_input(&prompt, shown, "2", "Use the clean script", false),
        Ok(vec![
            "\x1b[B".into(),
            "\t".into(),
            "\x1b[200~Use the clean script\x1b[201~".into(),
            "\r".into()
        ])
    );
    assert!(alert_json(&prompt, None).unwrap().get("inputKey").is_none());
}

fn question() -> AgentDialog {
    agent_dialog::parse(
        &[
            "Which color do you prefer?",
            "",
            "❯ 1. Red",
            "     Choose red",
            "  2. Green",
            "  3. Type something.",
            "──────────────────────────",
            "  4. Chat about this",
            "",
            "Enter to select · Esc to cancel",
        ],
        60,
    )
    .unwrap()
}

#[test]
fn a_question_alert_names_its_choices_and_its_text_box() {
    let alert = choices_json(&question()).unwrap();
    assert_eq!(alert["id"], agent_dialog::fingerprint(&question()));
    assert_eq!(alert["question"], "Which color do you prefer?");
    assert_eq!(
        alert["choices"],
        json!([
            { "key": "1", "label": "Red", "description": "Choose red" },
            { "key": "2", "label": "Green" },
        ])
    );
    assert_eq!(alert["inputKey"], "3");
    assert_eq!(alert["input"], "Type something.");
    assert!(alert.get("allowKey").is_none());
}

#[test]
fn a_question_one_press_cant_answer_offers_no_choices() {
    let many = agent_dialog::parse(
        &[
            "←  ☒ Colors  ✔ Submit  →",
            "",
            "Which colors do you like?",
            "",
            "❯ 1. [ ] Red",
            "  2. [✔] Green",
            "  3. [ ] Type something",
            "     Submit",
        ],
        60,
    )
    .unwrap();
    assert!(choices_json(&many).is_none());
    let long = AgentDialog {
        question: "Which build?".into(),
        options: (1..=7)
            .map(|n| agent_dialog::AgentDialogOption {
                key: n.to_string(),
                label: format!("Build {n}"),
                ..Default::default()
            })
            .collect(),
        ..Default::default()
    };
    assert!(choices_json(&long).is_none());
}

#[test]
fn a_plan_alert_takes_feedback_in_its_box() {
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
    let alert = choices_json(&plan).unwrap();
    assert_eq!(alert["choices"].as_array().unwrap().len(), 2);
    assert_eq!(alert["inputKey"], "3");
    let shown = agent_dialog::fingerprint(&plan);
    assert!(check_input(&plan, &shown, "3", "Split step two", false).is_ok());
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
    assert!(alert_json(&deny, Some("Claude")).is_none());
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
        Ok("\t\r".into())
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
            "\x1b[200~Lisbon\x1b[201~".into(),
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
            "\x1b[200~Say hi\x1b[201~".into(),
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
        Ok(vec![
            "\x1b[B".into(),
            "\t".into(),
            "\x1b[200~Use printf\x1b[201~".into(),
            "\r".into()
        ])
    );
    assert!(check_input(&prompt, &shown, "2", "Use printf", true).is_err());
    assert!(check_input(&prompt, &shown, "2", " ", false).is_err());
}

#[test]
fn an_mcp_form_is_filled_in_only_while_it_is_the_form_the_phone_was_shown() {
    let rows = [
        "  MCP server “asker” requests your input",
        "  Delete the staging database?",
        "",
        "    Accept  ❯ Decline",
        "",
        "  ↑/↓ to navigate · Esc to cancel",
    ];
    let form = agent_dialog::read_screen(&rows.join("\r\n"), 80, 12).unwrap();
    let shown = agent_dialog::fingerprint(&form);
    assert_eq!(
        check_mcp_form(&form, &shown, &McpFormAction::Accept),
        Ok(vec!["\x1b[D".into(), "\r".into()])
    );
    assert!(check_mcp_form(&form, "0123456789abcdef", &McpFormAction::Accept).is_err());
    assert!(check_mcp_form(&form, &shown, &McpFormAction::Open).is_err());
    let prompt = dialog();
    let prompt_id = agent_dialog::fingerprint(&prompt);
    assert!(check_mcp_form(&prompt, &prompt_id, &McpFormAction::Accept).is_err());
}

fn codex_command() -> AgentDialog {
    agent_dialog::parse(
        &[
            "  Would you like to run the following command?",
            "",
            "  $ npm test",
            "",
            "› 1. Yes, proceed (y)",
            "  2. Yes, and don't ask again for commands that start with `npm test` (p)",
            "  3. No, and tell Codex what to do differently (esc)",
            "",
            "  Press enter to confirm or esc to cancel",
        ],
        100,
    )
    .unwrap()
}

#[test]
fn an_alert_names_the_yes_that_stops_the_question_coming_back() {
    let prompt = codex_command();
    let alert = alert_json(&prompt, Some("Codex")).unwrap();
    assert_eq!(alert["allowKey"], "1");
    assert_eq!(alert["always"]["key"], "2");
    assert_eq!(
        alert["always"]["label"],
        "Don't ask again for commands that start with `npm test`"
    );
    assert!(alert_json(&dialog(), Some("Claude"))
        .unwrap()
        .get("always")
        .is_none());
}

#[test]
fn an_alert_offers_no_second_always_when_enter_already_picks_it() {
    let prompt = agent_dialog::parse(
        &[
            " Do you want to proceed?",
            "   1. Yes",
            " ❯ 2. Yes, and don't ask again for npm test commands in /tmp/web",
            "   3. No, and tell Claude what to do differently (esc)",
        ],
        80,
    )
    .unwrap();
    let alert = alert_json(&prompt, Some("Claude")).unwrap();
    assert_eq!(alert["allowKey"], "2");
    assert!(alert.get("always").is_none());
}

#[test]
fn always_needs_the_same_dialog_and_a_yes_that_asks_no_more() {
    let prompt = codex_command();
    let shown = agent_dialog::fingerprint(&prompt);
    assert_eq!(check_always(&prompt, &shown, "2"), Ok("2".into()));
    assert!(check_always(&prompt, &shown, "1").is_err());
    assert!(check_always(&prompt, &shown, "3").is_err());
    assert!(check_always(&prompt, "0123456789abcdef", "2").is_err());
}
