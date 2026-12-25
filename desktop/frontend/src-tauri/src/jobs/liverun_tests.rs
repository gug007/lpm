use super::*;

fn active(value: Value) -> JobState {
    let mut run = json!({ "pid": 0, "startedAt": 100, "logPath": "" });
    for (k, v) in value.as_object().unwrap() {
        run[k] = v.clone();
    }
    JobState {
        active_run: Some(serde_json::from_value(run).unwrap()),
        ..JobState::default()
    }
}

fn while_running(key: &str, st: &JobState) -> Value {
    active_runs().lock().unwrap().insert(key.into(), 100);
    let run = of(split_key(key).0, key, st);
    clear_active(key);
    run.expect("the job is running")
}

#[test]
fn a_job_with_nothing_going_has_no_live_run() {
    assert!(of("web", "web/liverun-idle", &active(json!({ "follows": 7 }))).is_none());
    let mut row = json!({});
    set(&mut row, Vec::new());
    assert_eq!(row, json!({}));
}

#[test]
fn a_run_of_its_own_names_where_and_since_when() {
    let run = while_running("web/liverun-own", &active(json!({})));
    assert_eq!(run, json!({ "project": "web", "since": 100 }));
}

#[test]
fn a_reply_brings_its_message_and_what_it_follows() {
    let st = active(json!({ "question": "Make the intro shorter.", "follows": 42 }));
    let run = while_running("web/liverun-reply", &st);
    assert_eq!(run["question"], "Make the intro shorter.");
    assert_eq!(run["follows"], 42);
}

#[test]
fn an_answer_goes_by_its_question_not_as_a_message() {
    let st = active(json!({ "question": "Merge?: yes", "follows": 42, "answerTo": "ask-1" }));
    let run = while_running("web/liverun-answer", &st);
    assert_eq!(run["answerTo"], "ask-1");
    assert_eq!(run["follows"], 42);
    assert!(run.get("question").is_none());
}

#[test]
fn a_run_an_older_lpm_started_has_nothing_more_to_say() {
    let saved = json!({ "pid": 0, "startedAt": 100, "logPath": "", "question": "And now?" });
    let st = JobState {
        active_run: serde_json::from_value(saved).ok(),
        ..JobState::default()
    };
    let run = while_running("web/liverun-old", &st);
    assert!(run.get("follows").is_none() && run.get("question").is_none());
}

#[test]
fn a_stop_shows_on_the_run_it_was_for() {
    let key = "web/liverun-stop";
    active_runs().lock().unwrap().insert(key.into(), 100);
    assert!(request_cancel(key));
    let run = of("web", key, &JobState::default()).unwrap();
    assert_eq!(run["stopping"], true);
    clear_active(key);
}
