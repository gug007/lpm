use super::*;
use chrono::{NaiveDate, TimeZone};
use serde_json::json;

fn hours(from: &str, to: &str) -> Window {
    Window::of(&json!({ "quietHours": { "on": true, "from": from, "to": to } })).expect("a window")
}

fn day(d: u32) -> NaiveDate {
    NaiveDate::from_ymd_opt(2026, 12, d).unwrap()
}

fn at(d: u32, h: u32, m: u32) -> DateTime<Local> {
    Local
        .from_local_datetime(&day(d).and_hms_opt(h, m, 30).unwrap())
        .unwrap()
}

fn ends(window: Window, now: DateTime<Local>) -> Option<NaiveDate> {
    let end = window.end(now)?;
    let end = Local.timestamp_opt(end, 0).unwrap();
    assert_eq!(end.hour() * 60 + end.minute(), window.to);
    assert!(end > now);
    Some(end.date_naive())
}

#[test]
fn off_until_turned_on() {
    for settings in [
        json!({}),
        json!({ "quietHours": { "from": "22:00", "to": "08:00" } }),
        json!({ "quietHours": { "on": false, "from": "22:00", "to": "08:00" } }),
    ] {
        assert_eq!(Window::of(&settings), None);
    }
}

#[test]
fn a_start_that_is_also_the_end_is_never_quiet() {
    let settings = json!({ "quietHours": { "on": true, "from": "22:00", "to": "22:00" } });
    assert_eq!(Window::of(&settings), None);
}

#[test]
fn a_time_it_cannot_read_is_the_default() {
    assert_eq!(hours("10pm", "07:00"), hours("22:00", "07:00"));
    assert_eq!(hours("23:00", "24:00"), hours("23:00", "08:00"));
    let bare = Window::of(&json!({ "quietHours": { "on": true } }));
    assert_eq!(bare, Some(hours("22:00", "08:00")));
}

#[test]
fn a_night_ends_the_next_morning() {
    let night = hours("22:00", "08:00");
    assert_eq!(ends(night, at(16, 21, 59)), None);
    assert_eq!(ends(night, at(16, 22, 0)), Some(day(17)));
    assert_eq!(ends(night, at(16, 23, 59)), Some(day(17)));
    assert_eq!(ends(night, at(17, 0, 0)), Some(day(17)));
    assert_eq!(ends(night, at(17, 7, 59)), Some(day(17)));
    assert_eq!(ends(night, at(17, 8, 0)), None);
}

#[test]
fn a_window_within_a_day_ends_that_day() {
    let lunch = hours("12:00", "13:30");
    assert_eq!(ends(lunch, at(16, 11, 59)), None);
    assert_eq!(ends(lunch, at(16, 12, 0)), Some(day(16)));
    assert_eq!(ends(lunch, at(16, 13, 29)), Some(day(16)));
    assert_eq!(ends(lunch, at(16, 13, 30)), None);
}

#[test]
fn midnight_can_be_either_edge() {
    assert_eq!(ends(hours("22:00", "00:00"), at(16, 23, 0)), Some(day(17)));
    assert_eq!(ends(hours("22:00", "00:00"), at(17, 0, 0)), None);
    assert_eq!(ends(hours("00:00", "07:00"), at(17, 0, 0)), Some(day(17)));
}

#[test]
fn times_are_what_a_time_field_writes() {
    for time in ["00:00", "09:05", "23:59"] {
        assert!(is_time(time), "{time}");
    }
    for time in ["", "9:05", "24:00", "12:60", "12:00:00", "+1:00", "ab:cd"] {
        assert!(!is_time(time), "{time}");
    }
}
