use crate::todos_model::*;

fn todo(status: TodoStatus) -> Todo {
    let mut t = new_todo("a".into(), "saas-app", "Fix the webhook", 1).unwrap();
    t.status = status;
    t
}

fn to(status: TodoStatus) -> TodoChange {
    TodoChange {
        status: Some(status),
        ..TodoChange::default()
    }
}

#[test]
fn a_new_todo_is_trimmed_and_waits_to_be_done() {
    let t = new_todo("a".into(), " saas-app ", "  Add retries\nwith backoff  ", 5).unwrap();
    assert_eq!(t.project, "saas-app");
    assert_eq!(t.text, "Add retries\nwith backoff");
    assert_eq!(t.status, TodoStatus::Todo);
    assert_eq!((t.created_at, t.updated_at), (5, 5));
}

#[test]
fn an_empty_or_huge_todo_is_refused() {
    assert!(new_todo("a".into(), "", "   ", 1).is_err());
    assert!(new_todo("a".into(), "", &"x".repeat(TEXT_MAX + 1), 1).is_err());
}

#[test]
fn running_stamps_its_start_and_the_run_stays_once_done() {
    let mut t = todo(TodoStatus::Todo);
    let change = TodoChange {
        tab: Some("t-3".into()),
        agent: Some("claude".into()),
        ..to(TodoStatus::Running)
    };
    apply(&mut t, change, 10).unwrap();
    assert_eq!(
        (t.status, t.run_at, t.tab.as_str()),
        (TodoStatus::Running, 10, "t-3")
    );
    apply(&mut t, to(TodoStatus::Review), 20).unwrap();
    assert_eq!(
        (t.status, t.run_at, t.tab.as_str()),
        (TodoStatus::Review, 10, "t-3")
    );
    assert_eq!(t.agent, "claude");
    apply(&mut t, to(TodoStatus::Done), 30).unwrap();
    assert_eq!(
        (t.tab.as_str(), t.began_at, t.ended_at, t.worked_ms),
        ("t-3", 10, 20, 10)
    );
    apply(&mut t, to(TodoStatus::Todo), 40).unwrap();
    assert_eq!((t.tab.as_str(), t.began_at, t.ended_at), ("", 0, 0));
}

#[test]
fn a_run_says_how_it_ended_until_it_runs_again() {
    let mut t = todo(TodoStatus::Todo);
    let named = TodoChange {
        session: Some("claude/s-1".into()),
        ..to(TodoStatus::Running)
    };
    apply(&mut t, named, 10).unwrap();
    let stopped = TodoChange {
        ended: Some(TodoEnd::Stopped),
        ..to(TodoStatus::Review)
    };
    apply(&mut t, stopped, 20).unwrap();
    assert_eq!(
        (t.ended, t.session.as_str()),
        (TodoEnd::Stopped, "claude/s-1")
    );
    apply(&mut t, to(TodoStatus::Running), 30).unwrap();
    assert_eq!(
        (t.ended, t.session.as_str(), t.began_at),
        (TodoEnd::Finished, "", 30)
    );
}

#[test]
fn a_run_asked_to_change_something_is_still_the_same_run() {
    let mut t = todo(TodoStatus::Todo);
    let named = TodoChange {
        session: Some("claude/s-1".into()),
        tab: Some("saas-app|t-3".into()),
        ..to(TodoStatus::Running)
    };
    apply(&mut t, named, 10).unwrap();
    apply(&mut t, to(TodoStatus::Review), 20).unwrap();
    let more = TodoChange {
        goes_on: true,
        ..to(TodoStatus::Running)
    };
    apply(&mut t, more, 50).unwrap();
    assert_eq!((t.began_at, t.run_at, t.ended_at), (10, 50, 0));
    assert_eq!(
        (t.session.as_str(), t.tab.as_str()),
        ("claude/s-1", "saas-app|t-3")
    );
    apply(&mut t, to(TodoStatus::Review), 55).unwrap();
    assert_eq!((t.ended_at, t.worked_ms), (55, 15));
}

