//! A record of each run on a project's computers (workruns.rs), kept in
//! `~/.lpm/work-runs.jsonl`, and what it says of today, this week or this month: the
//! commands that finished, and how much sooner that was because the computers worked
//! at the same time.
use crate::localday::midnight;
use crate::workwaits::{SentTo, Times};
use chrono::{Datelike, Duration, Local, NaiveDate};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};

/// Room for the runs of a busy month, even right after half of it was cut.
const LOG_MAX_BYTES: u64 = 4 * 1024 * 1024;

/// As many of the commands as the menu lists.
const LISTED: usize = 100;
/// Runs are written down as their results are back, which may be out of order.
const ORDER_SLACK: i64 = 60 * 60 * 1000;

/// A run that is over.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Kept {
    pub(crate) id: u64,
    pub(crate) project: String,
    pub(crate) command: String,
    /// None for one that never left the line.
    pub(crate) on: Option<String>,
    /// When it ended.
    pub(crate) at: i64,
    /// Without a computer, on the last one it was on, and both in all.
    pub(crate) waited_ms: i64,
    pub(crate) ran_ms: i64,
    pub(crate) took_ms: i64,
    /// None in a record from before it was kept, as `waits` is empty there.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) sent_to: Option<SentTo>,
    #[serde(default, skip_serializing_if = "Times::is_empty")]
    pub(crate) waits: Times,
    /// None for one that was stopped or cut off.
    pub(crate) code: Option<i64>,
}

static KEPT: AtomicU64 = AtomicU64::new(0);

/// Another number once [`work_history`] may say something else.
pub(crate) fn kept() -> u64 {
    KEPT.load(Ordering::SeqCst)
}

fn log_path() -> PathBuf {
    crate::config::lpm_dir().join("work-runs.jsonl")
}

pub(crate) fn keep(run: &Kept) {
    crate::cappedlog::append(&log_path(), LOG_MAX_BYTES, run);
    KEPT.fetch_add(1, Ordering::SeqCst);
}

#[derive(Deserialize, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub enum Period {
    Today,
    Week,
    Month,
}

impl Period {
    /// The day it began, with `today` in it: a week does on Monday.
    fn first_day(self, today: NaiveDate) -> NaiveDate {
        let days = match self {
            Period::Today => 0,
            Period::Week => today.weekday().num_days_from_monday(),
            Period::Month => today.day0(),
        };
        today - Duration::days(days.into())
    }
}

/// The time saved is what `computers` worked, added up, less `took_ms`.
#[derive(Serialize, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct History {
    /// How many commands finished.
    commands: usize,
    computers: Vec<Worked>,
    /// How long at least one of them did.
    took_ms: i64,
    /// The commands that finished last, the last one first.
    done: Vec<Done>,
}

/// How long one computer worked.
#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Worked {
    id: String,
    work_ms: i64,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Done {
    id: u64,
    command: String,
    on: String,
    ran_ms: i64,
    code: i64,
    /// What it printed can still be read (workoutput.rs).
    output: bool,
}

#[tauri::command(async)]
pub fn work_history(project: String, period: Period) -> Result<History, String> {
    let from = midnight(period.first_day(Local::now().date_naive()))?;
    let kept = std::fs::read_to_string(log_path()).unwrap_or_default();
    let project = crate::config::original_of(&project);
    Ok(since(from.timestamp_millis(), &project, &kept))
}

/// What `project`, an original, did after `from`.
fn since(from: i64, project: &str, kept: &str) -> History {
    let mut spans: BTreeMap<String, Vec<(i64, i64)>> = BTreeMap::new();
    let mut ended = Vec::new();
    let runs = kept
        .lines()
        .rev()
        .filter_map(|l| serde_json::from_str(l).ok());
    for run in runs.take_while(|r: &Kept| r.at > from - ORDER_SLACK) {
        let (Some(on), Some(code)) = (run.on, run.code) else {
            continue;
        };
        if run.project != project || run.at <= from {
            continue;
        }
        let start = (run.at - run.ran_ms).max(from);
        spans.entry(on.clone()).or_default().push((start, run.at));
        let done = Done {
            id: run.id,
            command: run.command,
            on,
            ran_ms: run.ran_ms,
            code,
            output: crate::workoutput::is_kept(run.id),
        };
        ended.push((run.at, done));
    }
    let all = spans.values().flatten().copied().collect();
    let worked = spans.into_iter().map(|(id, spans)| Worked {
        id,
        work_ms: covered(spans),
    });
    ended.sort_by_key(|(at, _)| std::cmp::Reverse(*at));
    History {
        commands: ended.len(),
        computers: worked.collect(),
        took_ms: covered(all),
        done: ended
            .into_iter()
            .take(LISTED)
            .map(|(_, done)| done)
            .collect(),
    }
}

