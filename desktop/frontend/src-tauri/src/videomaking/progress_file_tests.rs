use super::*;
use serde_json::{json, Value};

const STARTED: i64 = 1_798_282_800_000; // 2026-12-26T11:00:00Z

fn parsed(changes: Value) -> Progress {
    let mut file = json!({
        "run": "video", "state": "working", "step": "render", "label": "rendering the video",
        "number": 3, "of": 4, "percent": 62, "secondsLeft": 118,
        "startedAt": "2026-12-26T11:00:00.000Z", "updatedAt": "2026-12-26T11:05:00.000Z",
        "pid": std::process::id(),
    });
    for (key, value) in changes.as_object().unwrap() {
        file[key] = value.clone();
    }
    serde_json::from_value(file).unwrap()
}

#[test]
fn a_video_being_rendered_says_how_far_it_is_and_when_it_is_ready() {
    let now = parsed(json!({})).now(3).unwrap();
    assert_eq!(now.label, "Rendering the video");
    assert_eq!(now.percent, Some(62));
    assert_eq!(now.ends_at, Some(STARTED + 300_000 + 118_000));
}

#[test]
fn only_the_run_that_makes_the_video_says_when_it_is_ready() {
    let voice = parsed(json!({ "run": "voice", "label": "recording the voice", "percent": 40 }));
    assert_eq!(voice.step(), 1);
    let now = voice.now(1).unwrap();
    assert_eq!((now.percent, now.ends_at), (Some(40), None));
    let trying = parsed(json!({ "run": "dry run", "label": "trying the steps", "percent": 55 }));
    assert_eq!((trying.step(), trying.now(2).unwrap().ends_at), (2, None));
}

#[test]
fn going_back_to_an_earlier_step_keeps_the_later_steps_share_out_of_it() {
    let voice = parsed(json!({ "run": "voice", "label": "recording the voice" }));
    let now = voice.now(2).unwrap();
    assert_eq!(
        (now.label.as_str(), now.percent),
        ("Recording the voice", None)
    );
}

#[test]
fn between_runs_it_says_what_the_agent_is_at() {
    let voiced = parsed(json!({ "run": "voice", "state": "done", "percent": 100 }));
    assert_eq!((voiced.step(), voiced.now(2)), (2, None));
    let tried = parsed(json!({ "run": "dry run", "state": "done", "percent": 100 }));
    assert_eq!(tried.now(2).unwrap().percent, Some(100));
    let failed = parsed(json!({ "run": "dry run", "state": "failed" }));
    assert_eq!(failed.now(2).unwrap().label, "Fixing the scenes");
    let made = parsed(json!({ "state": "done", "percent": 100 }));
    assert_eq!(made.now(3).unwrap().label, "Checking the video");
}

#[test]
fn a_run_whose_process_is_gone_says_where_it_stopped() {
    let mut child = crate::osproc::command(if cfg!(windows) { "whoami" } else { "true" })
        .spawn()
        .unwrap();
    let pid = child.id();
    child.wait().unwrap();
    let cut = parsed(json!({ "pid": pid }));
    assert_eq!(cut.phase(), Phase::Cut);
    assert_eq!(cut.now(3), None);
    assert_eq!(
        cut.why().as_deref(),
        Some("It stopped while rendering the video, at 62%")
    );
}

#[test]
fn a_failed_run_says_why_in_its_own_words() {
    let failed = parsed(json!({ "state": "failed", "error": "no page at localhost:3000\nstack" }));
    assert_eq!(failed.why().as_deref(), Some("no page at localhost:3000"));
}

#[test]
fn a_file_from_before_the_run_or_half_written_is_not_read() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("progress.json");
    assert_eq!(Progress::read(dir.path()), None);
    std::fs::write(
        &file,
        r#"{"run":"video","startedAt":"2026-12-26T11:00:00.000Z"}"#,
    )
    .unwrap();
    assert!(Progress::of_run(dir.path(), STARTED).is_some());
    assert!(Progress::of_run(dir.path(), STARTED + 60_000).is_none());
    std::fs::write(&file, r#"{"run":"vid"#).unwrap();
    assert_eq!(Progress::read(dir.path()), None);
}
