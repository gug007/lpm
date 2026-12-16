use super::*;
use crate::todos_model::{apply, move_todo, new_todo, place_new, waiting_in_order, TodoChange};

fn day(text: &str) -> NaiveDate {
    NaiveDate::parse_from_str(text, FORMAT).unwrap()
}

/// A Friday.
fn now() -> NaiveDate {
    day("2026-12-11")
}

fn add(items: &mut Vec<Todo>, id: &str, next_on: &str) {
    let created = items.len() as i64 + 1;
    let mut t = new_todo(id.into(), "p", id, created).unwrap();
    t.next_on = next_on.into();
    place_new(items, t);
    bring_up_due(items, now());
}

fn order(items: &[Todo]) -> Vec<String> {
    waiting_in_order(items).into_iter().map(|t| t.id).collect()
}

#[test]
fn days_read_as_a_person_types_them() {
    for (typed, read) in [
        ("2026-12-29", "2026-12-29"),
        ("dec 29", "2026-12-29"),
        ("29 December", "2026-12-29"),
        ("Dec 29, 2027", "2027-12-29"),
        ("jan 5", "2027-01-05"),
        ("feb 29", "2028-02-29"),
        ("today", "2026-12-11"),
        ("Tomorrow", "2026-12-12"),
        ("monday", "2026-12-14"),
        ("fri", "2026-12-18"),
        ("3d", "2026-12-14"),
        ("2w", "2026-12-25"),
        ("in 2 weeks", "2026-12-25"),
        ("1m", "2027-01-11"),
        ("any", ""),
        ("", ""),
    ] {
        assert_eq!(parse_day(typed, now()).as_deref(), Ok(read), "{typed}");
    }
}

#[test]
fn a_day_that_passed_or_isnt_one_is_refused() {
    assert_eq!(
        parse_day("2026-12-10", now()).unwrap_err(),
        "2026-12-10 has passed."
    );
    for bad in [
        "soon",
        "29",
        "dec 32",
        "2026-13-01",
        "3x",
        "next year sometime",
        "é",
    ] {
        assert!(parse_day(bad, now()).is_err(), "{bad}");
    }
    assert!(clean_day("dec 29").is_err());
    assert_eq!(clean_day(" 2026-12-29 ").as_deref(), Ok("2026-12-29"));
}

#[test]
fn a_dated_todo_waits_at_the_end_soonest_first() {
    let mut items = Vec::new();
    add(&mut items, "late", "2026-12-29");
    add(&mut items, "a", "");
    add(&mut items, "soon", "2026-12-17");
    add(&mut items, "b", "");
    assert_eq!(order(&items), ["a", "b", "soon", "late"]);
    move_todo(&mut items, "late", Some("a"), None).unwrap();
    bring_up_due(&mut items, now());
    assert_eq!(order(&items), ["a", "b", "soon", "late"]);
}

#[test]
fn a_dated_todo_doesnt_count_toward_up_next() {
    let mut items = Vec::new();
    for id in ["a", "b", "c", "d"] {
        add(&mut items, id, "");
    }
    add(&mut items, "held", "2026-12-29");
    assert_eq!(order(&items), ["a", "b", "c", "d", "held"]);
    add(&mut items, "new", "");
    assert_eq!(order(&items), ["a", "b", "c", "new", "d", "held"]);
}

#[test]
fn it_comes_up_first_on_its_day_and_then_keeps_the_place_its_given() {
    let mut items = Vec::new();
    add(&mut items, "a", "");
    add(&mut items, "second", "2026-12-29");
    add(&mut items, "first", "2026-12-28");
    assert!(!bring_up_due(&mut items, day("2026-12-27")));
    assert!(bring_up_due(&mut items, day("2026-12-30")));
    assert_eq!(order(&items), ["first", "second", "a"]);
    let first = items.iter().find(|t| t.id == "first").unwrap();
    assert_eq!(
        (first.next_on.as_str(), first.came_up.as_str()),
        ("", "2026-12-30")
    );
    move_todo(&mut items, "first", None, None).unwrap();
    assert!(!bring_up_due(&mut items, day("2026-12-30")));
    assert_eq!(order(&items), ["second", "a", "first"]);
}

#[test]
fn running_it_early_lets_go_of_its_day_and_ticking_it_keeps_it() {
    let mut items = Vec::new();
    add(&mut items, "a", "2026-12-29");
    let to = |status| TodoChange {
        status: Some(status),
        ..TodoChange::default()
    };
    apply(&mut items[0], to(TodoStatus::Done), 2).unwrap();
    assert!(!held(&items[0]));
    apply(&mut items[0], to(TodoStatus::Todo), 3).unwrap();
    assert!(held(&items[0]));
    apply(&mut items[0], to(TodoStatus::Running), 4).unwrap();
    assert_eq!(items[0].next_on, "");
}

#[test]
fn an_edit_sets_moves_and_clears_the_day() {
    let mut items = Vec::new();
    add(&mut items, "a", "");
    let on = |day: &str| TodoChange {
        next_on: Some(day.into()),
        ..TodoChange::default()
    };
    apply(&mut items[0], on("2026-12-29"), 2).unwrap();
    assert!(held(&items[0]));
    assert!(apply(&mut items[0], on("someday"), 3).is_err());
    apply(&mut items[0], on(""), 4).unwrap();
    assert!(!held(&items[0]));
}

#[test]
fn a_list_without_days_is_left_alone() {
    let mut items = vec![
        new_todo("old".into(), "p", "x", 1).unwrap(),
        new_todo("new".into(), "p", "x", 2).unwrap(),
    ];
    assert!(!bring_up_due(&mut items, now()));
    assert_eq!(order(&items), ["new", "old"]);
}
