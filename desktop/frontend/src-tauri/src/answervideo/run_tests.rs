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
