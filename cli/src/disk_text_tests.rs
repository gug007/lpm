use super::*;
use serde_json::json;

const NOW: i64 = 1_800_000_000_000;
const PLAIN: Style = Style { on: false };

// Windows counts in 1024s, so the tests that read sizes are for the others.
#[cfg(not(windows))]
fn found() -> Found {
    let days_ago = |days: i64| NOW / 1000 - days * 86_400;
    let packages: Vec<Value> = (1..=7)
        .map(|n| json!({ "id": format!("packages/p{n}"), "name": format!("p{n}"), "bytes": 1_000_000_000u64 * (8 - n) }))
        .collect();
    serde_json::from_value(json!({
        "space": { "free": 41_200_000_000u64, "total": 994_000_000_000u64 },
        "groups": [
            { "name": "Build files", "safe": true, "bytes": 8_600_000_000u64, "items": [
                { "id": "build/web/core/target", "name": "Web shop", "folder": "core/target", "bytes": 8_100_000_000u64, "tick": true, "usedAt": days_ago(3) },
                { "id": "build/api", "name": "API", "bytes": 500_000_000, "usedAt": days_ago(0) },
            ] },
            { "name": "Installed packages", "safe": false, "bytes": 28_000_000_000u64, "items": packages },
        ],
        "leftAlone": [
            { "id": "project/a", "name": "Alpha", "why": "Its services are running" },
            { "id": "project/b", "name": "Beta", "why": "On another disk" },
            { "id": "project/c", "name": "Gamma", "why": "Its services are running" },
        ],
        "problems": [{ "name": "Docker", "problem": "Docker didn't answer." }],
    }))
    .unwrap()
}

#[test]
fn says_when_the_disk_is_full_only_when_lpm_can_tell() {
    let first_line = |space: Value| {
        let found = serde_json::from_value(json!({ "space": space, "groups": [] })).unwrap();
        let out = list(&PLAIN, &found, NOW);
        out.lines().next().unwrap().to_string()
    };
    let full = |days: u64| first_line(json!({ "free": 9, "total": 10, "fullInDays": days }));
    assert!(full(1).ends_with(", full in about a day at this pace"));
    assert!(full(13).ends_with(", full in about 13 days at this pace"));
    assert!(full(18).ends_with(", full in about 3 weeks at this pace"));
    for space in [
        json!({ "free": 9, "total": 10, "fullInDays": null }),
        json!({ "free": 9, "total": 10 }),
    ] {
        assert!(!first_line(space).contains("full in"));
    }
}

#[test]
#[cfg(not(windows))]
fn lists_what_goes_what_the_user_decides_and_what_stays() {
    let out = list(&PLAIN, &found(), NOW);
    let expected = "\
41.2 GB free of 994 GB

Safe to clean
  Build files · 8.6 GB
    ✓ Web shop · core/target    8.1 GB  build/web/core/target  used 3d ago
      API                       500 MB  build/api  used just now
  `lpm disk clean` frees 8.1 GB (✓). It all comes back when it's needed.

You decide
  Installed packages · 28 GB
      p1                          7 GB  packages/p1
      p2                          6 GB  packages/p2
      p3                          5 GB  packages/p3
      p4                          4 GB  packages/p4
      p5                          3 GB  packages/p5
      and 2 more, 3 GB
  Pick these on the Disk space page in lpm.

Left alone
  Its services are running: Alpha, Gamma
  On another disk: Beta

Couldn't check
  Docker: Docker didn't answer.
";
    assert_eq!(out, expected);
}

#[test]
fn says_when_there_is_nothing() {
    let found: Found = serde_json::from_value(json!({ "groups": [] })).unwrap();
    assert_eq!(
        list(&PLAIN, &found, NOW),
        "Safe to clean\n  Nothing to clean here now.\n"
    );
}

#[test]
fn says_why_what_it_lists_would_stay() {
    for (unticked, why) in [
        (false, "It was used in the last day"),
        (true, "None of it is ticked on the Disk space page"),
    ] {
        let item = json!({
            "id": "build/demo", "name": "demo", "bytes": 300_000_000u64, "tick": false,
            "unticked": unticked, "usedAt": NOW / 1000,
        });
        let group = json!({
            "name": "Build files", "safe": true, "bytes": 300_000_000u64, "items": [item],
        });
        let found: Found = serde_json::from_value(json!({ "groups": [group] })).unwrap();
        let out = list(&PLAIN, &found, NOW);
        assert!(out.ends_with(&format!("{why}, so `lpm disk clean` leaves it.\n")));
        assert!(!out.contains("Nothing to clean"));
    }
}

#[test]
#[cfg(not(windows))]
fn the_plan_names_each_item_and_the_total() {
    let found = found();
    let group = &found.groups[0];
    let picked: Vec<_> = group.items.iter().map(|item| (group, item)).collect();
    let out = plan(&PLAIN, &picked, NOW);
    assert!(
        out.starts_with("  Build files\n      Web shop · core/target"),
        "{out}"
    );
    assert!(
        out.ends_with("8.6 GB in all. It comes back when it's needed.\n"),
        "{out}"
    );
}

#[test]
#[cfg(not(windows))]
fn sizes_read_as_on_the_page() {
    let mb = 1_000_000;
    assert_eq!(size(0), "0 MB");
    assert_eq!(size(340 * mb), "340 MB");
    assert_eq!(size(999_600_000), "1 GB");
    assert_eq!(size(14_120 * mb), "14.1 GB");
    assert_eq!(size(99_960 * mb), "100 GB");
    assert_eq!(size(2_340_000 * mb), "2.3 TB");
}

#[test]
#[cfg(not(windows))]
fn says_what_each_item_freed_and_why_not() {
    let said = |cleaned: Value| result(&serde_json::from_value(cleaned).unwrap(), "Web");
    assert_eq!(
        said(json!({ "id": "a", "freed": 5_000_000_000u64, "problem": null })),
        "Web: freed 5 GB"
    );
    assert_eq!(
        said(json!({ "id": "a", "freed": 0 })),
        "Web: nothing left to clean"
    );
    assert_eq!(
        said(json!({ "id": "a", "freed": 0, "problem": "npm is running." })),
        "Web: not cleaned. npm is running."
    );
    assert_eq!(
        said(json!({ "id": "a", "freed": 2_000_000, "problem": "In use." })),
        "Web: freed 2 MB, not all of it. In use."
    );
    assert_eq!(
        said(json!({ "id": "a", "freed": 2_000_000, "kept": 2 })),
        "Web: freed 2 MB (kept 2 finished apps)"
    );
    assert_eq!(
        summary(&json!({ "freed": 5_000_000_000u64, "space": { "free": 46_200_000_000u64 } })),
        "Freed 5 GB. 46.2 GB free now."
    );
    assert_eq!(summary(&json!({ "freed": 0 })), "Freed 0 MB.");
}

#[test]
fn the_line_that_keeps_changing_says_where_it_is() {
    let mut progress = Progress::new(false);
    progress
        .names
        .insert("build/web".into(), "Build files · Web shop".into());
    let now = |step: Value| progress.now(&step);
    assert_eq!(
        now(json!({ "checking": "API", "nth": 3, "of": 40 })).as_deref(),
        Some("Checking API… 3 of 40")
    );
    assert_eq!(
        now(json!({ "cleaning": "build/web", "nth": 1, "of": 2 })).as_deref(),
        Some("Cleaning Build files · Web shop… 1 of 2")
    );
    assert_eq!(now(json!({ "later": true })), None);
}
