// A standard five-field cron line (minute hour day-of-month month day-of-week)
// as a job schedule, read in local time like every other lpm schedule. Lists,
// ranges, steps, month and weekday names and the @daily-style shorthands are
// understood (jobcronline.rs); a day matches the way Vixie cron decides it — when both day
// fields are restricted, either one is enough.

use crate::jobcronline::has;
pub(crate) use crate::jobcronline::{parse, CronSpec};
use chrono::{Datelike, Duration, NaiveDate, TimeZone};

/// Far enough to reach the next 29 February from any date, 2100 included.
const SEARCH_DAYS: i64 = 366 * 8 + 2;

impl CronSpec {
    fn day_matches(&self, d: NaiveDate) -> bool {
        if !has(self.months, d.month()) {
            return false;
        }
        let dom = has(self.dom, d.day());
        let dow = has(self.dow, d.weekday().num_days_from_sunday());
        if self.dom_any || self.dow_any {
            dom && dow
        } else {
            dom || dow
        }
    }

    fn day_points(&self, d: NaiveDate) -> Vec<i64> {
        let mut points: Vec<i64> = (0..24)
            .filter(|h| has(self.hours, *h))
            .flat_map(|h| {
                (0..60)
                    .filter(|m| has(self.minutes, *m))
                    .map(move |m| h * 60 + m)
            })
            .filter_map(|at| crate::jobs::local_epoch(d, at))
            .collect();
        points.sort_unstable();
        points.dedup();
        points
    }

    fn days_from(&self, now: i64, forward: bool) -> impl Iterator<Item = NaiveDate> + '_ {
        let today = chrono::Local
            .timestamp_opt(now, 0)
            .single()
            .map(|t| t.date_naive());
        (0..SEARCH_DAYS)
            .filter_map(move |i| {
                today?.checked_add_signed(Duration::days(if forward { i } else { -i }))
            })
            .filter(|d| self.day_matches(*d))
    }

    /// The first run strictly after `now`.
    pub(crate) fn next_after(&self, now: i64) -> Option<i64> {
        self.days_from(now, true)
            .find_map(|d| self.day_points(d).into_iter().find(|p| *p > now))
    }

    /// The latest run at or before `now`.
    pub(crate) fn last_at_or_before(&self, now: i64) -> Option<i64> {
        self.days_from(now, false)
            .find_map(|d| self.day_points(d).into_iter().rev().find(|p| *p <= now))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::jobs::local_epoch;

    const GAP: u64 = 300;

    fn at(y: i32, m: u32, d: u32, h: u32, min: u32) -> i64 {
        local_epoch(NaiveDate::from_ymd_opt(y, m, d).unwrap(), h * 60 + min).unwrap()
    }

    #[test]
    fn finds_the_next_and_the_last_run() {
        // Friday 2026-07-10, 12:00.
        let s = parse("0 18 * * 5", GAP).unwrap();
        let noon = at(2026, 7, 10, 12, 0);
        assert_eq!(s.next_after(noon), Some(at(2026, 7, 10, 18, 0)));
        assert_eq!(
            s.next_after(at(2026, 7, 10, 18, 0)),
            Some(at(2026, 7, 17, 18, 0))
        );
        assert_eq!(s.last_at_or_before(noon), Some(at(2026, 7, 3, 18, 0)));
        assert_eq!(
            s.last_at_or_before(at(2026, 7, 10, 18, 0)),
            Some(at(2026, 7, 10, 18, 0))
        );
    }

    #[test]
    fn either_day_field_is_enough_when_both_are_set() {
        // The 1st, or any Monday: Wed 2026-07-01, then Mon 2026-07-06.
        let s = parse("0 9 1 * mon", GAP).unwrap();
        let start = at(2026, 6, 30, 12, 0);
        let first = s.next_after(start).unwrap();
        assert_eq!(first, at(2026, 7, 1, 9, 0));
        assert_eq!(s.next_after(first), Some(at(2026, 7, 6, 9, 0)));
        // A starred day of month leaves the weekday alone in charge.
        let odd = parse("0 9 */2 * mon", GAP).unwrap();
        assert_eq!(odd.next_after(start), Some(at(2026, 7, 13, 9, 0)));
    }

    #[test]
    fn reaches_a_leap_day_years_away() {
        let s = parse("0 0 29 2 *", GAP).unwrap();
        assert_eq!(
            s.next_after(at(2026, 7, 1, 0, 0)),
            Some(at(2028, 2, 29, 0, 0))
        );
    }
}
