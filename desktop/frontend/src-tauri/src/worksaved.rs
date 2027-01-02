//! A record of each run on a project's computers (workruns.rs), kept in
//! `~/.lpm/work-runs.jsonl`, and what it says of today, this week, this month or all
//! time: the commands that finished, and how much sooner that was because the computers
//! worked at the same time. Runs it has no more room for are counted a last time, in
//! the totals beside it (worktotals.rs).
use crate::localday::midnight;
use crate::worktotals::{self, Totals};
use crate::workwaits::{SentTo, Times};
use chrono::{Datelike, Duration, Local, NaiveDate};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;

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

fn log_in(dir: &Path) -> PathBuf {
    dir.join("work-runs.jsonl")
}

fn totals_in(dir: &Path) -> PathBuf {
    dir.join("work-totals.json")
}

pub(crate) fn keep(run: &Kept) {
    keep_in(&crate::config::lpm_dir(), run, LOG_MAX_BYTES);
    KEPT.fetch_add(1, Ordering::SeqCst);
}

fn keep_in(dir: &Path, run: &Kept, max: u64) {
    static ONE: Mutex<()> = Mutex::new(());
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    worktotals::make_room(&log_in(dir), &totals_in(dir), max);
    // Twice that only where the totals can't be read or written: it has to end somewhere.
    crate::cappedlog::append(&log_in(dir), 2 * max, run);
}

#[derive(Deserialize, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub enum Period {
    Today,
    Week,
    Month,
    All,
}

