use super::*;
use serde_json::json;

fn window(lines: &[Value]) -> String {
    let body = lines
        .iter()
        .map(Value::to_string)
        .collect::<Vec<_>>()
        .join("\n");
    format!("{body}\n")
}

fn assistant(model: &str, effort: &str, at: &str) -> Value {
    json!({
        "type": "assistant",
        "isSidechain": false,
        "message": {"model": model, "content": [{"type": "text", "text": "hi"}]},
        "effort": effort,
        "perTurnEffort": Value::Null,
        "timestamp": at,
    })
}

fn newest(lines: &[Value]) -> Option<ClaudeSessionState> {
    newest_state(&window(lines), 1).into_iter().next()
}

#[test]
fn reads_the_newest_record_s_model_and_level() {
    let state = newest(&[
        assistant("claude-opus-5", "high", "2026-09-21T10:00:00.000Z"),
        assistant("claude-opus-5", "xhigh", "2026-09-21T10:05:00.000Z"),
    ])
    .expect("a record describes the session");
    assert_eq!(state.model, "claude-opus-5");
    assert_eq!(state.effort, "xhigh");
    assert_eq!(state.at, Some(1789985100000));
}

#[test]
fn keeps_the_model_id_s_variant() {
    // "Opus 5 (1M context)" is the Opus row all the same; mapping that is the
    // caller's job, so the id comes back whole.
    let state = newest(&[assistant(
        "claude-opus-5[1m]",
        "xhigh",
        "2026-09-21T10:00:00.000Z",
    )])
    .unwrap();
    assert_eq!(state.model, "claude-opus-5[1m]");
}

#[test]
fn skips_a_spawned_agent_s_own_level() {
    let mut sidechain = assistant("claude-haiku-4-5", "low", "2026-09-21T10:06:00.000Z");
    sidechain["isSidechain"] = json!(true);
    let state = newest(&[
        assistant("claude-opus-5", "xhigh", "2026-09-21T10:05:00.000Z"),
        sidechain,
    ])
    .unwrap();
    assert_eq!(state.effort, "xhigh");
    assert_eq!(state.model, "claude-opus-5");
}

#[test]
fn skips_the_level_of_a_turn_scoped_override_but_keeps_its_model() {
    let mut per_turn = assistant("claude-fable-5-2", "high", "2026-09-21T10:06:00.000Z");
    per_turn["perTurnEffort"] = json!("max");
    let state = newest(&[
        assistant("claude-opus-5", "high", "2026-09-21T10:05:00.000Z"),
        per_turn,
    ])
    .unwrap();
    assert_eq!(state.effort, "high");
    assert_eq!(state.at, Some(1789985100000));
    assert_eq!(state.model, "claude-fable-5-2");
    assert_eq!(state.model_at, Some(1789985160000));
}

// Claude Code 2.1.306 and later write `perTurnEffort` on every record, equal to
// the session's level when nothing overrode it. Read as an override, it hid
// every record and left the model button blank.
#[test]
fn reads_a_record_whose_turn_ran_at_the_session_s_level() {
    let mut record = assistant("claude-fable-5-2", "xhigh", "2026-11-30T23:01:00.000Z");
    record["perTurnEffort"] = json!("xhigh");
    let state = newest(&[record]).expect("an ordinary turn describes the session");
    assert_eq!(state.model, "claude-fable-5-2");
    assert_eq!(state.effort, "xhigh");
}

#[test]
fn a_record_with_no_session_level_still_names_the_model() {
    let mut record = assistant("claude-fable-5-2", "", "2026-11-30T23:01:00.000Z");
    record.as_object_mut().unwrap().remove("effort");
    record["perTurnEffort"] = json!("xhigh");
    let state = newest(&[record]).unwrap();
    assert_eq!(state.model, "claude-fable-5-2");
    assert_eq!(state.effort, "");
    assert_eq!(state.at, None);
}

fn live(model: &str, model_at: i64, effort: &str, effort_at: i64) -> LiveReading {
    LiveReading {
        model: model.into(),
        model_at,
        effort: effort.into(),
        effort_at,
        ..Default::default()
    }
}

fn recorded(model: &str, effort: &str, at: i64) -> ClaudeSessionState {
    ClaudeSessionState {
        model: model.into(),
        effort: effort.into(),
        at: Some(at),
        model_at: Some(at),
    }
}

#[test]
fn what_the_session_said_live_outranks_an_older_transcript_record() {
    // Resumed after a /model switch: the transcript still names the model the
    // last reply ran on; the session now runs what it started on.
    let state = newer(
        Some(live("claude-fable-5-2", 200, "", 0)),
        Some(recorded("claude-opus-5", "high", 100)),
    )
    .unwrap();
    assert_eq!(state.model, "claude-fable-5-2");
    assert_eq!(state.model_at, Some(200));
    assert_eq!(state.effort, "high");
    assert_eq!(state.at, Some(100));
}

#[test]
fn a_newer_transcript_record_outranks_an_older_live_reading() {
    let state = newer(
        Some(live("claude-fable-5-2", 100, "xhigh", 100)),
        Some(recorded("claude-opus-5", "max", 200)),
    )
    .unwrap();
    assert_eq!(state, recorded("claude-opus-5", "max", 200));
}

#[test]
fn either_source_alone_answers_and_neither_answers_nothing() {
    assert_eq!(
        newer(Some(live("claude-fable-5-2", 5, "xhigh", 6)), None).unwrap(),
        ClaudeSessionState {
            model: "claude-fable-5-2".into(),
            effort: "xhigh".into(),
            at: Some(6),
            model_at: Some(5),
        }
    );
    assert_eq!(
        newer(None, Some(recorded("claude-opus-5", "high", 7))).unwrap(),
        recorded("claude-opus-5", "high", 7)
    );
    assert_eq!(newer(None, None), None);
    assert_eq!(newer(Some(LiveReading::default()), None), None);
}

#[test]
fn serializes_the_model_stamp_in_camel_case() {
    let json = serde_json::to_value(recorded("claude-opus-5", "high", 7)).unwrap();
    assert_eq!(
        json,
        json!({"model": "claude-opus-5", "effort": "high", "at": 7, "modelAt": 7})
    );
}

#[test]
fn ignores_records_that_describe_no_session() {
    assert!(newest(&[json!({"type": "user", "effort": "max"})]).is_none());
    assert!(
        newest(&[json!({"type": "assistant", "message": {"model": SYNTHETIC_MODEL}})]).is_none()
    );
    assert!(newest(&[json!({"type": "assistant"})]).is_none());
    assert!(newest(&[]).is_none());
}

#[test]
fn a_record_still_being_written_is_not_read() {
    // Whole lines only: the newline is what makes a record complete.
    let half = json!({"type": "assistant", "message": {"model": "claude-opus-5"}, "effort": "max"})
        .to_string();
    let done = assistant("claude-opus-5", "high", "2026-09-21T10:05:00.000Z").to_string();
    let state = newest_state(&format!("{done}\n{half}"), 1)
        .into_iter()
        .next()
        .unwrap();
    assert_eq!(state.effort, "high");
}

#[test]
fn a_record_with_no_stamp_still_reads() {
    let mut record = assistant("claude-opus-5", "high", "2026-09-21T10:05:00.000Z");
    record["timestamp"] = Value::Null;
    let state = newest(&[record]).unwrap();
    assert_eq!(state.effort, "high");
    assert_eq!(state.at, None);
}

#[test]
fn a_session_id_with_a_path_in_it_is_refused() {
    let err = claude_session_state("lpm".into(), "../../etc/passwd".into()).unwrap_err();
    assert_eq!(err, "invalid agent session id");
}
