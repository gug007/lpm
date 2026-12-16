use super::*;

fn computer(name: &str) -> Computer {
    Computer::ready(name, name)
}

#[test]
fn a_computer_switched_off_stays_off_for_that_project_alone() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("work-sharing.json");
    switch(&file, "web", "studio", false).unwrap();
    switch(&file, "web", HERE, false).unwrap();
    switch(&file, "api", "studio", false).unwrap();
    switch(&file, "web", HERE, true).unwrap();
    let all = load(&file);
    assert_eq!(all["web"], BTreeSet::from(["studio".to_string()]));
    assert_eq!(all["api"], BTreeSet::from(["studio".to_string()]));
    switch(&file, "api", "studio", true).unwrap();
    assert!(!load(&file).contains_key("api"), "nothing left to keep");
}

#[test]
fn each_computer_says_why_it_cant_take_work() {
    let with = |change: &dyn Fn(&mut Computer)| {
        let mut c = computer("c");
        change(&mut c);
        state_of(&c)
    };
    assert_eq!(with(&|_| {}), READY);
    assert_eq!(with(&|c| c.connected = false), "offline");
    assert_eq!(with(&|c| c.policy.run = false), "notAllowed");
    assert_eq!(with(&|c| c.takes_code = false), "needsUpdate");
    assert_eq!(with(&|c| c.platform = String::new()), "needsUpdate");
    let server = |c: &mut Computer| {
        c.platform = "plan9".into();
        c.connected = false;
    };
    assert_eq!(with(&server), "otherSystem", "it never could");
}

#[test]
fn this_computer_is_listed_first_with_what_each_one_runs() {
    let off = BTreeSet::from(["mini".to_string()]);
    let running = |id: &str| match id {
        "studio" => vec!["npm test".to_string()],
        _ => Vec::new(),
    };
    let rows = listed(&[computer("studio"), computer("mini")], &off, running);
    let seen: Vec<_> = rows.iter().map(|r| (r.id.as_str(), r.on)).collect();
    assert_eq!(seen, [(HERE, true), ("studio", true), ("mini", false)]);
    assert_eq!(rows[1].running, ["npm test"]);
}

#[test]
fn nothing_is_listed_until_another_computer_takes_commands() {
    let mut closed = computer("studio");
    closed.policy.run = false;
    let none = BTreeSet::new();
    assert!(listed(&[closed], &none, |_| Vec::new()).is_empty());
    assert!(listed(&[], &none, |_| Vec::new()).is_empty());
    let mut server = computer("server");
    server.platform = "plan9".into();
    assert!(listed(&[server], &none, |_| Vec::new()).is_empty());
    let gone = BTreeSet::from(["sold".to_string()]);
    assert!(listed(&[], &gone, |_| Vec::new()).is_empty());
    let off = BTreeSet::from([HERE.to_string()]);
    let rows = listed(&[], &off, |_| Vec::new());
    assert_eq!(rows.len(), 1, "or it could never be switched back on");
}
