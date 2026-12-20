// What the views are told about a job's runs. `last_run_at` is where the
// scheduler counts from, and creating, resuming or unarchiving a job moves it
// to now without anything having run, so the runs themselves come from the
// history instead.
use super::*;

fn runs(st: &JobState) -> impl Iterator<Item = (u64, &HistoryEntry)> {
    st.history
        .iter()
        .filter(|h| machines::is_run(h))
        .map(|h| (h.at.saturating_sub(h.duration_secs.unwrap_or(0)), h))
}

pub(super) fn last_ran_at(st: &JobState) -> Option<u64> {
    runs(st).map(|(at, _)| at).max()
}

pub(super) fn recent_runs(st: &JobState) -> Vec<Value> {
    runs(st)
        .map(|(at, h)| json!({ "at": at, "result": h.result }))
        .collect()
}

/// The job's first sighting, or the oldest entry of a full history: a slot
/// before it can't be said to have been missed.
pub(super) fn runs_known_since(st: &JobState) -> Option<u64> {
    let dropped = st
        .history
        .first()
        .filter(|_| st.history.len() >= HISTORY_CAP)
        .map(|h| h.at);
    st.since.max(dropped)
}

pub(super) fn set_runs(row: &mut Value, runs: Vec<Value>, since: Option<u64>) {
    row["recentRuns"] = Value::Array(runs);
    if let Some(since) = since {
        row["runsSince"] = json!(since);
    }
}

/// One history entry as the views and phones read it.
pub(super) fn history_json(h: &HistoryEntry, seen: u64) -> Value {
    let mut o = serde_json::to_value(h).unwrap_or_default();
    if let Some(m) = o.as_object_mut() {
        m.remove("ranIn");
        if h.count.is_some_and(|n| n <= 1) {
            m.remove("count");
        }
        if h.at > seen && h.is_news() {
            m.insert("unread".into(), json!(true));
        }
        if h.on_answer() {
            m.insert("onAnswer".into(), json!(true));
        }
    }
    o
}

#[cfg(test)]
#[path = "rowruns_tests.rs"]
mod tests;
