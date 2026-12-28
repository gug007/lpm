use super::*;

fn session(id: &str) -> AgentSession {
    AgentSession {
        provider: "claude".into(),
        session_id: id.into(),
    }
}

fn kept(id: &str, session_id: &str, item: &str) -> Kept {
    Kept {
        id: id.into(),
        session: session(session_id).key(),
        project: "web".into(),
        item: item.into(),
        depth: Depth::Idea,
        quality: Quality::Low,
        stage: Stage::Making,
        step: 0,
        started: 1,
        run: None,
        folder: None,
        path: None,
        title: None,
        error: None,
        device: None,
        before: None,
        unfinished: None,
    }
}

#[test]
fn an_answer_has_one_video_and_not_two_at_once() {
    let chat = session("one-video");
    add(kept("v1", "one-video", "a")).unwrap();
    assert!(add(kept("v2", "one-video", "a")).is_err());
    add(kept("v3", "one-video", "b")).unwrap();
    assert!(change("v1", |k| k.stage = Stage::Failed));
    add(kept("v4", "one-video", "a")).unwrap();
    let ids: Vec<_> = of(&chat).into_iter().map(|v| v.id).collect();
    assert_eq!(ids, ["v3", "v4"]);
}

#[test]
fn a_ready_video_goes_with_its_file() {
    let dir = tempfile::tempdir().unwrap();
    let mp4 = dir.path().join("coupon.mp4");
    std::fs::write(&mp4, b"mp4").unwrap();
    let chat = session("goes-with-file");
    add(kept("f1", "goes-with-file", "a")).unwrap();
    change("f1", |k| {
        k.stage = Stage::Ready;
        k.path = Some(mp4.clone());
    });
    let shown = of(&chat);
    assert_eq!(shown.len(), 1);
    assert!(shown[0].media.is_some());
    std::fs::remove_file(&mp4).unwrap();
    assert!(of(&chat).is_empty());
}

#[test]
fn a_removed_video_takes_no_more_changes() {
    let chat = session("removed");
    add(kept("r1", "removed", "a")).unwrap();
    assert!(remove(&session("another"), "r1").is_none());
    assert!(remove(&chat, "r1").is_some());
    assert!(!change("r1", |k| k.step = 2));
}

/// A finished video in `dir`, and the one being made in its place.
fn made_again(dir: &Path, chat: &str) -> (PathBuf, Kept) {
    let mp4 = dir.join("coupon.mp4");
    std::fs::write(&mp4, b"mp4").unwrap();
    let done = Kept {
        stage: Stage::Ready,
        path: Some(mp4.clone()),
        ..kept(&format!("{chat}-old"), chat, "a")
    };
    add(done).unwrap();
    let again = Kept {
        started: i64::MAX,
        quality: Quality::High,
        ..kept(&format!("{chat}-new"), chat, "a")
    };
    add(again.clone()).unwrap();
    (mp4, again)
}

fn shown(chat: &str) -> Vec<(String, Stage, Quality)> {
    let videos = of(&session(chat)).into_iter();
    videos
        .map(|v| {
            let quality = get(&v.id).unwrap().quality;
            (v.id, v.stage, quality)
        })
        .collect()
}

#[test]
fn stopping_a_video_made_again_brings_the_finished_one_back() {
    let dir = tempfile::tempdir().unwrap();
    let (_, again) = made_again(dir.path(), "stopped");
    assert_eq!(
        shown("stopped"),
        [("stopped-new".into(), Stage::Making, Quality::High)]
    );
    remove(&session("stopped"), &again.id).unwrap();
    assert_eq!(
        shown("stopped"),
        [("stopped-old".into(), Stage::Ready, Quality::Low)]
    );
    assert_eq!(of(&session("stopped"))[0].unfinished, None);
    assert!(!change(&again.id, |k| k.step = 3));
}

#[test]
fn a_video_that_fails_the_second_time_goes_back_to_the_first() {
    let dir = tempfile::tempdir().unwrap();
    let (_, again) = made_again(dir.path(), "fell-back");
    fall_back(&again.id);
    assert_eq!(shown("fell-back")[0].1, Stage::Making);
    change(&again.id, |k| k.stage = Stage::Failed);
    fall_back(&again.id);
    assert_eq!(
        shown("fell-back"),
        [("fell-back-old".into(), Stage::Ready, Quality::Low)]
    );
}

