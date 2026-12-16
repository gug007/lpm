//! The two times quiet hours run between, on this machine's own clock.
use chrono::{DateTime, Duration, Local, Timelike};
use serde_json::Value;

pub const SETTINGS_KEY: &str = "quietHours";

const DEFAULT_FROM: u32 = 22 * 60;
const DEFAULT_TO: u32 = 8 * 60;

/// Minutes into the day: quiet from the first up to, not including, the second.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Window {
    from: u32,
    to: u32,
}

impl Window {
    /// The hours Settings holds, when they are on (quietHours.ts reads them the
    /// same way). A start that is also the end is no window.
    pub fn of(settings: &Value) -> Option<Self> {
        let set = settings.get(SETTINGS_KEY)?;
        if set.get("on").and_then(Value::as_bool) != Some(true) {
            return None;
        }
        let time = |key, unset| {
            let time = set.get(key).and_then(Value::as_str).and_then(minutes);
            time.unwrap_or(unset)
        };
        let (from, to) = (time("from", DEFAULT_FROM), time("to", DEFAULT_TO));
        (from != to).then_some(Self { from, to })
    }

    fn holds(self, minute: u32) -> bool {
        if self.from < self.to {
            (self.from..self.to).contains(&minute)
        } else {
            minute >= self.from || minute < self.to
        }
    }

    /// When the quiet `now` falls in ends, in Unix seconds; None when it isn't
    /// quiet.
    pub fn end(self, now: DateTime<Local>) -> Option<i64> {
        let minute = now.hour() * 60 + now.minute();
        if !self.holds(minute) {
            return None;
        }
        let today = now.date_naive();
        let day = if minute < self.to {
            today
        } else {
            today + Duration::days(1)
        };
        let end = crate::jobs::local_epoch(day, self.to)?;
        // The hour clocks fall back through comes twice, so an end in it can be
        // behind `now` while its second round is still quiet.
        Some(end.max(now.timestamp() + 60))
    }
}

/// "22:00" as minutes into the day. Two digits each, as a time field writes it.
fn minutes(time: &str) -> Option<u32> {
    let (h, m) = time.split_once(':')?;
    let part = |s: &str, below: u32| {
        (s.len() == 2 && s.bytes().all(|b| b.is_ascii_digit()))
            .then(|| s.parse::<u32>().ok())
            .flatten()
            .filter(|n| *n < below)
    };
    Some(part(h, 24)? * 60 + part(m, 60)?)
}

/// What a time in the setting may hold.
pub fn is_time(time: &str) -> bool {
    minutes(time).is_some()
}

#[cfg(test)]
#[path = "window_tests.rs"]
mod tests;
