use super::*;

fn entry(key: &str, value: &str) -> StatusEntry {
    StatusEntry {
        key: key.into(),
        value: value.into(),
        pane_id: "term-1".into(),
        timestamp: 100,
        ..Default::default()
    }
}

fn request(action: &str) -> Request {
    Request {
        project: "web".into(),
        terminal: "term-1".into(),
        key: "claude_code_s1".into(),
        ts: 100,
        action: action.into(),
        text: String::new(),
        option: String::new(),
        dialog: String::new(),
        form: None,
        mcp_form: None,
        approve: false,
        start: false,
    }
}

#[test]
fn a_plain_permission_prompt_offers_allow_deny_and_what_to_do_instead() {
    assert_eq!(
        actions(&entry("claude_code_s1", STATUS_WAITING)),
        vec![ALLOW, DENY, INPUT]
    );
    assert_eq!(
        actions(&entry("codex_s1", STATUS_WAITING)),
        vec![ALLOW, DENY, INPUT]
    );
}

#[test]
fn a_question_form_offers_its_choices_and_its_text_box() {
    let mut form = entry("claude_code_s1", STATUS_WAITING);
    form.form = true;
    assert_eq!(actions(&form), vec![PICK, INPUT]);
    assert!(reads_dialog(&actions(&form)) && offers_choices(&actions(&form)));
    assert!(!offers_allow(&actions(&form)));
}

#[test]
fn mcp_dialogs_and_other_agents_need_the_app() {
    let mut held = entry("claude_code_s1", STATUS_WAITING);
    held.held = true;
    held.form = true;
    assert!(actions(&held).is_empty());
    assert!(actions(&entry("gemini_s1", STATUS_WAITING)).is_empty());
    let mut script = entry("lpm_job", STATUS_WAITING);
    script.form = true;
    assert!(actions(&script).is_empty());
}

#[test]
fn a_finished_agent_takes_a_reply_and_an_error_takes_nothing() {
    assert_eq!(actions(&entry("claude_code_s1", STATUS_DONE)), vec![REPLY]);
    assert!(actions(&entry("claude_code_s1", crate::status::STATUS_ERROR)).is_empty());
    assert!(actions(&entry("lpm_job", STATUS_DONE)).is_empty());
}

#[test]
fn allow_and_deny_need_a_dialog_read_off_the_screen() {
    let offered = actions(&entry("claude_code_s1", STATUS_WAITING));
    assert!(with_dialog(offered.clone(), None).is_empty());
    assert!(with_dialog(offered.clone(), Some(&json!({}))).is_empty());
    assert_eq!(
        with_dialog(offered.clone(), Some(&json!({ "allowKey": "1" }))),
        vec![ALLOW, DENY]
    );
    assert_eq!(
        with_dialog(offered, Some(&json!({ "allowKey": "1", "inputKey": "2" }))),
        vec![ALLOW, DENY, INPUT]
    );
    assert_eq!(with_dialog(vec![REPLY], None), vec![REPLY]);
}

#[test]
fn choices_need_the_choices_read_and_a_written_answer_its_box() {
    let offered = vec![PICK, INPUT];
    assert!(with_dialog(offered.clone(), None).is_empty());
    let picks = json!({ "choices": [{ "key": "1", "label": "Red" }] });
    assert_eq!(with_dialog(offered.clone(), Some(&picks)), vec![PICK]);
    let mut both = picks.clone();
    both["inputKey"] = json!("4");
    assert_eq!(with_dialog(offered, Some(&both)), vec![PICK, INPUT]);
}

#[test]
fn allow_needs_the_same_report_still_open() {
    let open = [entry("claude_code_s1", STATUS_WAITING)];
    assert!(prompt_still_open(&open, &request(ALLOW)).is_ok());

    let mut later = entry("claude_code_s1", STATUS_WAITING);
    later.timestamp = 200;
    assert!(prompt_still_open(&[later], &request(ALLOW)).is_err());
    assert!(prompt_still_open(&[entry("claude_code_s1", "Running")], &request(ALLOW)).is_err());
    assert!(prompt_still_open(&[], &request(DENY)).is_err());
    let open = [entry("claude_code_s1", STATUS_WAITING)];
    assert!(prompt_still_open(&open, &request(INPUT)).is_ok());
}