#[test]
fn a_todo_ticked_without_a_run_keeps_nothing_of_one() {
    let mut t = todo(TodoStatus::Todo);
    t.tab = "saas-app|t-2".into();
    apply(&mut t, to(TodoStatus::Done), 10).unwrap();
    assert_eq!((t.tab.as_str(), t.began_at), ("", 0));
}

#[test]
fn a_waiting_todo_notes_the_tab_it_sits_in_and_a_run_keeps_its_own() {
    let tab = |tab: &str| TodoChange {
        tab: Some(tab.into()),
        ..TodoChange::default()
    };
    let mut t = todo(TodoStatus::Todo);
    apply(&mut t, tab("saas-app|t-2"), 2).unwrap();
    assert_eq!(
        (t.status, t.run_at, t.tab.as_str()),
        (TodoStatus::Todo, 0, "saas-app|t-2")
    );
    apply(&mut t, tab(""), 3).unwrap();
    assert_eq!(t.tab, "");

    let sent = TodoChange {
        tab: Some("saas-app|t-2".into()),
        ..to(TodoStatus::Running)
    };
    apply(&mut t, sent, 4).unwrap();
    apply(&mut t, tab(""), 5).unwrap();
    assert_eq!(t.tab, "saas-app|t-2");
    apply(&mut t, tab("saas-app|t-9"), 6).unwrap();
    assert_eq!(t.tab, "saas-app|t-9");
}

#[test]
fn done_stamps_when_and_undoing_it_clears_that() {
    let mut t = todo(TodoStatus::Review);
    apply(&mut t, to(TodoStatus::Done), 30).unwrap();
    assert_eq!(t.done_at, 30);
    apply(&mut t, to(TodoStatus::Todo), 40).unwrap();
    assert_eq!((t.status, t.done_at), (TodoStatus::Todo, 0));
}

#[test]
fn an_inbox_todo_cant_run_until_it_has_a_project() {
    let mut t = new_todo("a".into(), "", "Try Postgres 18", 1).unwrap();
    assert!(apply(&mut t, to(TodoStatus::Running), 2).is_err());
    apply(
        &mut t,
        TodoChange {
            project: Some("api".into()),
            ..TodoChange::default()
        },
        3,
    )
    .unwrap();
    apply(&mut t, to(TodoStatus::Running), 4).unwrap();
    assert_eq!(t.status, TodoStatus::Running);
}

#[test]
fn an_edit_cant_empty_the_text() {
    let mut t = todo(TodoStatus::Todo);
    let change = TodoChange {
        text: Some("  ".into()),
        ..TodoChange::default()
    };
    assert!(apply(&mut t, change, 2).is_err());
    assert_eq!(t.text, "Fix the webhook");
}

#[test]
fn a_refused_edit_changes_nothing() {
    let mut t = todo(TodoStatus::Todo);
    let before = t.clone();
    let change = TodoChange {
        text: Some("New text".into()),
        next_on: Some("someday".into()),
        ..TodoChange::default()
    };
    assert!(apply(&mut t, change, 2).is_err());
    assert_eq!(t, before);
}

#[test]
fn old_done_todos_are_dropped_and_open_ones_kept() {
    let mut old = todo(TodoStatus::Done);
    old.done_at = 0;
    let mut recent = todo(TodoStatus::Done);
    recent.done_at = DONE_KEEP_MS;
    let open = todo(TodoStatus::Todo);
    let mut items = vec![old, recent.clone(), open.clone()];
    assert!(prune(&mut items, DONE_KEEP_MS + 1));
    assert_eq!(items, vec![recent, open]);
}