impl Period {
    /// The day it began, with `today` in it: a week does on Monday. None for all time.
    fn first_day(self, today: NaiveDate) -> Option<NaiveDate> {
        let days = match self {
            Period::Today => 0,
            Period::Week => today.weekday().num_days_from_monday(),
            Period::Month => today.day0(),
            Period::All => return None,
        };
        Some(today - Duration::days(days.into()))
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
    /// For all time, the day the first one it knows of was at work: lpm may have been
    /// in use for longer than it kept a record, or totals of one.
    #[serde(skip_serializing_if = "Option::is_none")]
    since: Option<NaiveDate>,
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
    let first = period.first_day(Local::now().date_naive());
    let project = crate::config::original_of(&project);
    told_in(&crate::config::lpm_dir(), first, &project)
}

fn told_in(dir: &Path, first: Option<NaiveDate>, project: &str) -> Result<History, String> {
    // Before the totals: a record cut meanwhile has what it lost in those.
    let kept = std::fs::read_to_string(log_in(dir)).unwrap_or_default();
    told(first, project, &kept, &worktotals::read(&totals_in(dir)))
}

/// What `project`, an original, did since `first`, or ever: the totals up to where
/// they count, and the record after it.
fn told(
    first: Option<NaiveDate>,
    project: &str,
    kept: &str,
    totals: &Totals,
) -> Result<History, String> {
    let from = match first {
        Some(day) => midnight(day)?.timestamp_millis(),
        None => 0,
    };
    let (mut history, earliest) = since(from.max(totals.through), project, kept);
    let mut days = totals
        .days(project, first.unwrap_or(NaiveDate::MIN))
        .peekable();
    if first.is_none() {
        history.since = days.peek().map(|(day, _)| **day).or(earliest);
    }
    for (_, day) in days {
        history.commands += day.commands;
        history.took_ms += day.took_ms;
        for (id, work_ms) in &day.computers {
            match history.computers.iter_mut().find(|c| c.id == *id) {
                Some(computer) => computer.work_ms += work_ms,
                None => history.computers.push(Worked {
                    id: id.clone(),
                    work_ms: *work_ms,
                }),
            }
        }
    }
    history.computers.sort_by(|a, b| a.id.cmp(&b.id));
    Ok(history)
}

/// What `project` did after `from` by the record, and the day it began to.
fn since(from: i64, project: &str, kept: &str) -> (History, Option<NaiveDate>) {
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
    let all: Vec<(i64, i64)> = spans.values().flatten().copied().collect();
    let earliest = all
        .iter()
        .map(|&(start, _)| worktotals::day_of(start))
        .min();
    let worked = spans.into_iter().map(|(id, spans)| Worked {
        id,
        work_ms: covered(spans),
    });
    ended.sort_by_key(|(at, _)| std::cmp::Reverse(*at));
    let history = History {
        commands: ended.len(),
        computers: worked.collect(),
        took_ms: covered(all),
        done: ended
            .into_iter()
            .take(LISTED)
            .map(|(_, done)| done)
            .collect(),
        since: None,
    };
    (history, earliest)
}

/// How long at least one of `spans` lasts.
pub(crate) fn covered(mut spans: Vec<(i64, i64)>) -> i64 {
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

    fn lines(runs: &[Kept]) -> String {
        let line = |run| serde_json::to_string(run).unwrap();
        let kept: Vec<String> = runs.iter().map(line).collect();
        format!("cut off\n{}\n", kept.join("\n"))
    }

    fn recorded(from: i64, runs: &[Kept]) -> History {
        since(from, "web", &lines(runs)).0
    }

    /// The commands, how long each computer worked and how long that took.
    fn saved(from: i64, runs: &[Kept]) -> (usize, Vec<(String, i64)>, i64) {
        let all = recorded(from, runs);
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
        let all = recorded(0, &runs);
        assert_eq!(all.commands, 2);
        let done: Vec<_> = all.done.iter().map(|d| (d.on.as_str(), d.code)).collect();
        assert_eq!(done, [("here", 0), ("mini", 1)], "the last one first");
    }

    #[test]
    fn a_week_begins_on_monday_and_a_month_on_its_first() {
        let day = |month, day| NaiveDate::from_ymd_opt(2026, month, day).unwrap();
        let first = |today| {
            [Period::Today, Period::Week, Period::Month].map(|p| p.first_day(today).unwrap())
        };
        assert_eq!(first(day(12, 23)), [day(12, 23), day(12, 21), day(12, 1)]);
        assert_eq!(first(day(12, 1)), [day(12, 1), day(11, 30), day(12, 1)]);
        assert_eq!(Period::All.first_day(day(12, 1)), None);
    }

    /// What is told is the same however much of the record has been cut.
    #[test]
    fn a_cut_record_and_its_totals_tell_what_the_whole_one_did() {
        let day = |day| NaiveDate::from_ymd_opt(2026, 1, day).unwrap();
        let hour = |d, h: i64| midnight(day(d)).unwrap().timestamp_millis() + h * 3_600_000;
        let runs: Vec<Kept> = (4..12)
            .flat_map(|d| {
                [
                    run("here", hour(d, 9), hour(d, 12)),
                    run("mini", hour(d, 10), hour(d, 14)),
                    run("mini", hour(d, 22), hour(d, 27)),
                ]
            })
            .collect();
        let whole = lines(&runs);
        let dir = tempfile::tempdir().unwrap();
        let (log, path) = (dir.path().join("runs"), dir.path().join("totals"));
        std::fs::write(&log, &whole).unwrap();
        for cuts in 0..4 {
            let (kept, totals) = (
                std::fs::read_to_string(&log).unwrap(),
                worktotals::read(&path),
            );
            assert_eq!(totals.through > 0, cuts > 0);
            for first in [Some(day(11)), Some(day(8)), Some(day(1)), None] {
                let told = |kept: &str, totals: &Totals| {
                    let all = super::told(first, "web", kept, totals).unwrap();
                    (all.commands, all.computers, all.took_ms, all.since)
                };
                assert_eq!(
                    told(&kept, &totals),
                    told(&whole, &Totals::default()),
                    "{cuts} cuts, since {first:?}"
                );
            }
            worktotals::make_room(&log, &path, 10);
        }
        let all = super::told(None, "web", &whole, &Totals::default()).unwrap();
        assert_eq!((all.commands, all.since), (24, Some(day(4))));
        let other = super::told(None, "api", &whole, &worktotals::read(&path)).unwrap();
        assert_eq!(other, History::default());
    }

    #[test]
    fn every_run_written_down_is_still_counted_once_the_record_is_cut() {
        let dir = tempfile::tempdir().unwrap();
        let begin = midnight(NaiveDate::from_ymd_opt(2026, 1, 4).unwrap()).unwrap();
        let minute = |n: i64| begin.timestamp_millis() + n * 60_000;
        for n in 0..200 {
            keep_in(dir.path(), &run("here", minute(n), minute(n + 1)), 2000);
            let all = told_in(dir.path(), None, "web").unwrap();
            assert_eq!(all.commands as i64, n + 1);
            assert_eq!(all.took_ms, minute(n + 1) - minute(0));
        }
        assert!(std::fs::metadata(log_in(dir.path())).unwrap().len() < 2500);
    }

    #[test]
    fn a_new_day_starts_from_nothing() {
        let runs = [run("here", 0, 100), run("mini", 50, 300)];
        assert_eq!(recorded(300, &runs), History::default());
        let (commands, each, took) = saved(200, &runs);
        assert_eq!((commands, took), (1, 100), "since midnight only");
        assert_eq!(each, [("mini".to_string(), 100)]);
    }

    #[test]
    fn a_long_day_lists_the_last_ones_and_counts_them_all() {
        let runs: Vec<Kept> = (0..150).map(|n| run("here", n, n + 1)).collect();
        let all = recorded(0, &runs);
        assert_eq!((all.commands, all.done.len()), (150, LISTED));
        assert_eq!((all.done[0].id, all.done[99].id), (150, 51));
    }
}
