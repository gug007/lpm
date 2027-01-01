use super::*;
use crate::disk::LeftAlone;
use std::cell::RefCell;

fn place(id: &str, name: &str) -> Place {
    Place::new(id, name)
}

fn item(id: &str, group: Group, bytes: u64, tick: bool) -> Item {
    Item {
        tick,
        ..Item::new(id.into(), group, id, bytes)
    }
}

fn found(items: Vec<Item>) -> Result<Look, String> {
    Ok(Look {
        items,
        left_alone: None,
    })
}

/// A disk with a project, a cache, a simulator and its pictures, noting what gets deleted.
fn with_disk<T>(work: impl FnOnce(&Disk, &RefCell<Vec<String>>) -> T) -> T {
    with_history(&RefCell::default(), work)
}

/// The same, with what the history is told.
fn with_history<T>(
    noted: &RefCell<Vec<Gone>>,
    work: impl FnOnce(&Disk, &RefCell<Vec<String>>) -> T,
) -> T {
    let gone = RefCell::new(Vec::new());
    let disk = Disk {
        look: &|place| match place {
            "project/web" => found(vec![
                item("packages/web", Group::Packages, 900, false),
                item("build/web", Group::Build, 500, true),
            ]),
            "project/unticked" => found(vec![item("build/unticked", Group::Build, 600, true)]),
            "project/today" => found(vec![item("build/today", Group::Build, 700, false)]),
            "project/open" => Ok(Look {
                items: Vec::new(),
                left_alone: Some(LeftAlone {
                    why: "Its services are running".into(),
                    in_use: true,
                    kept: false,
                    services: Vec::new(),
                }),
            }),
            "cache/npm" => found(vec![item("cache/npm", Group::Caches, 300, true)]),
            "simulators" => found(vec![item("simulator/1", Group::Simulators, 9000, false)]),
            "previews/1" => found(vec![item("previews/1", Group::Previews, 400, true)]),
            "previews/today" => found(vec![item("previews/today", Group::Previews, 400, false)]),
            "cache/broken" => Err("can't read it".into()),
            _ => found(Vec::new()),
        },
        picked: &|item| item.tick && item.id != "build/unticked",
        clean: &|id| {
            gone.borrow_mut().push(id.to_string());
            Ok(Cleaned {
                freed: 100,
                ..Cleaned::default()
            })
        },
        note: &|cleaned| *noted.borrow_mut() = cleaned.to_vec(),
    };
    work(&disk, &gone)
}

fn cleaned(ids: &[&str]) -> (Value, Vec<String>) {
    let ids: Vec<String> = ids.iter().map(|id| id.to_string()).collect();
    with_disk(|disk, gone| {
        let reply = clean_each(&ids, disk, &mut Vec::new()).unwrap();
        (reply, gone.take())
    })
}

#[test]
fn the_history_hears_what_went_and_from_where() {
    let noted = RefCell::default();
    let ids = [
        "build/web".to_string(),
        "simulator/1".into(),
        "cache/npm".into(),
    ];
    with_history(&noted, |disk, _| {
        clean_each(&ids, disk, &mut Vec::new()).unwrap();
    });
    let gone = |group: &str, name: &str| Gone {
        group: group.into(),
        name: name.into(),
        freed: 100,
    };
    assert_eq!(
        noted.take(),
        [gone("build", "build/web"), gone("caches", "cache/npm")]
    );
}

/// Takes so many lines, then the other end is gone.
struct Leaves(usize);