#[test]
fn a_finished_video_says_the_newer_one_failed_until_thats_dismissed() {
    let dir = tempfile::tempdir().unwrap();
    let chat = session("said");
    let (_, again) = made_again(dir.path(), "said");
    let fails = |id: &str, error: Option<&str>| {
        change(id, |k| {
            k.stage = Stage::Failed;
            k.step = 1;
            k.error = error.map(str::to_string);
        });
        fall_back(id);
    };
    let said = || of(&chat)[0].unfinished.clone().map(|u| (u.id, u.why));
    fails(&again.id, Some("You've hit your limit"));
    assert_eq!(
        said(),
        Some(("said-new".into(), "You've hit your limit".into()))
    );
    let listed = |id: &str| {
        let row = all_since(0).into_iter().find(|(k, _)| k.id == id)?;
        Some((row.0.stage, row.0.error, row.1.ended.is_some()))
    };
    let failed = Some((Stage::Failed, Some("You've hit your limit".into()), true));
    assert_eq!(listed("said-new"), failed);
    assert_eq!(listed("said-old").unwrap().0, Stage::Ready);

    add(kept("said-newer", "said", "a")).unwrap();
    assert_eq!(said(), None);
    fails("said-newer", None);
    assert_eq!(
        said(),
        Some((
            "said-newer".into(),
            "It stopped while recording the voice".into()
        ))
    );

    assert!(remove(&session("another"), "said-newer").is_none());
    assert!(said().is_some());
    assert!(remove(&chat, "said-newer").is_none());
    assert_eq!(said(), None);
    assert_eq!(listed("said-newer"), None);
    assert_eq!(
        shown("said"),
        [("said-old".into(), Stage::Ready, Quality::Low)]
    );
}

#[test]
fn a_better_picture_already_in_keeps_its_name() {
    let dir = tempfile::tempdir().unwrap();
    let (_, again) = made_again(dir.path(), "late-stop");
    change(&again.id, |k| k.started = 1);
    remove(&session("late-stop"), &again.id).unwrap();
    assert_eq!(
        shown("late-stop"),
        [("late-stop-old".into(), Stage::Ready, Quality::High)]
    );
}

#[test]
fn a_failure_stays_when_the_finished_file_is_gone_too() {
    let dir = tempfile::tempdir().unwrap();
    let (mp4, again) = made_again(dir.path(), "both-gone");
    std::fs::remove_file(mp4).unwrap();
    change(&again.id, |k| k.stage = Stage::Failed);
    fall_back(&again.id);
    assert_eq!(
        shown("both-gone"),
        [("both-gone-new".into(), Stage::Failed, Quality::High)]
    );
}

#[test]
fn a_video_from_before_qualities_is_a_normal_one() {
    let old = r#"{"id":"o","session":"claude/s","project":"web","item":"a","depth":"idea","stage":"ready","started":1}"#;
    let read: Kept = serde_json::from_str(old).unwrap();
    assert_eq!((read.quality, read.before), (Quality::Normal, None));
}

#[test]
fn what_a_video_is_at_shows_while_it_is_made_and_goes_when_it_ends() {
    let chat = session("live");
    let started = crate::status::now_millis();
    let mut making = kept("l1", "live", "a");
    making.started = started;
    add(making).unwrap();
    let now = Now {
        label: "Rendering the video".into(),
        percent: Some(62),
        ends_at: Some(started + 1000),
    };
    say("l1", Some(now.clone()), None);
    change("l1", |k| k.step = 3);
    assert_eq!(of(&chat)[0].now, Some(now));
    let listed = |since| all_since(since).into_iter().find(|(k, _)| k.id == "l1");
    assert_eq!(listed(started + 1).unwrap().1.ended, None);

    change("l1", |k| k.stage = Stage::Failed);
    say("l1", None, None);
    assert_eq!(of(&chat)[0].now, None);
    assert!(listed(started).unwrap().1.ended.is_some());
    assert!(listed(started + 1).is_none());
}

#[test]
fn a_video_on_its_way_shows_a_picture_of_it_and_a_stopped_one_its_last() {
    let dir = tempfile::tempdir().unwrap();
    let frames = dir.path().join("frames");
    std::fs::create_dir_all(&frames).unwrap();
    std::fs::write(frames.join("00-typed.jpg"), b"jpg").unwrap();
    let chat = session("pictures");
    let still = || of(&chat)[0].still.clone();
    add(kept("p1", "pictures", "a")).unwrap();
    assert_eq!(still(), None);
    say("p1", None, Some("/v/frames/00-typed.jpg".into()));
    assert_eq!(still().unwrap(), "/v/frames/00-typed.jpg");
    change("p1", |k| k.step = 2);
    assert!(still().is_some(), "kept from step to step");
    change("p1", |k| {
        k.stage = Stage::Failed;
        k.folder = Some(dir.path().to_path_buf());
    });
    assert!(still().unwrap().ends_with("00-typed.jpg"));
    let mp4 = dir.path().join("coupon.mp4");
    std::fs::write(&mp4, b"mp4").unwrap();
    change("p1", |k| {
        k.stage = Stage::Ready;
        k.path = Some(mp4.clone());
    });
    assert_eq!(still(), None, "its media has a poster");
}