#[test]
fn a_question_before_the_agent_starts_is_answered_while_nothing_waits_on_its_tab() {
    assert!(nothing_waits(&[], "term-1").is_ok());
    assert!(nothing_waits(&[entry("claude_code_s1", "Running")], "term-1").is_ok());
    let waiting = [entry("claude_code_s1", STATUS_WAITING)];
    assert!(nothing_waits(&waiting, "term-1").is_err());
    assert!(nothing_waits(&waiting, "term-2").is_ok());
    for action in [PICK, FORM, INPUT] {
        let mut start = request(action);
        (start.key, start.ts, start.start) = (String::new(), 0, true);
        assert!(
            still_asked(&[], &start).is_ok(),
            "{action} before the agent starts"
        );
        assert!(
            still_asked(&waiting, &start).is_err(),
            "{action} once a report waits"
        );
        start.start = false;
        assert!(still_asked(&[], &start).is_err(), "{action} with no report");
    }
}

#[test]
fn a_question_form_takes_picks_typed_answers_and_form_moves() {
    let mut form = entry("claude_code_s1", STATUS_WAITING);
    form.form = true;
    for action in [PICK, FORM, INPUT] {
        assert!(
            prompt_still_open(std::slice::from_ref(&form), &request(action)).is_ok(),
            "{action} on an open question form"
        );
    }
    let gemini = StatusEntry {
        key: "gemini_s1".into(),
        ..entry("gemini_s1", STATUS_WAITING)
    };
    let mut asked = request(INPUT);
    asked.key = "gemini_s1".into();
    assert!(prompt_still_open(&[gemini], &asked).is_ok());
    assert!(prompt_still_open(&[form], &request(ALLOW)).is_err());
}

#[test]
fn a_reply_waits_for_an_idle_agent() {
    assert!(ready_for_reply(&[entry("claude_code_s1", STATUS_DONE)], "term-1").is_ok());
    assert!(ready_for_reply(&[], "term-1").is_ok());
    assert!(ready_for_reply(&[entry("claude_code_s1", STATUS_WAITING)], "term-1").is_err());
    assert!(ready_for_reply(&[entry("claude_code_s1", "Running")], "term-1").is_err());
    assert!(ready_for_reply(&[entry("claude_code_s1", "Running")], "term-2").is_ok());
}

#[test]
fn a_reply_needs_the_agent_still_in_the_tab() {
    let done = [entry("claude_code_s1", STATUS_DONE)];
    let reply = request(REPLY);
    assert!(agent_still_there(Some(false), &[], &reply).is_ok());
    assert!(agent_still_there(Some(true), &done, &reply).is_err());

    assert!(agent_still_there(None, &done, &reply).is_ok());
    assert!(agent_still_there(None, &[], &reply).is_err());
    let mut later = entry("claude_code_s1", STATUS_DONE);
    later.timestamp = 200;
    assert!(agent_still_there(None, &[later], &reply).is_err());
    let mut other_tab = entry("claude_code_s1", STATUS_DONE);
    other_tab.pane_id = "term-2".into();
    assert!(agent_still_there(None, &[other_tab], &reply).is_err());
}

#[test]
fn reply_text_is_trimmed_and_bounded() {
    assert_eq!(reply_text("  ship it \n").unwrap(), "ship it");
    assert!(reply_text("   ").is_err());
    assert!(reply_text(&"x".repeat(MAX_REPLY_CHARS + 1)).is_err());
}

#[test]
fn a_space_goes_after_what_would_take_the_enter() {
    let path = "It is in C:\\work\\";
    assert!(takes_enter(Some("claude"), path));
    assert!(!takes_enter(Some("codex"), path));
    assert!(!takes_enter(Some("claude"), "It is in C:\\work"));
    assert!(takes_enter(Some("opencode"), "Look at @src/cart.ts"));
    assert!(!takes_enter(Some("claude"), "Look at @src/cart.ts"));
}

#[test]
fn a_prompt_that_ends_in_a_file_would_open_opencodes_list() {
    for body in ["Fix @src/a.ts", "@a", "First\r@b"] {
        assert!(ends_in_mention(body), "{body}");
    }
    for body in [
        "Fix @src/a.ts now",
        "Fix @src/a.ts ",
        "Mail a@b.co",
        "/tmp/a@2x.png",
        "",
    ] {
        assert!(!ends_in_mention(body), "{body}");
    }
}
