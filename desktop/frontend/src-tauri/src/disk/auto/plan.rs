//! What the owner asked for, and when the next cleanup is due.
use super::Kept;
use serde_json::Value;
use std::time::Duration;

/// `{on, every, unusedDays, belowGb, forGood}`, as src/autoCleanup.ts writes it. Per
/// machine (syncsurface.rs): what may be deleted here is decided here.
pub(crate) const SETTINGS_KEY: &str = "autoCleanup";
pub(crate) const EVERY: &[&str] = &["day", "week", "month"];
pub(crate) const UNUSED_DAYS: &[u64] = &[1, 3, 7, 30];
/// 0 is never.
pub(crate) const BELOW_GB: &[u64] = &[0, 50, 100, 200];

const HOUR: u64 = 60 * 60;
pub(super) const DAY: u64 = 24 * HOUR;
/// As the page counts them (diskItems.ts).
pub(crate) const GB: u64 = if cfg!(windows) {
    1 << 30
} else {
    1_000_000_000
};

/// With less free than this, waiting until nobody is around can be too late.
const NEARLY_FULL: u64 = 10 * GB;
/// Enough again to go back to waiting.
const ENOUGH: u64 = 20 * GB;
/// A disk that can fill up within the hour is looked at more often.
const WATCH_BELOW: u64 = 50 * GB;

pub(super) fn is_nearly_full(free: Option<u64>) -> bool {
    free.is_some_and(|free| free < NEARLY_FULL)
}

/// Whether what a full disk made urgent still is.
pub(super) fn is_still_urgent(free: Option<u64>) -> bool {
    free.is_some_and(|free| free < ENOUGH)
}

/// How long the free space may go unread.
pub(super) fn nap(free: Option<u64>) -> Duration {
    match free {
        Some(free) if free < WATCH_BELOW => Duration::from_secs(10 * 60),
        _ => Duration::from_secs(HOUR),
    }
}

/// What a cleanup comes for.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) enum Why {
    /// It's time for it, once nobody is around.
    Due,
    /// The disk is nearly full.
    Full,
    /// Its owner clicked for one now (asked.rs).
    Asked,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Plan {
    /// Seconds from one cleanup to the next.
    pub every: u64,
    pub unused_days: u64,
    /// Clean up early with fewer bytes free than this.
    pub below: u64,
    /// Take ticked simulators and the like, too, which can't be restored.
    pub for_good: bool,
}

impl Plan {
    /// None while it's off.
    pub fn chosen(settings: &Value) -> Option<Plan> {
        let chosen = settings.get(SETTINGS_KEY)?;
        let number = |key: &str, offered: &[u64], otherwise: u64| {
            chosen
                .get(key)
                .and_then(Value::as_u64)
                .filter(|n| offered.contains(n))
                .unwrap_or(otherwise)
        };
        let days = match chosen.get("every").and_then(Value::as_str) {
            Some("day") => 1,
            Some("month") => 30,
            _ => 7,
        };
        (chosen.get("on") == Some(&Value::Bool(true))).then(|| Plan {
            every: days * DAY,
            unused_days: number("unusedDays", UNUSED_DAYS, 3),
            below: number("belowGb", BELOW_GB, 100) * GB,
            for_good: chosen.get("forGood") == Some(&Value::Bool(true)),
        })
    }

    pub fn unused(&self) -> Duration {
        Duration::from_secs(self.unused_days * DAY)
    }

    /// Whether less is free than the owner wants.
    pub fn is_low(&self, free: Option<u64>) -> bool {
        free.is_some_and(|free| free < self.below)
    }

    /// Whether the disk is so full that the next one shouldn't wait until nobody
    /// is around. Never for someone who said not to clean up early.
    pub fn is_urgent(&self, free: Option<u64>) -> bool {
        self.below > 0 && is_nearly_full(free)
    }

    pub fn why_now(&self, is_asked: bool, free: Option<u64>) -> Why {
        match (is_asked, self.is_urgent(free)) {
            (true, _) => Why::Asked,
            (_, true) => Why::Full,
            _ => Why::Due,
        }
    }

    /// When the next one is due, with `free` bytes free now. Space that stays low
    /// is no reason to go over the whole disk again within a day, unless it's
    /// nearly full and the last one helped.
    pub fn next(&self, kept: &Kept, free: Option<u64>) -> u64 {
        let last = kept.last.as_ref();
        let started = last.map(|last| last.started);
        let regular = kept.on_since.max(started).unwrap_or(0) + self.every;
        if !self.is_low(free) {
            return regular;
        }
        let wait = match (self.is_urgent(free), last) {
            (true, Some(last)) if last.cleaned.is_empty() => 6 * HOUR,
            (true, _) => HOUR,
            (false, _) => DAY,
        };
        regular.min(started.map_or(0, |started| started + wait))
    }
}

