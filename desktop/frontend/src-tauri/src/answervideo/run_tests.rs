use super::*;

#[test]
fn says_why_an_agent_could_not_start_its_work() {
    let said = r#"{"type":"system"}
{"type":"result","is_error":true,"result":"Not logged in · Please run /login"}"#;
    assert_eq!(
        reason(Some(false), said, "noise").as_deref(),
        Some("Not logged in · Please run /login")
    );
    let codex = r#"{"type":"turn.failed","error":{"message":"You've hit your usage limit."}}"#;
    assert_eq!(
        reason(Some(false), codex, "").as_deref(),
        Some("You've hit your usage limit.")
    );
    assert_eq!(
        reason(None, "", "banner\nerror: unexpected argument\n").as_deref(),
        Some("error: unexpected argument")
    );
}

#[test]
fn an_agent_that_just_ended_has_no_reason_to_give() {
    let said = r#"{"type":"result","is_error":false,"result":"I made it."}"#;
    assert_eq!(reason(Some(true), said, ""), None);
    assert_eq!(reason(None, "", ""), None);
}

#[test]
fn a_video_from_before_the_run_is_not_its_own() {
    let dir = tempfile::tempdir().unwrap();
    let folder = dir.path().join("coupon");
    std::fs::create_dir(&folder).unwrap();
    std::fs::write(folder.join("coupon.mp4"), b"mp4").unwrap();
    std::fs::write(folder.join("thumbnail.jpg"), b"jpg").unwrap();
    let later = SystemTime::now() + Duration::from_secs(60);
    assert_eq!(finished(folder.clone(), later), None);
    let earlier = SystemTime::now() - Duration::from_secs(60);
    assert_eq!(
        finished(folder.clone(), earlier),
        Some((folder.join("coupon.mp4"), None))
    );
}

#[cfg(unix)]
#[test]
fn a_video_started_before_the_mac_slept_is_still_made() {
    let videos = tempfile::tempdir().unwrap();
    let folder = videos.path().join("coupon");
    std::fs::create_dir(&folder).unwrap();
    std::fs::write(folder.join("thumbnail.jpg"), b"jpg").unwrap();
    std::fs::write(folder.join("video.json"), r#"{"quality":"low"}"#).unwrap();
    let mp4 = folder.join("coupon.mp4");
    let agent = std::process::Command::new("sh")
        .args(["-c", "sleep 1; echo mp4 > \"$0\""])
        .arg(&mp4)
        .spawn()
        .unwrap();
    let pid = agent.id();
    let nine_hours = 9 * 60 * 60 * 1000;
    let kept = Kept {
        id: "slept".into(),
        session: "claude/slept".into(),
        project: "web".into(),
        item: "a1".into(),
        depth: ask::Depth::Idea,
        quality: Quality::High,
        stage: Stage::Making,
        step: 0,
        started: crate::status::now_millis() - nine_hours,
        run: crate::osproc::start_of(pid).map(|start| Run { pid, start }),
        folder: Some(folder),
        path: None,
        title: None,
        error: None,
        device: None,
        before: None,
        unfinished: None,
    };
    store::add(kept.clone()).unwrap();
    let done = follow(kept, Some(agent), videos.path()).unwrap();
    store::forget("slept");
    assert_eq!((done.stage, done.path), (Stage::Ready, Some(mp4)));
    assert_eq!(done.quality, Quality::Low, "the one it was really made at");
}
