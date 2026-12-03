use super::*;
use crate::agent_conversation::What;
use serde_json::json;

fn update(
    list: &mut TodoList,
    name: &str,
    id: &str,
    input: Value,
) -> Option<Vec<(String, TodoState)>> {
    let mut call = ToolCall::new(What::Other, "Updating the to-do list", "");
    list.started(name, id, &input, &mut call);
    call.todos.map(|todos| {
        todos
            .into_iter()
            .map(|todo| (todo.text, todo.state))
            .collect()
    })
}

fn todo(text: &str, state: TodoState) -> (String, TodoState) {
    (text.to_string(), state)
}

#[test]
fn todo_write_sends_the_whole_list() {
    let mut list = TodoList::default();
    let todos = json!({"todos": [
        {"content": "Trim the email", "status": "completed", "activeForm": "Trimming"},
        {"content": "Add tests", "status": "in_progress", "activeForm": "Adding tests"},
        {"content": "Run the suite", "status": "pending", "activeForm": "Running"},
    ]});
    assert_eq!(
        update(&mut list, "TodoWrite", "t1", todos),
        Some(vec![
            todo("Trim the email", TodoState::Done),
            todo("Add tests", TodoState::Active),
            todo("Run the suite", TodoState::Pending),
        ])
    );
}

#[test]
fn tasks_are_made_and_changed_one_at_a_time() {
    let mut list = TodoList::default();
    update(
        &mut list,
        "TaskCreate",
        "c1",
        json!({"subject": "Trim the email"}),
    );
    update(
        &mut list,
        "TaskCreate",
        "c2",
        json!({"subject": "Add tests"}),
    );
    let changed = update(
        &mut list,
        "TaskUpdate",
        "u1",
        json!({"taskId": "1", "status": "completed"}),
    );
    assert_eq!(
        changed,
        Some(vec![
            todo("Trim the email", TodoState::Done),
            todo("Add tests", TodoState::Pending)
        ])
    );
    let gone = update(
        &mut list,
        "TaskUpdate",
        "u2",
        json!({"taskId": "2", "status": "deleted"}),
    );
    assert_eq!(gone, Some(vec![todo("Trim the email", TodoState::Done)]));
    assert_eq!(update(&mut list, "Read", "r1", json!({})), None);
}

#[test]
fn a_made_task_takes_the_number_its_result_gives() {
    let mut list = TodoList::default();
    update(
        &mut list,
        "TaskCreate",
        "c1",
        json!({"subject": "Add tests"}),
    );
    list.settled(
        "c1",
        Some(&json!({"task": {"id": "7", "subject": "Add tests"}})),
    );
    let changed = update(
        &mut list,
        "TaskUpdate",
        "u1",
        json!({"taskId": "7", "status": "in_progress"}),
    );
    assert_eq!(changed, Some(vec![todo("Add tests", TodoState::Active)]));
}

#[test]
fn a_task_made_before_what_was_read_joins_once_named() {
    let mut list = TodoList::default();
    let unnamed = update(
        &mut list,
        "TaskUpdate",
        "u1",
        json!({"taskId": "3", "status": "completed"}),
    );
    assert_eq!(unnamed, Some(vec![]));
    let named = json!({"taskId": "3", "status": "in_progress", "subject": "Ship it"});
    assert_eq!(
        update(&mut list, "TaskUpdate", "u2", named),
        Some(vec![todo("Ship it", TodoState::Active)])
    );
}
