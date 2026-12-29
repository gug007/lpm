use super::event_happening::Mail;
use super::event_issues::Issue;
use super::*;

fn said(kind: EventKind, set: impl FnOnce(&mut Happening)) -> String {
    let mut h = Happening::new(kind, "web");
    set(&mut h);
    words(&h)
}

#[test]
fn an_event_says_what_it_was_about() {
    assert_eq!(
        said(EventKind::CiFailed, |h| h.branch =
            "feat/billing-flow".into()),
        "CI failed on feat/billing-flow"
    );
    assert_eq!(
        said(EventKind::ServiceCrashed, |h| h.service = "api".into()),
        "api crashed"
    );
    assert_eq!(
        said(EventKind::PrOpened, |h| h.pull = Some(212)),
        "PR #212 opened"
    );
    assert_eq!(
        said(EventKind::PrReviewed, |h| {
            h.pull = Some(14);
            h.url = "https://gitlab.com/o/r/-/merge_requests/14".into();
        }),
        "MR !14 reviewed"
    );
    let issue = |labels: &[&str]| {
        Some(Box::new(Issue {
            number: 431,
            labels: labels.iter().map(|l| l.to_string()).collect(),
            ..Issue::default()
        }))
    };
    assert_eq!(
        said(EventKind::IssueLabeled, |h| h.issue =
            issue(&["bug", "agent"])),
        "Issue #431 labeled bug, agent"
    );
    assert_eq!(
        said(EventKind::IssueAssigned, |h| h.issue = issue(&[])),
        "Issue #431 assigned to you"
    );
}

#[test]
fn a_mail_says_who_sent_it_and_its_subject_on_one_short_line() {
    let mail = |from: &str, subject: &str| {
        said(EventKind::MailReceived, |h| {
            h.mail = Some(Box::new(Mail {
                from: from.into(),
                subject: subject.into(),
                ..Mail::default()
            }))
        })
    };
    assert_eq!(
        mail("\"Ana Ruiz\" <ana@example.com>", "Invoice 1042"),
        "Email from Ana Ruiz: Invoice 1042"
    );
    assert_eq!(mail("<ana@example.com>", ""), "Email from ana@example.com");
    let long = mail("Ana", &"very\nlong ".repeat(40));
    assert!(!long.contains('\n') && long.chars().count() == MOST + 1);
}

#[test]
fn a_run_started_by_hand_says_so_and_one_on_its_schedule_says_nothing() {
    assert_eq!(of(Trigger::Manual, "web/none").as_deref(), Some(BY_HAND));
    assert_eq!(of(Trigger::Schedule, "web/none"), None);
    assert_eq!(of(Trigger::Event, "web/none"), None);
}

#[test]
fn a_run_keeps_what_started_it_in_the_history_and_while_it_goes() {
    let entry = HistoryEntry {
        started_by: Some("CI failed on main".into()),
        ..HistoryEntry::default()
    };
    assert_eq!(json!(entry)["startedBy"], json!("CI failed on main"));
    assert!(json!(HistoryEntry::default()).get("startedBy").is_none());
    let run = ActiveRun {
        started_by: Some(BY_HAND.into()),
        ..ActiveRun::default()
    };
    let landed = orphan_entry(&run, "", false, false, Some(true), 5, Some(5));
    assert_eq!(landed.started_by.as_deref(), Some(BY_HAND));
}
