use super::*;
use crate::agentfiles::Policy;

fn computer(name: &str, runs: bool, run: bool) -> Computer {
    Computer {
        slug: format!("{name}-slug"),
        name: name.into(),
        connected: true,
        supported: true,
        runs,
        takes_code: runs,
        policy: Policy {
            run,
            ..Default::default()
        },
        platform: "macos".into(),
        home: String::new(),
    }
}

#[test]
fn the_folder_rides_after_the_computers_name() {
    assert_eq!(split_on("mini"), ("mini", ""));
    assert_eq!(split_on("mini:~/Projects/app"), ("mini", "~/Projects/app"));
    assert_eq!(split_on("pc:C:\\Users\\me"), ("pc", "C:\\Users\\me"));
}

#[test]
fn a_command_starts_in_the_home_folder_unless_one_is_named() {
    let (c, cwd) = target("studio", vec![computer("Studio", true, true)]).unwrap();
    assert_eq!((c.name.as_str(), cwd.as_str()), ("Studio", "~"));
    let (_, cwd) = target("stu:/srv/app", vec![computer("Studio", true, true)]).unwrap();
    assert_eq!(cwd, "/srv/app");
}

#[test]
fn a_computer_that_allows_no_commands_says_where_to_allow_them() {
    let err = target("studio", vec![computer("Studio", true, false)]).unwrap_err();
    assert!(err.why.contains("Settings → Connections → Studio"), "{err:?}");
    let err = target("studio", vec![computer("Studio", false, true)]).unwrap_err();
    assert!(err.why.contains("newer lpm"), "{err:?}");
    let err = target("nas", vec![computer("Studio", true, true)]).unwrap_err();
    assert!(err.usage, "{err:?}");
    assert!(target(":~/x", vec![computer("Studio", true, true)]).is_err());
}

#[test]
fn a_command_that_takes_its_code_along_names_no_folder_there() {
    let studio = || vec![computer("Studio", true, true)];
    assert_eq!(code_target("studio", studio()).unwrap().name, "Studio");
    let err = code_target("studio:~/app", studio()).unwrap_err();
    assert!(err.why.contains("leave the path off"), "{err:?}");
    let mut old = computer("Studio", true, true);
    old.takes_code = false;
    let err = code_target("studio", vec![old]).unwrap_err();
    assert!(err.why.contains("newer lpm"), "{err:?}");
}

#[test]
fn a_waiting_command_hears_what_goes_first() {
    let (tx, rx) = channel();
    running().lock().unwrap().insert("q1".into(), tx);
    route_state(&json!({ "id": "q1", "state": "queued", "behind": "./gradlew check" }));
    route_state(&json!({ "id": "q1", "state": "later", "behind": "x" }));
    route_state(&json!({ "id": "q1", "state": "started" }));
    running().lock().unwrap().remove("q1");
    assert!(matches!(rx.try_recv(), Ok(Event::Queued(b)) if b == "./gradlew check"));
    assert!(matches!(rx.try_recv(), Ok(Event::Started)));
    assert!(rx.try_recv().is_err());
}

#[test]
fn output_reaches_the_waiting_command_only() {
    let (tx, rx) = channel();
    running().lock().unwrap().insert("x1".into(), tx);
    route_output(&json!({ "id": "x1", "s": "e", "d": B64.encode(b"boom\n") }));
    route_output(&json!({ "id": "other", "s": "o", "d": B64.encode(b"no") }));
    running().lock().unwrap().remove("x1");
    match rx.try_recv() {
        Ok(Event::Out(stream, bytes)) => {
            assert_eq!((stream, bytes), ("err", b"boom\n".to_vec()))
        }
        _ => panic!("expected the output"),
    }
    assert!(rx.try_recv().is_err());
}

#[test]
fn what_is_not_the_commands_own_output_says_so() {
    let (tx, rx) = channel();
    running().lock().unwrap().insert("s1".into(), tx);
    for of in ["setup", "note", "later"] {
        route_output(&json!({ "id": "s1", "s": "e", "of": of, "d": B64.encode(b"x") }));
    }
    running().lock().unwrap().remove("s1");
    let streams: Vec<_> = rx
        .try_iter()
        .filter_map(|event| match event {
            Event::Out(stream, _) => Some(stream),
            _ => None,
        })
        .collect();
    assert_eq!(streams, ["setup", "note", "err"]);
}
