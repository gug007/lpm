use super::*;
use crate::termrun::Run;

fn asked(device: &str, terminal: &str) {
    put(Wait {
        device: device.into(),
        project: "web".into(),
        terminal: terminal.into(),
        run: "1-0".into(),
        name: "go test".into(),
        ..Default::default()
    });
}

fn ended(how: End) -> Ended {
    let run = Run {
        run: "1-0".into(),
        name: "go test".into(),
        since: None,
    };
    Ended { run, how, at: 1 }
}

#[test]
fn each_computer_waits_for_itself() {
    asked(HERE, "desk-1");
    assert!(tell_when_waiting("desk-1".into()));
    assert!(!waits_by(&paired("d1"), "desk-1"));
    asked(&paired("d1"), "desk-1");
    assert!(cancel(HERE, "desk-1", ""));
    assert!(!tell_when_waiting("desk-1".into()));
    assert!(waits_by(&paired("d1"), "desk-1"));
    cancel(&paired("d1"), "desk-1", "");
}

#[test]
fn a_tab_closed_or_a_command_stopped_by_hand_is_no_news() {
    asked(HERE, "desk-2");
    assert!(ended_it(HERE, "desk-2", &ended(End::TabClosed)));
    assert!(!ended_it(HERE, "desk-2", &ended(End::Code(130))));
    typed_here("desk-2", "ls\r");
    assert!(!ended_it(HERE, "desk-2", &ended(End::Code(130))));
    typed_here("desk-2", "\u{3}");
    assert!(ended_it(HERE, "desk-2", &ended(End::Code(130))));
    assert!(ended_it(HERE, "desk-2", &ended(End::Code(0))));
    assert!(!ended_it(&paired("d1"), "desk-2", &ended(End::Code(130))));
    cancel(HERE, "desk-2", "");
}

#[test]
fn a_phone_still_hears_of_a_tab_closed_here() {
    assert!(!ended_it("phone-1", "desk-3", &ended(End::TabClosed)));
}

#[test]
fn ctrl_c_is_known_in_both_ways_it_is_sent() {
    assert!(is_ctrl_c("\u{3}"));
    assert!(is_ctrl_c("\u{1b}[99;5u"));
    assert!(!is_ctrl_c("c"));
}

#[test]
fn a_paired_computers_news_reads_as_the_frame_it_sends() {
    let frame = json!({ "t": DONE_FRAME, "project": "web", "terminal": "web-1",
        "title": "web", "body": "go test succeeded after 2m 14s.", "ts": 5, "tab": true });
    let news: News = serde_json::from_value(frame).unwrap();
    assert_eq!(news.body, "go test succeeded after 2m 14s.");
    assert!(news.tab);
}
