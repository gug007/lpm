use super::*;

fn watch(bypass: bool) -> MergeWatch {
    MergeWatch {
        path: "/p".into(),
        number: 174,
        title: "Add merging".into(),
        method: "squash".into(),
        delete_branch: true,
        bypass,
        needs_checks: false,
        state: "waiting",
        reason: None,
        deleted_branch: false,
        base: String::new(),
        fix_prompt: None,
    }
}

#[test]
fn another_pull_request_takes_the_place_of_the_first() {
    assert_eq!(replaced(watch(false), 174), None);
    let stopped = replaced(watch(false), 175).unwrap();
    assert_eq!((stopped.number, stopped.state), (174, "stopped"));
    assert!(stopped.reason.unwrap().contains("#175"));
}

#[test]
fn the_banner_says_what_happened() {
    let merged = MergeWatch {
        state: "merged",
        ..watch(false)
    };
    assert_eq!(banner_text(&merged).0, "Merged #174");
    let stopped = MergeWatch {
        state: "stopped",
        reason: Some("smoke failed.".into()),
        ..watch(false)
    };
    assert_eq!(
        banner_text(&stopped),
        (
            "Stopped waiting to merge #174".into(),
            "smoke failed.".into()
        )
    );
}

#[test]
fn a_failure_it_said_is_not_the_push_watchers_to_say_again() {
    let head = "5f1c0dea11";
    assert!(!tells_failure(head));
    armed().lock().unwrap().insert(
        "/told".into(),
        Armed {
            id: 0,
            watch: watch(false),
            head: head.into(),
        },
    );
    assert!(tells_failure(head));
    assert_eq!(take("/told").map(|w| w.number), Some(174));
    assert!(!tells_failure(head), "a cancelled merge says nothing");
    told()
        .lock()
        .unwrap()
        .push((head.to_string(), Instant::now()));
    assert!(tells_failure(head));
}