/// How long at least one of `spans` lasts.
fn covered(mut spans: Vec<(i64, i64)>) -> i64 {
    spans.sort_unstable();
    let mut until = i64::MIN;
    let mut sum = 0;
    for (start, end) in spans {
        sum += (end - start.max(until)).max(0);
        until = until.max(end);
    }
    sum
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(on: &str, start: i64, end: i64) -> Kept {
        Kept {
            id: end as u64,
            project: "web".into(),
            on: Some(on.into()),
            at: end,
            ran_ms: end - start,
            code: Some(0),
            ..Kept::default()
        }
    }

    fn told(from: i64, runs: &[Kept]) -> History {
        let line = |run| serde_json::to_string(run).unwrap();
        let kept: Vec<String> = runs.iter().map(line).collect();
        since(from, "web", &format!("cut off\n{}\n", kept.join("\n")))
    }

    /// The commands, how long each computer worked and how long that took.
    fn saved(from: i64, runs: &[Kept]) -> (usize, Vec<(String, i64)>, i64) {
        let all = told(from, runs);
        let each = all.computers.into_iter().map(|c| (c.id, c.work_ms));
        (all.commands, each.collect(), all.took_ms)
    }

    #[test]
    fn only_work_done_at_the_same_time_saves_any() {
        let each = |here, mini| vec![("here".to_string(), here), ("mini".to_string(), mini)];
        let one_by_one = [run("here", 0, 100), run("mini", 100, 200)];
        assert_eq!(saved(0, &one_by_one), (2, each(100, 100), 200));
        let together = [
            run("here", 0, 100),
            run("mini", 20, 80),
            run("mini", 90, 150),
        ];
        assert_eq!(saved(0, &together), (3, each(100, 120), 150));
        let on_one = [run("mini", 0, 100), run("mini", 50, 100)];
        assert_eq!(saved(0, &on_one), (2, vec![("mini".into(), 100)], 100));
    }

    #[test]
    fn a_failed_command_is_done_but_not_one_that_was_stopped_or_never_ran() {
        let mini = || run("mini", 0, 50);
        let runs = [
            run("here", 0, 100),
            Kept {
                code: Some(1),
                ..mini()
            },
            Kept {
                code: None,
                ..mini()
            },
            Kept { on: None, ..mini() },
            Kept {
                project: "api".into(),
                ..mini()
            },
        ];
        let all = told(0, &runs);
        assert_eq!(all.commands, 2);
        let done: Vec<_> = all.done.iter().map(|d| (d.on.as_str(), d.code)).collect();
        assert_eq!(done, [("here", 0), ("mini", 1)], "the last one first");
    }

    #[test]
    fn a_week_begins_on_monday_and_a_month_on_its_first() {
        let day = |month, day| NaiveDate::from_ymd_opt(2026, month, day).unwrap();
        let first =
            |today| [Period::Today, Period::Week, Period::Month].map(|p| p.first_day(today));
        assert_eq!(first(day(12, 23)), [day(12, 23), day(12, 21), day(12, 1)]);
        assert_eq!(first(day(12, 1)), [day(12, 1), day(11, 30), day(12, 1)]);
    }

    #[test]
    fn a_new_day_starts_from_nothing() {
        let runs = [run("here", 0, 100), run("mini", 50, 300)];
        assert_eq!(told(300, &runs), History::default());
        let (commands, each, took) = saved(200, &runs);
        assert_eq!((commands, took), (1, 100), "since midnight only");
        assert_eq!(each, [("mini".to_string(), 100)]);
    }

    #[test]
    fn a_long_day_lists_the_last_ones_and_counts_them_all() {
        let runs: Vec<Kept> = (0..150).map(|n| run("here", n, n + 1)).collect();
        let all = told(0, &runs);
        assert_eq!((all.commands, all.done.len()), (150, LISTED));
        assert_eq!((all.done[0].id, all.done[99].id), (150, 51));
    }
}
