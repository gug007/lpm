//! The day a to-do waits for: how one is written, and what happens when it
//! comes. Days are "YYYY-MM-DD" in this computer's time, so they sort as text.

use crate::todos_model::{ordered_ids, set_order, Todo, TodoStatus};
use chrono::{Datelike, Duration, Months, NaiveDate, Weekday};

const FORMAT: &str = "%Y-%m-%d";

pub const NOT_A_DAY: &str =
    "isn't a day. Use one like 2026-12-29, \"dec 29\", tomorrow, monday, 3d or 2w, or any for no day.";

pub fn today() -> NaiveDate {
    chrono::Local::now().date_naive()
}

pub fn text_of(day: NaiveDate) -> String {
    day.format(FORMAT).to_string()
}

/// A day as the app's own pickers send it: "YYYY-MM-DD", or "" for any day.
pub fn clean_day(day: &str) -> Result<String, String> {
    let day = day.trim();
    if day.is_empty() {
        return Ok(String::new());
    }
    NaiveDate::parse_from_str(day, FORMAT)
        .map(text_of)
        .map_err(|_| format!("\"{day}\" isn't a day."))
}

/// A day as a person types it, such as "dec 29", "monday" or "2w", read as the
/// next one to come; "any" is no day. One that has passed is refused.
pub fn parse_day(text: &str, today: NaiveDate) -> Result<String, String> {
    let typed = text.trim().to_ascii_lowercase().replace(',', " ");
    let words: Vec<&str> = typed.split_whitespace().collect();
    let day = match words.as_slice() {
        [] | ["any"] | ["any", "day"] | ["none"] => return Ok(String::new()),
        ["today"] => Some(today),
        ["tomorrow"] => today.succ_opt(),
        ["in", n, unit] => n.parse().ok().and_then(|n| ahead(today, n, unit)),
        [one] => NaiveDate::parse_from_str(one, FORMAT)
            .ok()
            .or_else(|| next_weekday(today, one))
            .or_else(|| {
                let unit = one.trim_start_matches(|c: char| c.is_ascii_digit());
                let n = one[..one.len() - unit.len()].parse().ok()?;
                ahead(today, n, unit)
            }),
        [a, b] => month_day(a, b)
            .or_else(|| month_day(b, a))
            .and_then(|(m, d)| next_date(today, m, d)),
        [a, b, year] => month_day(a, b)
            .or_else(|| month_day(b, a))
            .zip(year.parse().ok())
            .and_then(|((m, d), y)| NaiveDate::from_ymd_opt(y, m, d)),
        _ => None,
    };
    match day {
        Some(day) if day < today => Err(format!("{} has passed.", text_of(day))),
        Some(day) => Ok(text_of(day)),
        None => Err(format!("\"{}\" {NOT_A_DAY}", text.trim())),
    }
}

fn ahead(today: NaiveDate, n: u32, unit: &str) -> Option<NaiveDate> {
    match unit {
        "d" | "day" | "days" => today.checked_add_signed(Duration::days(n.into())),
        "w" | "week" | "weeks" => today.checked_add_signed(Duration::weeks(n.into())),
        "m" | "month" | "months" => today.checked_add_months(Months::new(n)),
        _ => None,
    }
}

fn next_weekday(today: NaiveDate, name: &str) -> Option<NaiveDate> {
    let wanted: Weekday = name.parse().ok()?;
    (1..=7)
        .map(|n| today + Duration::days(n))
        .find(|d| d.weekday() == wanted)
}

fn month_day(month: &str, day: &str) -> Option<(u32, u32)> {
    let month: chrono::Month = month.parse().ok()?;
    Some((month.number_from_month(), day.parse().ok()?))
}

/// Feb 29 can be up to eight years off, so this looks as far as that.
fn next_date(today: NaiveDate, month: u32, day: u32) -> Option<NaiveDate> {
    (today.year()..=today.year() + 8)
        .filter_map(|y| NaiveDate::from_ymd_opt(y, month, day))
        .find(|d| *d >= today)
}

/// Whether it waits for a day that hasn't come.
pub fn held(todo: &Todo) -> bool {
    todo.status == TodoStatus::Todo && !todo.next_on.is_empty()
}

/// Puts the to-dos whose day has come at the top of To do, and keeps the ones
/// still waiting for theirs at the end, soonest first. True when any changed.
pub fn bring_up_due(items: &mut [Todo], today: NaiveDate) -> bool {
    if !items.iter().any(held) {
        return false;
    }
    let today = text_of(today);
    let place = |t: &Todo| match held(t) {
        true if t.next_on <= today => (0, t.next_on.clone()),
        true => (2, t.next_on.clone()),
        false => (1, String::new()),
    };
    let mut ids: Vec<(u8, String, String)> = ordered_ids(items)
        .into_iter()
        .filter_map(|id| {
            let (group, day) = place(items.iter().find(|t| t.id == id)?);
            Some((group, day, id))
        })
        .collect();
    ids.sort_by(|a, b| (a.0, &a.1).cmp(&(b.0, &b.1)));
    let ranks: Vec<i64> = items.iter().map(|t| t.rank).collect();
    set_order(
        items,
        &ids.into_iter().map(|(_, _, id)| id).collect::<Vec<_>>(),
    );
    let mut changed = items.iter().map(|t| t.rank).ne(ranks);
    for t in items.iter_mut().filter(|t| held(t) && t.next_on <= today) {
        t.next_on.clear();
        t.came_up.clone_from(&today);
        changed = true;
    }
    changed
}

#[cfg(test)]
#[path = "todos_day_tests.rs"]
mod tests;
