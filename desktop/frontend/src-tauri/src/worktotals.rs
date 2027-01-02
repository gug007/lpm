//! What the runs that no longer fit in `~/.lpm/work-runs.jsonl` (worksaved.rs) came
//! to, a day at a time, in `~/.lpm/work-totals.json`. The record is cut once it is
//! full, and time saved that was counted once would be gone from a month, or from all
//! time, without it. The totals say up to which moment they count (`through`) and the
//! record is only counted after it, whatever the period, so nothing is counted twice,
//! whatever a cut that was interrupted left in it.
use crate::localday::midnight;
use crate::worksaved::{covered, Kept};
use chrono::{DateTime, Duration, Local, NaiveDate};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::Path;

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Totals {
    /// The moment up to which they count; the record goes on from there.
    pub(crate) through: i64,
    projects: BTreeMap<String, BTreeMap<NaiveDate, Day>>,
}

/// What one day came to, or its part up to `through`.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Day {
    pub(crate) commands: usize,
    /// How long each computer worked, and how long at least one of them did.
    pub(crate) computers: BTreeMap<String, i64>,
    pub(crate) took_ms: i64,
}

impl Totals {
    /// What `project` did on `first` and the days after it.
    pub(crate) fn days(
        &self,
        project: &str,
        first: NaiveDate,
    ) -> impl Iterator<Item = (&NaiveDate, &Day)> {
        self.projects
            .get(project)
            .into_iter()
            .flat_map(move |days| days.range(first..))
    }

    /// Count the runs up to `through` that aren't yet, each day on its own. A run
    /// still going then counts for what it did until it.
    fn count(&mut self, runs: &[Kept], through: i64) {
        let from = self.through;
        if through <= from {
            return;
        }
        let mut spans: BTreeMap<(&str, NaiveDate), BTreeMap<&str, Vec<(i64, i64)>>> =
            BTreeMap::new();
        for run in runs {
            let (Some(on), Some(_)) = (&run.on, run.code) else {
                continue;
            };
            if run.at <= from {
                continue;
            }
            let (start, end) = ((run.at - run.ran_ms).max(from), run.at.min(through));
            for (day, span) in by_day(start, end) {
                let worked = spans.entry((&run.project, day)).or_default();
                worked.entry(on).or_default().push(span);
            }
            if run.at <= through {
                self.day(&run.project, day_of(run.at)).commands += 1;
            }
        }
        for ((project, day), worked) in spans {
            let took = covered(worked.values().flatten().copied().collect());
            let total = self.day(project, day);
            total.took_ms += took;
            for (on, spans) in worked {
                *total.computers.entry(on.to_string()).or_default() += covered(spans);
            }
        }
        self.through = through;
    }

    fn day(&mut self, project: &str, day: NaiveDate) -> &mut Day {
        let days = self.projects.entry(project.to_string()).or_default();
        days.entry(day).or_default()
    }
}

pub(crate) fn day_of(at: i64) -> NaiveDate {
    DateTime::from_timestamp_millis(at)
        .unwrap_or_default()
        .with_timezone(&Local)
        .date_naive()
}

/// The parts of a span that fall on each day it touches.
fn by_day(mut start: i64, end: i64) -> Vec<(NaiveDate, (i64, i64))> {
    let mut parts = Vec::new();
    while start < end {
        let day = day_of(start);
        let next = midnight(day + Duration::days(1)).map_or(end, |at| at.timestamp_millis());
        let until = if next > start { next.min(end) } else { end };
        parts.push((day, (start, until)));
        start = until;
    }
    parts
}

pub(crate) fn read(path: &Path) -> Totals {
    counted(path).unwrap_or_default()
}

/// Only a missing file means nothing was counted yet. None for one that can't be read
/// or parsed: a cut that took it for empty would write that over all it holds.
fn counted(path: &Path) -> Option<Totals> {
    match std::fs::read(path) {
        Ok(bytes) => serde_json::from_slice(&bytes).ok(),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Some(Totals::default()),
        Err(_) => None,
    }
}

