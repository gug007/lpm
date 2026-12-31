use super::*;
use crate::workchoice::Choice;

fn computer(name: &str) -> Computer {
    Computer::ready(&format!("{name}-slug"), name)
}

fn set(slugs: &[&str]) -> BTreeSet<String> {
    slugs.iter().map(|s| s.to_string()).collect()
}

#[test]
fn a_command_only_goes_where_it_may_and_could_run() {
    let with = |name: &str, change: &dyn Fn(&mut Computer)| {
        let mut c = computer(name);
        change(&mut c);
        c
    };
    let all = vec![
        with("offline", &|c| c.connected = false),
        with("closed", &|c| c.policy.run = false),
        with("old", &|c| c.takes_code = false),
        with("server", &|c| c.platform = "plan9".into()),
        with("chosen", &|c| c.platform = "plan9".into()),
        computer("studio"),
        computer("mini"),
    ];
    let choice = Choice {
        off: set(&["mini-slug"]),
        anyway: set(&["chosen-slug"]),
        ..Default::default()
    };
    let names: Vec<_> = others(all, &choice).into_iter().map(|c| c.name).collect();
    assert_eq!(names, ["chosen", "studio"]);
}

#[test]
fn a_busy_word_reaches_only_the_run_that_waits_for_that_turn() {
    let (tx, rx) = channel();
    let place = Place::of(Some(computer("studio")));
    let entry = Waiting {
        place: place.clone(),
        busy: Box::new(move |why| tx.send(why).unwrap()),
    };
    waiting().lock().unwrap().insert("t1".into(), entry);
    route_busy("other", true);
    assert!(place.is_another_that_can());
    route_busy("t1", true);
    assert!(!place.is_another_that_can(), "short of memory");
    route_busy("t1", false);
    assert!(place.is_another_that_can(), "only behind another run");
    waiting().lock().unwrap().remove("t1");
    let told: Vec<_> = rx.try_iter().collect();
    assert_eq!(told, [Why::Room, Why::Busy]);
    place.gone.store(true, Ordering::SeqCst);
    assert!(!place.is_another_that_can());
    assert!(!Place::of(None).is_another_that_can(), "this one");
}