#[test]
fn a_todo_from_an_older_file_reads_with_defaults() {
    let t: Todo = serde_json::from_str(r#"{"id":"a","text":"Do it","createdAt":1}"#).unwrap();
    assert_eq!((t.project.as_str(), t.status), ("", TodoStatus::Todo));
}

fn waiting(project: &str, id: &str, created: i64) -> Todo {
    new_todo(id.into(), project, id, created).unwrap()
}

fn order(items: &[Todo]) -> Vec<String> {
    waiting_in_order(items).into_iter().map(|t| t.id).collect()
}

#[test]
fn a_list_saved_before_places_stays_newest_first() {
    let items = vec![waiting("p", "old", 1), waiting("p", "new", 2)];
    assert_eq!(order(&items), ["new", "old"]);
}

#[test]
fn a_new_todo_lands_below_up_next_and_a_short_list_gains_it_at_the_end() {
    let mut items = Vec::new();
    for (i, id) in ["a", "b"].iter().enumerate() {
        place_new(&mut items, waiting("p", id, i as i64));
    }
    assert_eq!(order(&items), ["a", "b"]);
    for (i, id) in ["c", "d", "e"].iter().enumerate() {
        place_new(&mut items, waiting("p", id, 10 + i as i64));
    }
    assert_eq!(order(&items), ["a", "b", "c", "e", "d"]);
}

#[test]
fn a_new_todo_keeps_its_own_projects_up_next_too() {
    let mut items = Vec::new();
    for (i, (project, id)) in [
        ("q", "q1"),
        ("q", "q2"),
        ("q", "q3"),
        ("p", "p1"),
        ("p", "p2"),
        ("p", "p3"),
    ]
    .iter()
    .enumerate()
    {
        place_new(&mut items, waiting(project, id, i as i64));
    }
    let before = order(&items);
    place_new(&mut items, waiting("p", "p4", 99));
    assert_eq!(before, ["q1", "q2", "q3", "p3", "p2", "p1"]);
    assert_eq!(order(&items), ["q1", "q2", "q3", "p3", "p2", "p1", "p4"]);
}

#[test]
fn moving_puts_it_before_or_after_another_or_at_the_end() {
    let mut items = vec![
        waiting("p", "a", 3),
        waiting("p", "b", 2),
        waiting("p", "c", 1),
    ];
    move_todo(&mut items, "c", Some("a"), None).unwrap();
    assert_eq!(order(&items), ["c", "a", "b"]);
    move_todo(&mut items, "c", None, Some("b")).unwrap();
    assert_eq!(order(&items), ["a", "b", "c"]);
    move_todo(&mut items, "a", None, None).unwrap();
    assert_eq!(order(&items), ["b", "c", "a"]);
    assert!(move_todo(&mut items, "gone", None, None).is_err());
    assert!(move_todo(&mut items, "a", Some("gone"), None).is_err());
}

#[test]
fn a_run_that_comes_back_keeps_its_place() {
    let mut items = vec![
        waiting("p", "a", 3),
        waiting("p", "b", 2),
        waiting("p", "c", 1),
    ];
    move_todo(&mut items, "a", None, None).unwrap();
    apply(&mut items[1], to(TodoStatus::Running), 5).unwrap();
    assert_eq!(order(&items), ["c", "a"]);
    apply(&mut items[1], to(TodoStatus::Todo), 6).unwrap();
    assert_eq!(order(&items), ["b", "c", "a"]);
}

#[test]
fn deleted_ones_go_back_as_they_were_each_in_its_place() {
    let mut items = vec![
        waiting("shop", "a", 4),
        waiting("shop", "b", 3),
        waiting("shop", "c", 2),
        waiting("shop", "d", 1),
    ];
    items[1].session = "claude/s1".into();
    items[1].done_at = 7;
    items[1].status = TodoStatus::Done;
    let was = order(&items);
    let gone: Vec<Todo> = items.extract_if(1..3, |_| true).collect();
    put_back(&mut items, gone.clone(), &was);
    assert_eq!(order(&items), was);
    let b = items.iter().find(|t| t.id == "b").unwrap();
    assert_eq!((b.session.as_str(), b.done_at), ("claude/s1", 7));

    put_back(&mut items, gone, &was);
    assert_eq!(items.len(), 4, "asked twice, it is there once");

    items.retain(|t| t.id == "a");
    put_back(&mut items, vec![waiting("shop", "d", 1)], &was);
    assert_eq!(order(&items), ["a", "d"]);
}
