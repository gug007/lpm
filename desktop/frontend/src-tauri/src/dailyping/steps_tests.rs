use super::*;
use std::cell::RefCell;

fn day(s: &str) -> NaiveDate {
    NaiveDate::parse_from_str(s, "%Y-%m-%d").unwrap()
}

const BASE_URL: &str = "https://p.example/ping";

fn fresh(today: &str) -> tempfile::TempDir {
    let dir = tempfile::tempdir().unwrap();
    std::fs::write(
        dir.path().join(super::super::STAMP_FILE),
        format!(r#"{{"installed":"{today}"}}"#),
    )
    .unwrap();
    dir
}

fn sent_by(dir: &Path, step: Step, today: &str, up: bool) -> Vec<String> {
    let sent = RefCell::new(Vec::new());
    record(dir, BASE_URL, step, day(today), |url: &Url| {
        sent.borrow_mut().push(url.to_string());
        up
    });
    sent.into_inner()
}

#[test]
fn only_a_new_install_tracks_its_first_steps() {
    let today = day("2026-12-01");
    assert!(begin(today, None, today).tracked);
    assert!(begin(day("2026-11-30"), Some(day("2026-11-30")), today).tracked);
    assert!(!begin(day("2026-11-29"), None, today).tracked);
    assert!(!begin(today, Some(day("2026-11-20")), today).tracked);
}

#[test]
fn a_step_is_sent_once_with_the_install_age() {
    let dir = fresh("2026-11-30");
    assert_eq!(
        sent_by(dir.path(), Step::Service, "2026-12-01", true),
        [format!(
            "https://p.example/step?v={}&os={}&step=service&age=1",
            crate::commands_real::get_version(),
            std::env::consts::OS
        )]
    );
    assert!(sent_by(dir.path(), Step::Service, "2026-12-02", true).is_empty());
    assert_eq!(
        taken(dir.path(), day("2026-12-02")).as_deref(),
        Some("service")
    );

    sent_by(dir.path(), Step::Project, "2026-12-02", true);
    assert_eq!(
        taken(dir.path(), day("2026-12-02")).as_deref(),
        Some("service,project")
    );
}

#[test]
fn a_step_that_could_not_go_waits_for_the_next_try() {
    let dir = fresh("2026-12-01");
    assert_eq!(
        sent_by(dir.path(), Step::Agent, "2026-12-01", false).len(),
        1
    );
    assert_eq!(
        taken(dir.path(), day("2026-12-01")).as_deref(),
        Some("agent")
    );

    let sent = RefCell::new(Vec::new());
    flush(dir.path(), BASE_URL, |url: &Url| {
        sent.borrow_mut()
            .push(url.query().unwrap_or_default().to_string());
        true
    });
    assert_eq!(sent.borrow().len(), 1);
    assert!(sent.borrow()[0].ends_with("step=agent&age=0"));

    flush(dir.path(), BASE_URL, |_: &Url| panic!("sent twice"));
}

#[test]
fn an_install_from_before_sends_no_steps() {
    let dir = tempfile::tempdir().unwrap();
    std::fs::write(
        dir.path().join(super::super::STAMP_FILE),
        r#"{"last":"2026-11-28","installed":"2026-10-02"}"#,
    )
    .unwrap();
    assert!(sent_by(dir.path(), Step::Project, "2026-12-01", true).is_empty());
    assert_eq!(taken(dir.path(), day("2026-12-01")), None);
}

#[test]
fn only_a_key_press_counts_as_typing() {
    for data in ["a", "7", "é"] {
        assert!(keystroke(data), "{data:?}");
    }
    for data in ["\r", "\x1b[I", "ls\n", "\u{0}HEX:c3a9", ""] {
        assert!(!keystroke(data), "{data:?}");
    }
}
