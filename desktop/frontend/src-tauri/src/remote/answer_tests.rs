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
        approve: false,
    }
}

#[test]
fn a_plain_permission_prompt_offers_allow_and_deny() {
    assert_eq!(
        actions(&entry("claude_code_s1", STATUS_WAITING)),
        vec![ALLOW, DENY]
    );
    assert_eq!(
        actions(&entry("codex_s1", STATUS_WAITING)),
        vec![ALLOW, DENY]
    );
}

#[test]
fn forms_dialogs_and_other_agents_need_the_app() {
    let mut form = entry("claude_code_s1", STATUS_WAITING);
    form.form = true;
    let mut held = entry("claude_code_s1", STATUS_WAITING);
    held.held = true;
    assert!(actions(&form).is_empty());
    assert!(actions(&held).is_empty());
    assert!(actions(&entry("gemini_s1", STATUS_WAITING)).is_empty());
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
    assert_eq!(with_dialog(offered, Some(&json!({}))), vec![ALLOW, DENY]);
    assert_eq!(with_dialog(vec![REPLY], None), vec![REPLY]);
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
