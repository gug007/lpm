use super::*;

fn failed(e: mail_imap::Error) -> (Trouble, Duration) {
    match Ended::from(e) {
        Ended::Failed(trouble, pause) => (trouble, pause),
        Ended::Slept => panic!("a failure isn't a sleep"),
    }
}

#[test]
fn only_a_password_gmail_turned_down_asks_to_sign_in_again() {
    let (trouble, pause) = failed(mail_imap::Error::WrongPassword);
    assert!(trouble.why.new_password_fixes());
    assert_eq!(pause, REFUSED_PAUSE);

    let (trouble, pause) = failed(mail_imap::Error::Refused("Too many connections".into()));
    assert!(!trouble.why.new_password_fixes());
    assert_eq!(trouble.text, "Gmail said: Too many connections");
    assert_eq!(pause, REFUSED_PAUSE);

    let (trouble, _) = failed(mail_imap::Error::Said("System error".into()));
    assert_eq!(trouble.why, Why::Refused);

    let (trouble, pause) = failed(mail_imap::Error::Broken(
        "Can't reach Gmail: offline".into(),
    ));
    assert_eq!(trouble.why, Why::Unreachable);
    assert!(!trouble.why.new_password_fixes());
    assert_eq!(pause, Duration::ZERO);
}

#[test]
fn a_new_app_password_clears_what_the_old_one_failed_with_at_once() {
    let id = "signed-in-again";
    let (trouble, _) = failed(mail_imap::Error::WrongPassword);
    states()
        .lock()
        .unwrap()
        .insert(id.into(), (7, State::Problem(trouble.clone())));
    assert_eq!(state(id), ("problem", Some(trouble)));
    signed_in_again(id);
    assert_eq!(state(id), ("connecting", None));
    states().lock().unwrap().remove(id);
}

#[test]
fn an_account_no_automation_wants_stays_off_after_signing_in() {
    signed_in_again("nobody-listens");
    assert_eq!(state("nobody-listens"), ("off", None));
}
