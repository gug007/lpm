use super::*;

const MIN: Duration = Duration::from_secs(60);

fn stopped(why: Why, said: &str) -> Stopped {
    Stopped {
        id: "a".into(),
        name: "Support".into(),
        address: "support@gmail.com".into(),
        why,
        said: said.into(),
        closed: false,
    }
}

fn user(label: &str, paused: bool, any_account: bool) -> MailUser {
    MailUser::named(label, paused, any_account)
}

#[test]
fn a_refused_password_is_said_at_once_and_a_network_loss_only_once_it_lasts() {
    let mut failing = Failing::default();
    assert!(failing.lasted(Why::Password, true));
    assert!(failing.lasted(Why::Gone, true));
    assert!(!failing.lasted(Why::Unreachable, true));
    assert!(!failing.lasted(Why::Refused, true));
    failing.waited(30 * MIN, false);
    assert!(failing.lasted(Why::Refused, true));
    assert!(!failing.lasted(Why::Unreachable, true));
    failing.waited(30 * MIN, false);
    assert!(failing.lasted(Why::Unreachable, true));
}

#[test]
fn sleep_and_being_offline_start_the_count_again() {
    let mut failing = Failing::default();
    failing.waited(59 * MIN, false);
    failing.waited(MIN, true);
    assert!(!failing.lasted(Why::Unreachable, true));
    failing.waited(59 * MIN, false);
    assert!(!failing.lasted(Why::Unreachable, false));
    failing.waited(59 * MIN, false);
    assert!(!failing.lasted(Why::Unreachable, true));
}

#[test]
fn one_failure_is_news_once_until_its_password_is_refused() {
    let told = |why, closed| Some(Told { why, closed });
    assert!(is_news(None, Why::Unreachable));
    assert!(!is_news(told(Why::Unreachable, false), Why::Refused));
    assert!(!is_news(told(Why::Password, true), Why::Password));
    assert!(!is_news(told(Why::Password, false), Why::Unreachable));
    assert!(is_news(told(Why::Unreachable, true), Why::Password));
}

#[test]
fn a_notice_says_why_and_which_automations_wait() {
    let users = [
        user("Triage support mail", false, false),
        user("File invoices", true, false),
    ];
    assert_eq!(
        text(&stopped(Why::Password, ""), &users, true),
        "Gmail no longer accepts its app password. Triage support mail won't start until you fix it."
    );
    assert_eq!(
        text(
            &stopped(Why::Refused, "Gmail said: Too many connections"),
            &users[..1],
            true
        ),
        "Gmail said: Too many connections. Triage support mail won't start until it listens again."
    );
    assert_eq!(
        text(&stopped(Why::Gone, ""), &users[1..], true),
        "lpm no longer has its app password."
    );
}

#[test]
fn an_automation_for_any_account_only_misses_this_ones_mail() {
    let users = [user("Digest", false, true)];
    let why = stopped(Why::Password, "");
    assert!(
        text(&why, &users, true).ends_with("Digest won't start from its mail until you fix it.")
    );
    assert!(text(&why, &users, false).ends_with("Digest won't start until you fix it."));
}

#[test]
fn many_automations_are_counted_after_the_first_two() {
    assert_eq!(named(&["A", "B"]), "A and B");
    assert_eq!(named(&["A", "B", "C"]), "A, B and C");
    assert_eq!(named(&["A", "B", "C", "D"]), "A, B and 2 more");
}
