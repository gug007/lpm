//! How much was free on each of the last days, and when the disk is full if it
//! goes on like that. The thread that cleans up by itself (auto.rs) looks once a
//! day; nothing is measured for it. A cleanup, or one big download, says nothing
//! about the pace, so a date is only given when several days agree.
use super::auto;
use super::saved::Saved;
use crate::{diskspace, todos_day};
use serde::{Deserialize, Serialize};

const KEPT: usize = 30;
/// How far back the pace goes by.
const RECENT: u64 = 15 * DAY;
/// Changes from one day to the next, before there is a pace.
const LEAST: usize = 4;
/// Later than this is a guess.
const FAR: f64 = 60.0;
/// Less than this isn't worth a word.
const WORTH_SAYING: u64 = auto::GB;
const DAY: u64 = super::DAY.as_secs();
/// How far back the day may be that today is compared with.
const LOOK_BACK: u64 = 8 * DAY;

/// The latest comes last.
static DAYS: Saved<Vec<Reading>> = Saved::new("disk-free.json", "how much was free");

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Serialize)]
struct Reading {
    /// "2026-12-26", where this computer is.
    day: String,
    /// Unix seconds.
    at: u64,
    free: u64,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Outlook {
    /// At the pace of the last days.
    pub full_in_days: Option<u64>,
    /// How much less is free than on an earlier day, up to a week ago.
    pub less: Option<Less>,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Less {
    pub bytes: u64,
    /// Unix seconds.
    pub since: u64,
}

/// Notes the first look of each day.
pub(super) fn tick() {
    let day = todos_day::today().to_string();
    let days = DAYS.load().unwrap_or_default();
    if days.last().is_some_and(|last| last.day == day) {
        return;
    }
    let Some(space) = diskspace::machine_disk_space() else {
        return;
    };
    let (at, free) = (auto::now(), space.free);
    let _ = DAYS.change(|days| {
        let mut days = days.unwrap_or_default();
        days.push(Reading { day, at, free });
        let many = days.len().saturating_sub(KEPT);
        Ok(days.split_off(many))
    });
}

/// How the free space has changed, and when the disk would be full.
#[tauri::command(async)]
pub fn disk_outlook() -> Outlook {
    let Some(space) = diskspace::machine_disk_space() else {
        return Outlook::default();
    };
    of(&DAYS.load().unwrap_or_default(), auto::now(), space.free)
}

fn of(days: &[Reading], now: u64, free: u64) -> Outlook {
    let since = |span: u64| {
        days.iter()
            .filter(move |day| day.at < now && now - day.at <= span)
    };
    let mut points: Vec<(u64, u64)> = since(RECENT).map(|day| (day.at, day.free)).collect();
    // Today's own is too close to now to tell a pace.
    if points.last().is_some_and(|(at, _)| now - at < DAY / 2) {
        points.pop();
    }
    points.push((now, free));
    let first = since(LOOK_BACK).find(|day| now - day.at >= DAY / 2);
    Outlook {
        full_in_days: pace(&points)
            .map(|pace| free as f64 / pace)
            .filter(|days| *days <= FAR)
            .map(|days| days as u64),
        less: first.and_then(|day| {
            let bytes = day.free.checked_sub(free)?;
            (bytes >= WORTH_SAYING).then_some(Less {
                bytes,
                since: day.at,
            })
        }),
    }
}

/// Bytes a day the disk fills by; None unless most days say so.
fn pace(points: &[(u64, u64)]) -> Option<f64> {
    let change = |two: &[(u64, u64)]| {
        let days = two[1].0.saturating_sub(two[0].0).max(1) as f64 / DAY as f64;
        (two[0].1 as f64 - two[1].1 as f64) / days
    };
    let mut changes: Vec<f64> = points.windows(2).map(change).collect();
    let falls = changes.iter().filter(|change| **change > 0.0).count();
    if changes.len() < LEAST || falls * 4 < changes.len() * 3 {
        return None;
    }
    changes.sort_by(f64::total_cmp);
    let middle = changes[changes.len() / 2];
    // Space a cleanup gave back isn't part of the pace.
    let mean = changes.iter().map(|change| change.max(0.0)).sum::<f64>() / changes.len() as f64;
    Some(middle.min(mean))
}

/// "in about 2 weeks", as the page says it (diskOutlook.ts).
pub(super) fn when(days: u64) -> String {
    match days {
        0 | 1 => "in about a day".into(),
        2..14 => format!("in about {days} days"),
        _ => format!("in about {} weeks", (days + 3) / 7),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const GB: u64 = 1_000_000_000;
    const NOW: u64 = 100 * DAY;

    /// `free` on one day after another, in GB, the last one now.
    fn look(free: &[u64]) -> Outlook {
        let (last, before) = free.split_last().unwrap();
        let days: Vec<Reading> = before
            .iter()
            .enumerate()
            .map(|(i, free)| Reading {
                day: i.to_string(),
                at: NOW - (before.len() - i) as u64 * DAY,
                free: free * GB,
            })
            .collect();
        of(&days, NOW, last * GB)
    }

    #[test]
    fn several_days_at_one_pace_say_when_it_is_full() {
        assert_eq!(look(&[60, 55, 50, 46, 40]).full_in_days, Some(8));
        assert_eq!(look(&[60, 55, 50, 46]).full_in_days, None, "too few");
        assert_eq!(look(&[60, 60, 60, 61, 60, 60]).full_in_days, None);
        assert_eq!(look(&[905, 904, 903, 902, 901]).full_in_days, None, "far");
    }

    #[test]
    fn one_big_day_or_a_cleanup_does_not_set_the_pace() {
        assert_eq!(look(&[100, 100, 100, 100, 40, 40]).full_in_days, None);
        let cleaned = look(&[50, 45, 40, 90, 85, 80, 75, 70, 65, 60]);
        assert_eq!(cleaned.full_in_days, Some(13));
        assert_eq!(look(&[50, 40, 50, 40, 50, 40]).full_in_days, None);
    }

    #[test]
    fn days_the_computer_was_off_count_as_days() {
        let at = |days_ago: u64, free: u64| Reading {
            day: days_ago.to_string(),
            at: NOW - days_ago * DAY,
            free: free * GB,
        };
        let days = [at(14, 100), at(12, 90), at(5, 55), at(1, 35)];
        assert_eq!(of(&days, NOW, 30 * GB).full_in_days, Some(6));
        assert_eq!(of(&days[2..], NOW, 30 * GB).full_in_days, None);
    }

    #[test]
    fn says_how_much_less_is_free_than_up_to_a_week_ago() {
        let less = look(&[90, 80, 75, 71, 70]).less.unwrap();
        assert_eq!((less.bytes, less.since), (20 * GB, NOW - 4 * DAY));
        assert_eq!(look(&[70, 80, 70]).less, None);
        let long: Vec<u64> = (0..20).map(|day| 100 - day).collect();
        assert_eq!(look(&long).less.unwrap().since, NOW - 8 * DAY);
    }

    #[test]
    fn says_when_in_words() {
        let said = [0, 2, 13, 14, 18, 30].map(when);
        assert_eq!(
            said,
            [
                "in about a day",
                "in about 2 days",
                "in about 13 days",
                "in about 2 weeks",
                "in about 3 weeks",
                "in about 4 weeks"
            ]
        );
    }
}
