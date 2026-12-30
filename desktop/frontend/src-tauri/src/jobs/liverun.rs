// The runs a job has going, one per project. The job's row folds them into one;
// a page about a single project needs its own: since when, what it's doing,
// whether it was asked to stop, and the reply it's answering.
use super::*;

pub(super) fn of(project: &str, key: &str, st: &JobState) -> Option<Value> {
    let since = running_since(key)?;
    let mut run = json!({ "project": project, "since": since });
    // Before the step: a run that is stopping while it still copies is certain
    // to end there, and the page says so.
    if stopping::is_stopping(key) {
        run["stopping"] = json!(true);
    }
    runstep::add_row_fields(&mut run, key, st);
    if let Some(active) = &st.active_run {
        if let Some(started_by) = &active.started_by {
            run["startedBy"] = json!(started_by);
        }
        add_reply(&mut run, active);
    }
    Some(run)
}

/// The message a run answers and the entry it follows. An answer to a question
/// goes by the question, which shows it already.
fn add_reply(run: &mut Value, active: &ActiveRun) {
    let Some(follows) = active.follows else {
        return;
    };
    run["follows"] = json!(follows);
    if let Some(ask) = &active.answer_to {
        run["answerTo"] = json!(ask);
    } else if let Some(message) = &active.question {
        run["question"] = json!(head_chars(message, OUTPUT_CAP_CHARS));
    }
}

pub(super) fn set(row: &mut Value, runs: Vec<Value>) {
    if !runs.is_empty() {
        row["liveRuns"] = Value::Array(runs);
    }
}

#[cfg(test)]
#[path = "liverun_tests.rs"]
mod tests;