#[cfg(test)]
mod tests {
    use super::super::Cleanup;
    use super::*;
    use serde_json::json;

    fn weekly() -> Plan {
        Plan::chosen(&json!({ SETTINGS_KEY: { "on": true } })).unwrap()
    }

    fn kept(on_since: u64, last: Option<u64>) -> Kept {
        Kept {
            on_since: Some(on_since),
            last: last.map(|started| Cleanup {
                started,
                finished: Some(started + 60),
                ..Cleanup::default()
            }),
            ..Kept::default()
        }
    }

    #[test]
    fn is_off_until_turned_on() {
        assert_eq!(Plan::chosen(&json!({})), None);
        assert_eq!(Plan::chosen(&json!({ SETTINGS_KEY: {} })), None);
        assert_eq!(
            Plan::chosen(&json!({ SETTINGS_KEY: { "on": "yes" } })),
            None
        );
        assert_eq!(Plan::chosen(&json!({ SETTINGS_KEY: true })), None);
    }

    #[test]
    fn takes_only_what_the_page_offers() {
        let chosen = |settings: Value| Plan::chosen(&json!({ SETTINGS_KEY: settings }));
        assert_eq!(
            chosen(json!({ "on": true, "every": "day", "unusedDays": 7, "belowGb": 0 })),
            Some(Plan {
                every: DAY,
                unused_days: 7,
                below: 0,
                for_good: false,
            })
        );
        let odd = json!({ "on": true, "every": "hour", "unusedDays": 0, "belowGb": 9000 });
        assert_eq!(chosen(odd), Some(weekly()));
        assert_eq!(weekly().unused_days, 3);
        assert_eq!(weekly().below, 100 * GB);
        let for_good = |word: Value| {
            chosen(json!({ "on": true, "forGood": word })).is_some_and(|plan| plan.for_good)
        };
        assert!(for_good(json!(true)) && !for_good(json!("yes")) && !weekly().for_good);
    }

    #[test]
    fn the_first_one_comes_an_interval_after_it_is_turned_on() {
        let plan = weekly();
        assert_eq!(plan.next(&kept(1_000, None), None), 1_000 + 7 * DAY);
        assert_eq!(plan.next(&kept(1_000, Some(5 * DAY)), None), 12 * DAY);
        let turned_on_again = kept(8 * DAY, Some(5 * DAY));
        assert_eq!(plan.next(&turned_on_again, None), 15 * DAY);
    }

    #[test]
    fn low_space_brings_it_forward_once_a_day() {
        let plan = weekly();
        let on = kept(1_000, None);
        assert_eq!(plan.next(&on, Some(100 * GB)), 1_000 + 7 * DAY);
        assert_eq!(plan.next(&on, Some(100 * GB - 1)), 0);
        let just_done = kept(1_000, Some(2_000));
        assert_eq!(plan.next(&just_done, Some(50 * GB)), 2_000 + DAY);
        let daily = Plan {
            every: DAY / 2,
            ..plan
        };
        assert_eq!(daily.next(&just_done, Some(50 * GB)), 2_000 + DAY / 2);
        let never = Plan { below: 0, ..plan };
        assert_eq!(never.next(&on, Some(0)), 1_000 + 7 * DAY);
        assert!(!never.is_urgent(Some(0)));
    }

    #[test]
    fn a_nearly_full_disk_is_urgent_until_there_is_enough_again() {
        let plan = weekly();
        assert!(plan.is_urgent(Some(10 * GB - 1)));
        assert!(!plan.is_urgent(Some(10 * GB)) && !plan.is_urgent(None));
        assert!(is_still_urgent(Some(19 * GB)) && !is_still_urgent(Some(20 * GB)));
        assert!(nap(Some(30 * GB)) < nap(Some(80 * GB)));

        let nothing = kept(1_000, Some(2_000));
        assert_eq!(plan.next(&nothing, Some(GB)), 2_000 + 6 * HOUR);
        let mut helped = nothing;
        helped.last.as_mut().unwrap().cleaned = vec![super::super::Gone {
            group: crate::disk::Group::Build,
            name: "web".into(),
            freed: GB,
        }];
        assert_eq!(plan.next(&helped, Some(GB)), 2_000 + HOUR);
        assert_eq!(plan.next(&helped, Some(30 * GB)), 2_000 + DAY);
    }
}
