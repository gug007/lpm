use crate::todos_model::*;

fn todo(status: TodoStatus) -> Todo {
    let mut t = new_todo("a".into(), "saas-app", "Fix the webhook", 1).unwrap();
    t.status = status;
    t
}

fn to(status: TodoStatus) -> TodoChange {
    TodoChange { status: Some(status), ..TodoChange::default() }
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
fn running_stamps_its_start_and_keeps_its_tab_until_done() {
    let mut t = todo(TodoStatus::Todo);
    let change = TodoChange { tab: Some("t-3".into()), agent: Some("claude".into()), ..to(TodoStatus::Running) };
    apply(&mut t, change, 10).unwrap();
    assert_eq!((t.status, t.run_at, t.tab.as_str()), (TodoStatus::Running, 10, "t-3"));
    apply(&mut t, to(TodoStatus::Review), 20).unwrap();
    assert_eq!((t.status, t.run_at, t.tab.as_str()), (TodoStatus::Review, 10, "t-3"));
    assert_eq!(t.agent, "claude");
    apply(&mut t, to(TodoStatus::Done), 30).unwrap();
    assert_eq!(t.tab, "");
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
    apply(&mut t, TodoChange { project: Some("api".into()), ..TodoChange::default() }, 3).unwrap();
    apply(&mut t, to(TodoStatus::Running), 4).unwrap();
    assert_eq!(t.status, TodoStatus::Running);
}

#[test]
fn an_edit_cant_empty_the_text() {
    let mut t = todo(TodoStatus::Todo);
    let change = TodoChange { text: Some("  ".into()), ..TodoChange::default() };
    assert!(apply(&mut t, change, 2).is_err());
    assert_eq!(t.text, "Fix the webhook");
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