/// Cut the record at `log` back to its newer half once it holds more than `max`
/// bytes, having counted what goes into the totals at `path` first. Left whole when
/// those can't be read or written, to be cut another time.
pub(crate) fn make_room(log: &Path, path: &Path, max: u64) {
    if !std::fs::metadata(log).is_ok_and(|m| m.len() > max) {
        return;
    }
    let Ok(bytes) = std::fs::read(log) else {
        return;
    };
    let half = bytes.len() / 2;
    let cut = bytes[half..]
        .iter()
        .position(|&b| b == b'\n')
        .map_or(bytes.len(), |i| half + i + 1);
    let runs_in = |bytes: &[u8]| -> Vec<Kept> {
        bytes
            .split(|&b| b == b'\n')
            .filter_map(|line| serde_json::from_slice(line).ok())
            .collect()
    };
    // Runs are written down as their results are back, which may be out of order: one
    // that ended before the last of those that go counts with them wherever it is. Not
    // one a clock that was ahead put in the future: nothing would count until then.
    let now = crate::status::now_millis();
    let ended = runs_in(&bytes[..cut]).into_iter().map(|run| run.at);
    let (Some(through), Some(mut totals)) = (ended.filter(|&at| at <= now).max(), counted(path))
    else {
        return;
    };
    totals.count(&runs_in(&bytes), through);
    let Ok(json) = serde_json::to_vec(&totals) else {
        return;
    };
    if write(path, &json).is_ok() {
        let _ = write(log, &bytes[cut..]);
    }
}

