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

/// A disk with a project, a cache and a simulator, noting what gets deleted.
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
                }),
            }),
            "cache/npm" => found(vec![item("cache/npm", Group::Caches, 300, true)]),
            "simulators" => found(vec![item("simulator/1", Group::Simulators, 9000, false)]),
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
fn looks_only_around_what_was_named_when_it_knows_where_that_is() {
    let looks = |items: &[&str]| {
        let items: Vec<String> = items.iter().map(|item| item.to_string()).collect();
        let places = vec![
            place("simulators", "Simulators"),
            place("project/web", "Web shop"),
            place("project/npm", "npm"),
            place("cache/npm", "npm"),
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
    assert_eq!(looks(&[]).len(), 4);
    assert_eq!(looks(&["web", "iPhone 15"]).len(), 4);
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
