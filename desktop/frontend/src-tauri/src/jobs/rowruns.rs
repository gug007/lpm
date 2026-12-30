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

fn is_unread(h: &HistoryEntry, seen: u64) -> bool {
    h.at > seen && h.is_news()
}

/// Every run the history holds, each with how its own check went, when it had
/// one, and how many messages it and the replies under it hold that were never
/// read.
pub(super) fn recent_runs(st: &JobState) -> Vec<Value> {
    let seen = st.seen_at.unwrap_or(0);
    let mut unread: HashMap<u64, usize> = HashMap::new();
    for thread in thread_groups(&st.history) {
        let entries = || thread.iter().map(|&i| &st.history[i]);
        if let Some(run) = entries().find(|h| machines::is_run(h)) {
            unread.insert(run.at, entries().filter(|h| is_unread(h, seen)).count());
        }
    }
    runs(st)
        .map(|(at, h)| {
            let unread = unread.get(&h.at).copied().unwrap_or(0);
            let mut run = json!({ "at": at, "result": h.result, "unread": unread });
            if let Some(passed) = h.verified {
                run["verified"] = json!(passed);
            }
            run
        })
        .collect()
}

const CHECK_CHARS: usize = 400;

/// How the last run's own check went, for a row to call out a failed one. A run
/// with no check adds nothing.
pub(super) fn set_last_check(row: &mut Value, last: Option<&HistoryEntry>) {
    let Some((run, passed)) = last.and_then(|h| Some((h, h.verified?))) else {
        return;
    };
    row["lastVerified"] = json!(passed);
    if let Some(command) = &run.verify_command {
        row["lastVerifyCommand"] = json!(command.chars().take(CHECK_CHARS).collect::<String>());
    }
}

/// When a quiet job last looked and found nothing: no run lists it, so the row
/// says it.
pub(super) fn set_quiet(row: &mut Value, at: Option<u64>) {
    if let Some(at) = at {
        row["quietAt"] = json!(at);
    }
}

/// Which of a shared job's projects hold what was never read, as `unread` adds
/// them all up. Set even when none does: an older lpm sends no `unreadIn`.
pub(super) fn set_unread_in(row: &mut Value, unread: Vec<(String, u32)>) {
    row["unreadIn"] = unread
        .into_iter()
        .filter(|(_, count)| *count > 0)
        .map(|(project, count)| json!({ "project": project, "count": count }))
        .collect();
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
        if is_unread(h, seen) {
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
