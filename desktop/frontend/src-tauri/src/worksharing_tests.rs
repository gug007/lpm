use super::*;
use std::collections::BTreeSet;

fn computer(name: &str) -> Computer {
    Computer::ready(name, name)
}

fn with(name: &str, change: impl Fn(&mut Computer)) -> Computer {
    let mut c = computer(name);
    change(&mut c);
    c
}

fn set(ids: &[&str]) -> BTreeSet<String> {
    ids.iter().map(|id| id.to_string()).collect()
}

fn rows(computers: &[Computer], choice: &Choice) -> Vec<SharingComputer> {
    listed(computers, choice, &[], |_| (true, ""))
}

fn other_system(c: &mut Computer) {
    c.platform = "plan9".into();
}

#[test]
fn each_computer_says_why_it_cant_take_work() {
    let none = Choice::default();
    let state = |change: &dyn Fn(&mut Computer)| state_of(&with("c", change), &none);
    assert_eq!(state(&|_| {}), READY);
    assert_eq!(state(&|c| c.connected = false), OFFLINE);
    assert_eq!(state(&|c| c.policy.run = false), NOT_ALLOWED);
    assert_eq!(state(&|c| c.takes_code = false), "needsUpdate");
    assert_eq!(state(&|c| c.platform = String::new()), "needsUpdate");
    let server = with("server", |c| {
        other_system(c);
        c.connected = false;
    });
    assert_eq!(state_of(&server, &none), OTHER_SYSTEM, "it never could");
    let chosen = Choice {
        anyway: set(&["server"]),
        ..Default::default()
    };
    assert_eq!(state_of(&server, &chosen), OFFLINE, "used anyway");
}

#[test]
fn this_computer_is_listed_first_with_what_each_one_runs() {
    let choice = Choice {
        off: set(&["mini"]),
        always: set(&["studio"]),
        ..Default::default()
    };
    let command = Command {
        id: 7,
        command: "npm test".into(),
        ran_ms: 1200,
    };
    let running = [("studio".to_string(), command.clone())];
    let computers = [computer("studio"), computer("mini")];
    let rows = listed(&computers, &choice, &running, |_| (true, "failed"));
    let seen: Vec<_> = rows
        .iter()
        .map(|r| (r.id.as_str(), r.on, r.always))
        .collect();
    assert_eq!(
        seen,
        [
            (HERE, true, false),
            ("studio", true, true),
            ("mini", false, false)
        ]
    );
    assert_eq!(rows[1].running, [command]);
    assert!(rows[0].running.is_empty());
    assert!(rows.iter().all(|r| !r.can_use && r.wake.is_empty()));
}

#[test]
fn a_computer_says_whether_something_can_be_done_about_it() {
    let computers = [
        computer("studio"),
        with("closed", |c| c.policy.run = false),
        with("server", other_system),
        with("old", |c| c.takes_code = false),
        with("asleep", |c| c.connected = false),
        with("away", |c| c.connected = false),
    ];
    let wake = |slug: &str| (slug != "away", "waking");
    let rows = listed(&computers, &Choice::default(), &[], wake);
    let can: Vec<_> = rows.iter().filter(|r| r.can_use).map(|r| &r.id).collect();
    assert_eq!(can, ["closed", "server", "asleep"]);
    let waking: Vec<_> = rows
        .iter()
        .filter(|r| !r.wake.is_empty())
        .map(|r| &r.id)
        .collect();
    assert_eq!(waking, ["asleep", "away"]);
}

#[test]
fn nothing_is_listed_until_another_computer_takes_commands() {
    let none = Choice::default();
    let closed = with("studio", |c| c.policy.run = false);
    assert!(rows(&[closed], &none).is_empty());
    assert!(rows(&[], &none).is_empty());
    let server = with("server", other_system);
    assert_eq!(rows(&[server], &none).len(), 2, "it may be used anyway");
    let gone = Choice {
        off: set(&["sold"]),
        ..Default::default()
    };
    assert!(rows(&[], &gone).is_empty());
    let here = Choice {
        off: set(&[HERE]),
        ..Default::default()
    };
    assert_eq!(
        rows(&[], &here).len(),
        1,
        "or it could never be switched back on"
    );
}

#[test]
fn an_agent_is_told_only_when_another_computer_can_take_work() {
    let none = Choice::default();
    let computers = [computer("Studio"), with("air", |c| c.connected = false)];
    let hint = hint_for(&computers, &none).unwrap();
    assert!(hint.starts_with(HINT) && !hint.contains('\n'), "{hint}");
    assert!(hint.contains("(this computer and Studio)"), "{hint}");
    assert!(hint.contains("more than about 2 minutes"), "{hint}");
    assert!(hint.contains("Don't pipe it") && hint.contains("`--last N`"), "{hint}");
    let off = |ids: &[&str]| Choice {
        off: set(ids),
        ..Default::default()
    };
    assert!(hint_for(&computers, &off(&["Studio"])).is_none());
    let there = hint_for(&computers, &off(&[HERE])).unwrap();
    assert!(there.contains("(Studio)"), "{there}");
    assert!(hint_for(&computers[1..], &none).is_none());
}
