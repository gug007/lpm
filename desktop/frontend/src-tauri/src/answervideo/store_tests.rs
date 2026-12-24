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
        session: key(&session(session_id)),
        project: "web".into(),
        item: item.into(),
        depth: Depth::Idea,
        stage: Stage::Making,
        step: 0,
        started: 1,
        run: None,
        folder: None,
        path: None,
        title: None,
        error: None,
        device: None,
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
