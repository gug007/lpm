use super::*;

fn banner(title: &str, body: &str) -> Held {
    Held {
        news: News::Banner {
            title: title.into(),
            body: body.into(),
        },
        standing: None,
        project: None,
    }
}

fn sound(event: &str) -> Held {
    Held {
        news: News::Sound {
            spec: format!("{event}-sound"),
            event: event.into(),
        },
        standing: None,
        project: None,
    }
}

fn from(pane: &str, value: &str, held: Held) -> Held {
    Held {
        standing: Some(Standing {
            project: "web".into(),
            pane: pane.into(),
            value: value.into(),
            elsewhere: false,
        }),
        ..held
    }
}

fn lines(release: &Release) -> Vec<&str> {
    let summary = release.banner.as_ref().expect("a banner");
    summary.lines.iter().map(String::as_str).collect()
}

const NOTHING_OVER: fn(&Standing) -> bool = |_| false;

#[test]
fn nothing_held_releases_nothing() {
    assert_eq!(release(Vec::new(), NOTHING_OVER), Release::default());
}

#[test]
fn one_banner_goes_out_as_it_was() {
    let held = from(
        "1",
        "Done",
        banner("Web · Claude", "Finished in 4m.\nAll tests pass."),
    );
    let out = release(vec![held.clone()], NOTHING_OVER);
    let summary = out.banner.unwrap();
    assert_eq!(summary.title, "Web · Claude");
    assert_eq!(summary.lines.join("\n"), "Finished in 4m.\nAll tests pass.");
    assert_eq!(summary.standing, held.standing);
}

#[test]
fn many_become_one_summary_that_counts_every_one() {
    let held = vec![
        from(
            "1",
            crate::status::STATUS_WAITING,
            banner("Web · Claude", "Needs your approval."),
        ),
        banner("CI failed", "main"),
        from("2", "Done", banner("Api · Codex", "Finished.\nDone")),
        banner("Merged #4", ""),
        banner("Automation finished", "\"Nightly\" finished."),
    ];
    let out = release(held, NOTHING_OVER);
    assert_eq!(
        out.banner.as_ref().unwrap().title,
        "5 notifications from quiet hours"
    );
    assert_eq!(
        lines(&out),
        [
            "Web · Claude: Needs your approval.",
            "Automation finished: \"Nightly\" finished.",
            "Merged #4",
            "and 2 more",
        ]
    );
}

#[test]
fn each_banner_is_listed_on_its_own_by_how_much_it_needs_you() {
    let agent = |pane: &str, value: &str, title: &str, body: &str| Held {
        project: Some("web".into()),
        ..from(pane, value, banner(title, body))
    };
    let held = vec![
        agent(
            "1",
            crate::status::STATUS_ERROR,
            "Web · Fix",
            "Stopped with an error after 2m.",
        ),
        agent(
            "2",
            crate::status::STATUS_WAITING,
            "Web · Codex",
            "Needs your approval.",
        ),
        banner("CI failed", "main"),
        // Held before a restart, which ended what was known of its tab.
        Held {
            project: Some("api".into()),
            ..banner("Api · Codex", "Finished in 4m 12s.\nAll tests pass.")
        },
    ];
    let items = release(held, NOTHING_OVER).banner.unwrap().items;
    let told: Vec<_> = items
        .iter()
        .map(|i| {
            (
                i.title.as_str(),
                i.text.as_str(),
                i.project.as_deref(),
                i.pane.as_deref(),
            )
        })
        .collect();
    assert_eq!(
        told,
        [
            ("Web · Codex", "Needs your approval", Some("web"), Some("2")),
            (
                "Web · Fix",
                "Stopped with an error after 2m",
                Some("web"),
                Some("1")
            ),
            ("Api · Codex", "Finished in 4m 12s", Some("api"), None),
            ("CI failed", "main", None, None),
        ]
    );
}

#[test]
fn many_sounds_become_the_most_urgent_one() {
    let out = release(
        vec![
            sound("done"),
            sound("waiting"),
            sound("error"),
            sound("done"),
        ],
        NOTHING_OVER,
    );
    assert_eq!(out.sound, Some(("waiting-sound".into(), "waiting".into())));
    assert_eq!(out.banner, None);
}

#[test]
fn news_that_is_over_is_left_out() {
    let held = vec![
        from("1", "Done", banner("Web · Claude", "Finished.")),
        from("1", "Done", sound("done")),
        from("2", "Done", banner("Web · Codex", "Finished.")),
    ];
    let out = release(held, |s| s.pane == "1");
    assert_eq!(out.banner.unwrap().title, "Web · Codex");
    assert_eq!(out.sound, None);
}

#[test]
fn a_tabs_later_news_replaces_its_earlier() {
    let mut held = Vec::new();
    add(
        &mut held,
        from("1", "Error", banner("Web", "Stopped with an error.")),
    );
    add(&mut held, from("1", "Error", sound("error")));
    add(&mut held, from("2", "Done", banner("Web", "Finished.")));
    add(&mut held, banner("CI passed", "main"));
    add(&mut held, banner("CI passed", "main"));
    add(&mut held, from("1", "Done", banner("Web", "Finished.")));
    assert_eq!(
        held,
        [
            from("1", "Error", sound("error")),
            from("2", "Done", banner("Web", "Finished.")),
            banner("CI passed", "main"),
            banner("CI passed", "main"),
            from("1", "Done", banner("Web", "Finished.")),
        ]
    );
}

#[test]
fn what_is_held_survives_a_quit() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("lpm").join("quiet-hours.json");
    let held = vec![from("1", "Done", banner("Web", "Finished.")), sound("done")];
    write(&path, &held).unwrap();
    assert_eq!(read(&path), held);
    write(&path, &[]).unwrap();
    assert!(!path.exists());
    assert_eq!(read(&path), []);
    write(&path, &[]).unwrap();
}

#[test]
fn a_paired_computers_tab_is_heard_once_with_its_latest_news() {
    let on_paired = |pane: &str, value: &str, body: &str| Held {
        standing: Standing::on_paired("peer-studio-web", pane, value),
        ..banner("Web · Claude", body)
    };
    let mut held = Vec::new();
    add(&mut held, on_paired("1", "Waiting", "Needs you."));
    add(&mut held, on_paired("1", "Done", "Finished."));
    add(&mut held, on_paired("2", "Waiting", "Needs you."));
    let bodies: Vec<_> = held.iter().map(|h| h.news.clone()).collect();
    assert_eq!(held.len(), 2, "{bodies:?}");
    assert!(held.iter().all(|h| h.standing.as_ref().unwrap().elsewhere));
}

#[test]
fn news_held_before_the_update_still_reads() {
    let old = r#"{"kind":"banner","title":"Web","body":"Done.","standing":{"project":"web","pane":"1","value":"Done"}}"#;
    let held: Held = serde_json::from_str(old).unwrap();
    assert_eq!(held.project, None);
    assert!(!held.standing.unwrap().elsewhere);
}
