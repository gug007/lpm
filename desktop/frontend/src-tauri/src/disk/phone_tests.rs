use super::*;
use std::cell::RefCell;

const GB: u64 = auto::GB;

fn item(id: &str, group: Group, gb: u64) -> Item {
    Item {
        tick: true,
        ..Item::new(id.into(), group, id, gb * GB)
    }
}

fn look(place: &str) -> Look {
    let items = match place {
        "project/web" => vec![
            item("packages/web", Group::Packages, 9),
            item("build/web", Group::Build, 20),
            Item {
                within: Some("build/web".into()),
                ..item("build/web/part", Group::Build, 5)
            },
        ],
        "project/busy" => vec![Item {
            busy: Some("At work".into()),
            ..item("build/busy", Group::Build, 50)
        }],
        "project/unticked" => vec![Item {
            tick: false,
            ..item("build/unticked", Group::Build, 50)
        }],
        "cache/npm" => vec![item("cache/npm", Group::Caches, 24)],
        "simulators" => vec![item("simulator/1", Group::Simulators, 90)],
        _ => panic!("nothing to look for in {place}"),
    };
    Look {
        items,
        left_alone: None,
    }
}

fn places() -> Vec<Place> {
    let mut all: Vec<Place> = [
        "project/web",
        "project/busy",
        "project/unticked",
        "cache/npm",
    ]
    .map(|id| Place::new(id, id))
    .into();
    all.push(Place::new("simulators", "Simulators"));
    all.push(Place::for_good("worktrees/web", "Worktrees"));
    all.push(Place {
        kept: true,
        ..Place::new("project/kept", "kept")
    });
    all.push(strays::place());
    all
}

fn found() -> Found {
    add_up(&places(), &look, &|item| item.tick)
}

#[test]
fn adds_up_only_what_lpm_ticks_by_itself_and_nothing_uses() {
    let found = found();
    assert_eq!(found.bytes, 44 * GB);
    assert_eq!(
        found.groups,
        [(Group::Caches, 24 * GB), (Group::Build, 20 * GB)]
    );
    let ids: Vec<&str> = found
        .items
        .iter()
        .flat_map(|(_, ids)| ids.iter().map(String::as_str))
        .collect();
    assert_eq!(ids, ["build/web", "cache/npm"]);
}

#[test]
fn what_is_in_use_by_now_or_turned_up_since_stays() {
    let gone = RefCell::new(Vec::new());
    let disk = Disk {
        look: &|place| {
            let mut look = look(place);
            if place == "project/web" {
                look.items[1].busy = Some("Its services are running".into());
            } else {
                look.items.push(item("cache/new", Group::Caches, 7));
            }
            look
        },
        picked: &|item| item.tick,
        clean: &|id| {
            gone.borrow_mut().push(id.to_string());
            Ok(Cleaned::all(23 * GB))
        },
    };
    let steps = RefCell::new(Vec::new());
    let done = take(&found(), &disk, &mut |step, took| {
        steps
            .borrow_mut()
            .push((step.freed / GB, step.name.clone(), took.is_some()));
    });
    assert_eq!(gone.take(), ["cache/npm"]);
    assert_eq!(done.freed, 23 * GB);
    assert_eq!(done.problem, None);
    assert_eq!(
        steps.take(),
        [
            (0, "cache/npm".into(), false),
            (23, "cache/npm".into(), true)
        ]
    );
}

#[test]
fn a_problem_with_one_does_not_keep_the_rest() {
    let disk = Disk {
        look: &look,
        picked: &|item| item.tick,
        clean: &|id| match id {
            "build/web" => Err("can't delete it".into()),
            _ => Ok(Cleaned::all(24 * GB)),
        },
    };
    let done = take(&found(), &disk, &mut |_, _| {});
    assert_eq!(done.freed, 24 * GB);
    assert_eq!(done.problem.as_deref(), Some("can't delete it"));
}

#[test]
fn tells_the_phone_what_could_go_and_how_far_it_is() {
    let mut phone = Phone::default();
    let told_now = told(&phone, true);
    assert_eq!(told_now["low"], true);
    assert_eq!(told_now["comesBack"], Value::Null);
    phone.found = Some(found());
    let told_now = told(&phone, true);
    assert_eq!(told_now["comesBack"]["bytes"], 44 * GB);
    assert_eq!(
        told_now["comesBack"]["groups"][0],
        json!({ "name": "Download caches", "bytes": 24 * GB })
    );
    phone.found = Some(Found {
        bytes: WORTH_FREEING - 1,
        ..found()
    });
    assert_eq!(
        told(&phone, true)["comesBack"],
        json!({ "bytes": 0, "groups": [] })
    );
    phone.step = Some(Step {
        freed: 1,
        of: 2,
        name: "web".into(),
    });
    assert_eq!(
        told(&phone, true)["cleaning"],
        json!({ "freed": 1, "of": 2, "name": "web" })
    );
}

#[test]
fn it_is_added_up_only_while_the_disk_is_low_and_not_over_and_over() {
    let mut phone = Phone::default();
    assert!(is_due(&phone, true, 100) && !is_due(&phone, false, 100));
    phone.found = Some(Found {
        at: 100,
        ..Found::default()
    });
    assert!(!is_due(&phone, true, 101) && is_due(&phone, true, 100 + STALE_AFTER));
    phone.counting = true;
    assert!(!is_due(&phone, true, 100 + STALE_AFTER));
}