fn write(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    crate::fsatomic::write(path, bytes, crate::fsatomic::Mode::Exact(0o600))
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    const HOUR: i64 = 60 * 60 * 1000;

    /// An hour of a day in January, on this computer's clock.
    fn at(day: u32, hour: u32) -> i64 {
        let moment = Local.with_ymd_and_hms(2026, 1, day, hour, 0, 0);
        moment.earliest().unwrap().timestamp_millis()
    }

    fn run(on: &str, start: i64, end: i64) -> Kept {
        Kept {
            project: "web".into(),
            on: Some(on.into()),
            at: end,
            ran_ms: end - start,
            code: Some(0),
            ..Kept::default()
        }
    }

    fn date(day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 1, day).unwrap()
    }

    /// The commands, each computer's work and the time it took, over every day.
    fn sum(totals: &Totals) -> (usize, BTreeMap<String, i64>, i64) {
        let mut all = (0, BTreeMap::new(), 0);
        for (_, day) in totals.days("web", NaiveDate::MIN) {
            all.0 += day.commands;
            all.2 += day.took_ms;
            for (on, ms) in &day.computers {
                *all.1.entry(on.clone()).or_default() += ms;
            }
        }
        all
    }

    #[test]
    fn counting_a_record_in_parts_comes_to_what_it_does_at_once() {
        let runs = [
            run("here", at(4, 9), at(4, 12)),
            run("mini", at(4, 11), at(4, 13)),
            run("mini", at(4, 22), at(5, 3)),
            run("here", at(5, 1), at(5, 2)),
        ];
        let mut once = Totals::default();
        once.count(&runs, at(6, 0));
        for through in [at(4, 10), at(4, 11), at(4, 23), at(5, 0), at(5, 2)] {
            let mut parts = Totals::default();
            parts.count(&runs, through);
            parts.count(&runs, through);
            parts.count(&runs, at(6, 0));
            assert_eq!(parts, once, "cut at {through}");
        }
        let worked = [("here", 4 * HOUR), ("mini", 7 * HOUR)];
        let worked = worked.map(|(on, ms)| (on.to_string(), ms)).into();
        assert_eq!(sum(&once), (4, worked, 9 * HOUR));
    }

    #[test]
    fn a_run_over_midnight_counts_on_both_days_and_as_a_command_on_the_last() {
        let mut totals = Totals::default();
        totals.count(&[run("mini", at(4, 22), at(5, 3))], at(6, 0));
        let days: Vec<_> = totals
            .days("web", date(1))
            .map(|(day, total)| (*day, total.commands, total.took_ms))
            .collect();
        assert_eq!(days, [(date(4), 0, 2 * HOUR), (date(5), 1, 3 * HOUR)]);
        assert_eq!(totals.days("web", date(5)).count(), 1);
        assert_eq!(totals.days("api", date(1)).count(), 0);
    }

    #[test]
    fn one_that_was_stopped_or_never_ran_counts_for_nothing() {
        let whole = || run("mini", at(4, 9), at(4, 10));
        let stopped = Kept {
            code: None,
            ..whole()
        };
        let waited = Kept {
            on: None,
            ..whole()
        };
        let mut totals = Totals::default();
        totals.count(&[stopped, waited], at(6, 0));
        assert_eq!(totals.days("web", date(1)).count(), 0);
    }

    fn lines(runs: &[Kept]) -> String {
        let line = |run| serde_json::to_string(run).unwrap() + "\n";
        runs.iter().map(line).collect()
    }

    #[test]
    fn a_full_record_is_counted_before_it_is_cut() {
        let dir = tempfile::tempdir().unwrap();
        let (log, path) = (dir.path().join("runs"), dir.path().join("totals"));
        // The second half opens with one that ended before the last of the first.
        let runs: Vec<Kept> = [1, 2, 3, 4, 6, 5, 7, 8]
            .map(|h| run("here", at(4, h), at(4, h + 1)))
            .into();
        std::fs::write(&log, lines(&runs)).unwrap();

        make_room(&log, &path, u64::MAX);
        assert!(!path.exists(), "there is room");

        make_room(&log, &path, 10);
        let totals = read(&path);
        let kept = std::fs::read_to_string(&log).unwrap();
        assert_eq!(kept, lines(&runs[5..]));
        assert_eq!(totals.through, at(4, 7));
        assert_eq!(sum(&totals).0, 6, "the one out of order too");

        // Cut again before anything new was written down: nothing counts twice.
        std::fs::write(&log, lines(&runs)).unwrap();
        make_room(&log, &path, 10);
        assert_eq!(read(&path), totals);
    }

    #[test]
    fn totals_that_cannot_be_read_are_not_written_over() {
        let dir = tempfile::tempdir().unwrap();
        let (log, path) = (dir.path().join("runs"), dir.path().join("totals"));
        let runs = lines(&[1, 2, 3, 4].map(|h| run("here", at(4, h), at(4, h + 1))));
        std::fs::write(&log, &runs).unwrap();
        std::fs::write(&path, "{\"through\":5,\"proj").unwrap();
        make_room(&log, &path, 10);
        assert_eq!(std::fs::read(&path).unwrap(), b"{\"through\":5,\"proj");
        assert_eq!(std::fs::read_to_string(&log).unwrap(), runs);
    }

    #[test]
    fn a_run_from_the_future_does_not_take_the_totals_there() {
        let dir = tempfile::tempdir().unwrap();
        let (log, path) = (dir.path().join("runs"), dir.path().join("totals"));
        let now = crate::status::now_millis();
        let ended = |hours: i64| run("here", now + (hours - 1) * HOUR, now + hours * HOUR);
        let runs = [-9, -8, 9000, -7, -6, -5, -4, -3, -2, -1].map(ended);
        std::fs::write(&log, lines(&runs)).unwrap();
        make_room(&log, &path, 10);
        assert!(read(&path).through < now);
        let (commands, log) = (sum(&read(&path)).0, std::fs::read_to_string(&log).unwrap());
        assert_eq!(
            commands + log.lines().count(),
            9,
            "but the one from the future"
        );
    }

    #[test]
    fn a_record_whose_totals_cannot_be_written_stays_whole() {
        let dir = tempfile::tempdir().unwrap();
        let log = dir.path().join("runs");
        let runs = [
            run("here", at(4, 1), at(4, 2)),
            run("here", at(4, 2), at(4, 3)),
        ];
        std::fs::write(&log, lines(&runs)).unwrap();
        make_room(&log, &dir.path().join("gone").join("totals"), 10);
        assert_eq!(std::fs::read_to_string(&log).unwrap(), lines(&runs));
    }
}
