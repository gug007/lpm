use super::*;
use crate::disk::Group;
use std::cell::RefCell;

const DAYS: u64 = 24 * 60 * 60;

fn weekly() -> Plan {
    Plan::chosen(&serde_json::json!({ SETTINGS_KEY: { "on": true, "unusedDays": 7 } })).unwrap()
}

fn item(id: &str, used_days_ago: Option<u64>, tick: bool) -> Item {
    Item {
        used_at: used_days_ago.map(|days| now() - days * DAYS),
        tick,
        ..Item::new(id.into(), Group::Build, id, super::super::WORTH_LISTING)
    }
}

fn places(ids: &[&str]) -> VecDeque<Place> {
    ids.iter().map(|id| Place::new(*id, *id)).collect()
}

fn run(kept: &mut Kept, left: &mut VecDeque<Place>, most: usize) -> (bool, Vec<String>) {
    let cleaned = RefCell::new(Vec::new());
    let over = clean_up(
        &weekly(),
        Why::Due,
        kept,
        left,
        &Disk {
            goes_on: &|| cleaned.borrow().len() < most,
            is_low: &|| false,
            look: &|place| {
                Look::of(match place {
                    "a" => vec![item("a-old", Some(8), true), item("a-new", Some(6), true)],
                    "b" => vec![item("b-kept", Some(90), false), item("b-odd", None, true)],
                    "whole" => vec![
                        item("whole", Some(30), true),
                        Item {
                            within: Some("whole".into()),
                            ..item("part", Some(30), true)
                        },
                    ],
                    _ => vec![item("c-old", Some(30), true)],
                })
            },
            picked: &|item| item.tick,
            clean: &|item| {
                cleaned.borrow_mut().push(item.id.clone());
                Cleaned {
                    freed: 5,
                    ..Cleaned::default()
                }
            },
            save: &|_| {},
        },
    );
    (over, cleaned.into_inner())
}

#[test]
fn does_not_look_where_only_what_is_gone_for_good_is() {
    let mut left = places(&["a", "c"]);
    left.push_front(Place::for_good("simulators", "Simulators"));
    let (over, cleaned) = run(&mut Kept::default(), &mut left, 9);
    assert!(over);
    assert_eq!(cleaned, ["a-old", "c-old"]);
}

#[test]
fn a_part_of_what_is_gone_is_not_cleaned_as_well() {
    let (_, cleaned) = run(&mut Kept::default(), &mut places(&["whole", "c"]), 9);
    assert_eq!(cleaned, ["whole", "c-old"]);
}

#[test]
fn cleans_only_what_the_page_ticks_and_nobody_used_for_long() {
    let mut kept = Kept::default();
    let (over, cleaned) = run(&mut kept, &mut places(&["a", "b", "c"]), 9);
    assert!(over);
    assert_eq!(cleaned, ["a-old", "c-old"]);
    let last = kept.last.unwrap();
    assert_eq!(last.cleaned.iter().map(|gone| gone.freed).sum::<u64>(), 10);
}

#[test]
fn takes_what_comes_back_and_the_rest_only_with_the_owners_word() {
    let of = |group| Item {
        used_at: Some(now() - 40 * DAYS),
        ..Item::new("x".into(), group, "x", 1)
    };
    let careful = weekly();
    let is_wanted = |item: &Item, plan: &Plan| is_wanted(item, plan, &|| false);
    let all = Plan {
        for_good: true,
        ..careful
    };
    for group in [
        Group::Build,
        Group::Runs,
        Group::Caches,
        Group::Packages,
        Group::Previews,
        Group::Leftovers,
    ] {
        assert!(is_wanted(&of(group), &careful), "{group:?}");
    }
    for group in [Group::Simulators, Group::Emulators, Group::Runtimes] {
        assert!(
            !is_wanted(&of(group), &careful) && is_wanted(&of(group), &all),
            "{group:?}"
        );
    }
    for group in [Group::Recent, Group::Strays, Group::Android] {
        assert!(!is_wanted(&of(group), &all), "{group:?}");
    }
    let docker = Item {
        used_at: None,
        ..of(Group::Docker)
    };
    assert!(!is_wanted(&docker, &all));
    let open = Item {
        busy: Some("Open now".into()),
        ..of(Group::Simulators)
    };
    assert!(!is_wanted(&open, &all));
}

#[test]
fn someone_coming_back_stops_it_and_it_goes_on_from_there() {
    let mut kept = Kept::default();
    let mut left = places(&["a", "b", "c"]);
    let (over, cleaned) = run(&mut kept, &mut left, 0);
    assert!(!over && cleaned.is_empty());
    let (over, cleaned) = run(&mut kept, &mut left, 1);
    assert!(!over && kept.is_partway());
    assert_eq!(cleaned, ["a-old"]);
    assert_eq!(left, places(&["b", "c"]));

    let started = kept.last.as_ref().unwrap().started;
    let (over, cleaned) = run(&mut kept, &mut left, 9);
    assert!(over);
    assert_eq!(cleaned, ["c-old"]);
    let last = kept.last.unwrap();
    assert_eq!(last.started, started);
    assert_eq!(last.cleaned.len(), 2);
}

#[test]
fn a_file_from_another_version_still_reads() {
    assert_eq!(
        serde_json::from_str::<Kept>(r#"{"onSince":5,"more":1}"#).unwrap(),
        Kept {
            on_since: Some(5),
            ..Kept::default()
        }
    );
}

#[test]
fn one_that_finds_nothing_leaves_the_list_of_the_one_before() {
    let mut kept = Kept::default();
    run(&mut kept, &mut places(&["a"]), 9);
    kept.last.as_mut().unwrap().finished = Some(now());
    for _ in 0..2 {
        run(&mut kept, &mut places(&["b"]), 9);
        let last = kept.last.as_mut().unwrap();
        assert!(last.cleaned.is_empty());
        last.finished = Some(now());
        assert_eq!(kept.earlier.as_ref().unwrap().cleaned[0].name, "a-old");
    }
    run(&mut kept, &mut places(&["c"]), 9);
    assert_eq!(kept.last.as_ref().unwrap().cleaned[0].name, "c-old");
}
