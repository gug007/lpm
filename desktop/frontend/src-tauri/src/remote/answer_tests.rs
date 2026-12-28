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
    let stopped = [entry("claude_code_s1", STATUS_ERROR)];
    assert!(agent_still_there(None, &stopped, &reply).is_ok());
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

const SIZE: (u16, u16) = (80, 24);
const COLOR: &str = "  Which color should the button be?\n\n  MARK 1. Red\n    2. Blue";
const CUT_OFF: &str =
    "  Which color should the button be?\n\n  MARK 1. Red\n    2. Blue\n  ↑ 6 more lines";
const HELD: &str =
    "\n\n  Send or clear your message to answer · ctrl+s to stash\nRULE\n❯ half a thought\nRULE";
const FREE: &str = "\n\n  ↑/↓ to navigate · enter to select · esc to cancel";

fn show(hub: &RemoteHub, asked: &str, mark: &str, below: &str) {
    show_on(hub, "term-1", asked, mark, below);
}

fn show_on(hub: &RemoteHub, terminal: &str, asked: &str, mark: &str, below: &str) {
    let rows = format!(
        "RULE\n  Ask · Color\n\n{}{below}",
        asked.replace("MARK", mark)
    );
    let rows = rows
        .replace("RULE", &"─".repeat(SIZE.0 as usize))
        .replace('\n', "\r\n");
    hub.ring_push(terminal, &format!("\x1b[2J\x1b[H{rows}"), SIZE);
}

fn id_on_screen(hub: &RemoteHub) -> String {
    let dialog = super::super::dialog::on_screen(hub, "term-1").expect("a question on screen");
    crate::agent_dialog::fingerprint(&dialog)
}

/// What `r` types to make way while Claude asks `asked` over a half-written
/// message, and whether it was let through.
fn made_way(asked: &str, entries: &[StatusEntry], r: &Request) -> (Vec<String>, bool) {
    let hub = RemoteHub::default();
    show(&hub, asked, " ", HELD);
    let pressed = std::cell::RefCell::new(Vec::new());
    let done = make_way(&hub, entries, r, |keys| {
        pressed.borrow_mut().push(keys.to_string());
        show(&hub, COLOR, "❯", FREE);
        Ok(())
    });
    (pressed.into_inner(), done.is_ok())
}

fn color_id() -> String {
    let hub = RemoteHub::default();
    show(&hub, COLOR, "❯", FREE);
    id_on_screen(&hub)
}

#[test]
fn an_answer_makes_way_for_itself_while_its_question_is_asked() {
    let open = [entry("claude_code_s1", STATUS_WAITING)];
    let away = vec![crate::agent_dialog::PUT_AWAY.to_string()];
    let mut pick = request(PICK);
    pick.dialog = color_id();
    assert_eq!(made_way(COLOR, &open, &pick), (away.clone(), true));
    assert_eq!(made_way(COLOR, &open, &request(DENY)), (away.clone(), true));
    // Cut off by a short screen, it reads as another until it's drawn whole.
    assert_eq!(made_way(CUT_OFF, &open, &pick), (away, true));
}

#[test]
fn a_late_answer_leaves_the_text_in_the_message_box() {
    let mut later = entry("claude_code_s1", STATUS_WAITING);
    later.timestamp = 200;
    for action in [ALLOW, DENY, ALWAYS, PICK, FORM, INPUT, MCP_FORM, "new"] {
        let r = request(action);
        assert_eq!(
            made_way(COLOR, &[later.clone()], &r),
            (vec![], false),
            "{action}"
        );
        assert_eq!(
            made_way(COLOR, &[], &r),
            (vec![], false),
            "{action}, all answered"
        );
    }
}

#[test]
fn an_answer_to_the_question_before_leaves_the_text_in_the_message_box() {
    let open = [entry("claude_code_s1", STATUS_WAITING)];
    let mut pick = request(PICK);
    pick.dialog = "the size asked before".into();
    assert_eq!(made_way(COLOR, &open, &pick), (vec![], false));
}

// An older phone's Deny names no question: the text went out of the box before the
// answer was refused.
#[test]
fn an_older_phones_late_deny_leaves_the_text_in_the_message_box() {
    let mut open = entry("claude_code_s1", STATUS_WAITING);
    open.pane_id = "older-deny".into();
    let mut deny = request(DENY);
    deny.terminal = "older-deny".into();
    let hub = RemoteHub::default();
    let pressed = std::cell::RefCell::new(Vec::new());
    let press = |keys: &str| {
        pressed.borrow_mut().push(keys.to_string());
        show_on(&hub, &deny.terminal, COLOR, "❯", FREE);
        Ok(())
    };

    show_on(&hub, &deny.terminal, COLOR, " ", HELD);
    let told = json!({ "id": "the size asked before" });
    super::super::alerted::note(&deny.terminal, deny.ts, &told);
    assert!(make_way(&hub, &[open.clone()], &deny, press).is_err());
    assert!(pressed.borrow().is_empty());

    super::super::alerted::note(&deny.terminal, deny.ts, &json!({ "id": color_id() }));
    assert_eq!(make_way(&hub, &[open], &deny, press), Ok(()));
    assert_eq!(*pressed.borrow(), [crate::agent_dialog::PUT_AWAY]);
}

// Everything past the first 1,000 characters was left out without a word.
#[test]
fn an_answer_too_long_is_refused_before_anything_is_typed() {
    let open = [entry("claude_code_s1", STATUS_WAITING)];
    let mut written = request(INPUT);
    written.dialog = color_id();
    written.text = format!(" {} ", "é".repeat(1000));
    assert!(
        made_way(COLOR, &open, &written).1,
        "spaces at its ends don't count"
    );
    written.text = "é".repeat(1001);
    assert_eq!(made_way(COLOR, &open, &written), (vec![], false));
    assert_eq!(
        make_way(&RemoteHub::default(), &open, &written, |_| Ok(())),
        Err("That answer is too long. Keep it under 1,000 characters.".into())
    );

    let mut note = request(FORM);
    note.form = Some(crate::agent_dialog::FormAction::Note {
        text: "a".repeat(1001),
    });
    assert_eq!(
        make_way(&RemoteHub::default(), &open, &note, |_| Ok(())),
        Err("That note is too long. Keep it under 1,000 characters.".into())
    );

    let mut form = request(MCP_FORM);
    form.mcp_form = Some(crate::agent_dialog::McpFormAction::Text {
        text: "a".repeat(1001),
    });
    let mut held = open[0].clone();
    held.held = true;
    held.form = true;
    assert_eq!(
        make_way(&RemoteHub::default(), &[held], &form, |_| Ok(())),
        Err("That answer is too long. Keep it under 1,000 characters.".into())
    );
}