impl Write for Leaves {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        if self.0 == 0 {
            return Err(io::ErrorKind::BrokenPipe.into());
        }
        self.0 -= buf.iter().filter(|b| **b == b'\n').count();
        Ok(buf.len())
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

#[test]
fn only_what_the_page_ticks_in_a_safe_group_goes() {
    let (reply, gone) = cleaned(&[
        "build/web",
        "packages/web",
        "build/today",
        "build/open",
        "simulator/1",
        "cache/broken",
        "cache/npm",
        "/etc",
        "../web",
    ]);
    assert_eq!(gone, ["build/web", "cache/npm"]);
    assert_eq!(reply["freed"], 200);
    let why = |nth: usize| reply["items"][nth]["problem"].as_str().unwrap_or("none");
    assert_eq!(why(0), "none");
    assert!(why(1).contains("Disk space page"));
    assert!(why(2).contains("last day"));
    assert!(why(3).contains("Its services are running"));
    assert!(why(4).contains("Disk space page"));
    assert_eq!(why(5), "can't read it");
    assert!(why(7).contains("Disk space page"));
    assert!(why(8).contains("Disk space page"));
}

#[test]
fn the_pictures_of_a_simulator_go_but_not_the_simulator() {
    let (reply, gone) = cleaned(&["simulator/1", "previews/1", "previews/today"]);
    assert_eq!(gone, ["previews/1"]);
    let why = |nth: usize| reply["items"][nth]["problem"].as_str().unwrap_or("none");
    assert!(why(0).contains("Disk space page"));
    assert_eq!(why(1), "none");
    assert!(why(2).contains("last day"));
}

#[test]
fn an_old_build_goes_though_the_rest_of_its_project_is_in_use() {
    let cleaned = RefCell::<Vec<String>>::default();
    let disk = Disk {
        look: &|_| {
            Ok(Look {
                items: vec![item("build/web/core/target", Group::Build, 100, true)],
                ..Look::left_alone("Its services are running", true)
            })
        },
        picked: &|item| item.tick,
        clean: &|id| {
            cleaned.borrow_mut().push(id.into());
            Ok(Cleaned::default())
        },
        note: &|_| {},
    };
    let clean = |id: &str| clean_one(id, &disk, &mut None, &mut Vec::new());
    assert!(clean("build/web/core/target").is_ok());
    let why = clean("build/web/web/.next").unwrap_err();
    assert!(why.contains("Its services are running"), "{why}");
    assert_eq!(*cleaned.borrow(), ["build/web/core/target"]);
}

#[test]
fn one_look_does_for_all_the_builds_of_a_project() {
    let looks = RefCell::new(Vec::new());
    let disk = Disk {
        look: &|place| {
            looks.borrow_mut().push(place.to_string());
            let ids = ["build/web/a", "build/web/b", "build/api/a"].iter();
            let own = ids.filter(|id| place_of(id).as_deref() == Some(place));
            found(
                own.map(|id| item(id, Group::Build, 1_000_000, true))
                    .collect(),
            )
        },
        picked: &|item| item.tick,
        clean: &|_| Ok(Cleaned::all(100)),
        note: &|_| {},
    };
    let ids = ["build/web/a", "build/api/a", "build/web/b"].map(String::from);
    let reply = clean_each(&ids, &disk, &mut Vec::new()).unwrap();
    assert_eq!(looks.take(), ["project/web", "project/api"]);
    assert_eq!(reply["freed"], 300);
    let rows = reply["items"].as_array().unwrap().iter();
    let said: Vec<&str> = rows.filter_map(|row| row["id"].as_str()).collect();
    assert_eq!(said, ids, "as they were asked for");
}

#[test]
fn a_ticked_item_outside_the_safe_groups_or_open_now_stays() {
    let goes = |item: &Item| with_disk(|disk, _| goes(item, disk));
    assert!(goes(&item("build/web", Group::Build, 1, true)));
    assert!(!goes(&item("packages/web", Group::Packages, 1, true)));
    let open = Item {
        busy: Some("Open now".into()),
        ..item("build/web", Group::Build, 1, true)
    };
    assert!(!goes(&open));
}

#[test]
fn what_the_owner_unticked_stays_and_says_so() {
    let (reply, gone) = cleaned(&["build/unticked"]);
    assert!(gone.is_empty());
    let why = reply["items"][0]["problem"].as_str().unwrap();
    assert!(why.contains("isn't ticked"), "{why}");
    let places = [
        place("project/unticked", "Unticked"),
        place("project/web", "Web"),
    ];
    let found = with_disk(|disk, _| look_in(&places, disk, &mut Vec::new()).unwrap());
    let rows = &found["groups"][0]["items"];
    assert_eq!(
        (&rows[0]["tick"], &rows[0]["unticked"]),
        (&json!(false), &json!(true))
    );
    assert_eq!(
        (&rows[1]["tick"], &rows[1]["unticked"]),
        (&json!(true), &Value::Null)
    );
}

#[test]
fn what_is_already_gone_is_no_problem() {
    let (reply, gone) = cleaned(&["build/nothing-left"]);
    assert_eq!(gone, [""; 0]);
    assert_eq!(reply["freed"], 0);
    assert!(reply["items"][0]["problem"].is_null());
}

#[test]
fn a_lost_connection_stops_it_after_the_current_item() {
    let ids = ["build/web".to_string(), "cache/npm".to_string()];
    let gone_after = |lines: usize| {
        with_disk(|disk, gone| {
            assert!(clean_each(&ids, disk, &mut Leaves(lines)).is_err());
            gone.take()
        })
    };
    assert_eq!(gone_after(0), [""; 0]);
    assert_eq!(gone_after(1), ["build/web"]);
    assert_eq!(gone_after(2), ["build/web"]);
    with_disk(|disk, _| {
        let places = [place("project/web", "Web")];
        assert!(look_in(&places, disk, &mut Leaves(0)).is_err());
    });
}

#[test]
fn the_biggest_groups_come_first_and_the_ones_gone_for_good_last() {
    let items = vec![
        item("build/web", Group::Build, 10, true),
        item("cache/npm", Group::Caches, 500, true),
        item("packages/web", Group::Packages, 20, false),
        item("docker/cache", Group::Docker, 300, false),
        item("simulator/a", Group::Simulators, 400, false),
        item("worktree/a", Group::Worktrees, 900, false),
    ];
    let groups = with_disk(move |disk, _| grouped(items, disk));
    let ids: Vec<&str> = groups.iter().filter_map(|g| g["id"].as_str()).collect();
    assert_eq!(
        ids,
        [
            "caches",
            "build",
            "docker",
            "packages",
            "worktrees",
            "simulators"
        ]
    );
}

#[test]
fn lists_the_safe_groups_first_and_the_biggest_items_first() {
    let places = [
        place("simulators", "Simulators"),
        place("project/open", "Open"),
        place("project/web", "Web"),
        place("project/today", "Today"),
        place("cache/npm", "npm"),
        place("cache/broken", "Broken"),
    ];
    let mut told = Vec::new();
    let reply = with_disk(|disk, _| look_in(&places, disk, &mut told).unwrap());
    let groups = reply["groups"].as_array().unwrap();
    let names: Vec<&str> = groups.iter().filter_map(|g| g["name"].as_str()).collect();
    assert_eq!(
        names,
        [
            "Build files",
            "Download caches",
            "Installed packages",
            "Unused simulators"
        ]
    );
    let build = &groups[0];
    assert_eq!(
        (&build["safe"], &build["bytes"]),
        (&json!(true), &json!(1200))
    );
    assert_eq!(build["items"][0]["id"], "build/today");
    assert_eq!(build["items"][0]["tick"], false);
    assert_eq!(build["items"][1]["tick"], true);
    assert_eq!(groups[2]["safe"], false);
    assert_eq!(reply["leftAlone"][0]["id"], "project/open");
    assert_eq!(reply["leftAlone"][0]["why"], "Its services are running");
    assert_eq!(reply["problems"][0]["name"], "Broken");
    let told = String::from_utf8(told).unwrap();
    assert_eq!(told.lines().count(), places.len());
    let first: Value =
        serde_json::from_str(told.lines().next().unwrap().trim_start_matches("PROGRESS ")).unwrap();
    assert_eq!(
        first,
        json!({ "checking": "Simulators", "nth": 1, "of": 6 })
    );
}

#[test]
fn a_part_of_a_build_is_counted_once_and_goes_with_a_ticked_one() {
    let build = |is_ticked| {
        let part = Item {
            within: Some("build/web/target".into()),
            ..item("build/web/target/old-builds", Group::Build, 300, true)
        };
        vec![item("build/web/target", Group::Build, 900, is_ticked), part]
    };
    let said = |is_ticked| {
        let group = &with_disk(|disk, _| grouped(build(is_ticked), disk))[0];
        let rows = group["items"].as_array().unwrap().len();
        (group["bytes"].as_u64(), rows)
    };
    assert_eq!(said(false), (Some(900), 2));
    assert_eq!(said(true), (Some(900), 1));
}

#[test]
fn looks_only_around_what_was_named_when_it_knows_where_that_is() {
    let looks = |items: &[&str]| {
        let items: Vec<String> = items.iter().map(|item| item.to_string()).collect();
        let places = vec![
            place("simulators", "Simulators"),
            place("project/web", "Web shop"),
            place("project/npm", "npm"),
            place("cache/npm", "npm"),
            place("previews", "Simulator pictures"),
            place("cache/xcode/Shop-a", "Xcode · Shop"),
        ];
        around(places, &items)
            .into_iter()
            .map(|place| place.id)
            .collect::<Vec<_>>()
    };
    assert_eq!(looks(&["build/web"]), ["project/web"]);
    assert_eq!(looks(&["web shop"]), ["project/web"]);
    assert_eq!(looks(&["web"]), ["project/web"]);
    assert_eq!(looks(&["npm"]), ["project/npm", "cache/npm"]);
    assert_eq!(looks(&["previews/1"]), ["previews"]);
    assert_eq!(looks(&["build/web/core/target"]), ["project/web"]);
    for xcode in ["cache/xcode", "Xcode", "cache/xcode/Shop-a"] {
        assert_eq!(looks(&[xcode]), ["cache/xcode/Shop-a"]);
    }
    assert_eq!(looks(&[]).len(), 6);
    assert_eq!(looks(&["web", "iPhone 15"]).len(), 6);
}

#[test]
fn one_cleanup_at_a_time() {
    let one = only_one().unwrap();
    assert!(only_one().is_err());
    drop(one);
    assert!(only_one().is_ok());
}

#[test]
fn reads_what_the_cli_sends() {
    let ask = |request: Value| serde_json::from_value::<Ask>(request).ok();
    assert!(matches!(ask(json!({ "op": "look" })), Some(Ask::Look { items }) if items.is_empty()));
    let clean = json!({ "op": "clean", "items": ["build/web"], "pane": "", "project": "" });
    assert!(matches!(ask(clean), Some(Ask::Clean { items }) if items == ["build/web"]));
    assert!(ask(json!({ "op": "clean" })).is_none());
}
