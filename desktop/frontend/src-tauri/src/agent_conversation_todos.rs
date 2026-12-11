//! An agent's to-do list as each update leaves it. TodoWrite sends the whole
//! list every time; TaskCreate and TaskUpdate change one task of a list Claude
//! Code numbers from 1.
use crate::agent_conversation::{capped, list, str_of, Todo, TodoState, ToolCall};
use serde_json::Value;
use std::collections::HashMap;

const TODO_CHARS: usize = 200;

#[derive(Default)]
pub(crate) struct TodoList {
    /// Each task by its number.
    tasks: Vec<(String, Todo)>,
    /// The number a TaskCreate call's task got here, by the call's id, until its
    /// result says which it was given.
    made: HashMap<String, String>,
}

impl TodoList {
    /// Marks `call` with the list as it leaves it, when it changes the list.
    pub(crate) fn started(&mut self, name: &str, id: &str, input: &Value, call: &mut ToolCall) {
        match name {
            "TodoWrite" => {
                self.tasks = todos_of(input)
                    .into_iter()
                    .enumerate()
                    .map(|(n, todo)| ((n + 1).to_string(), todo))
                    .collect();
            }
            "TaskCreate" => {
                let number = self.next_number();
                self.made.insert(id.to_string(), number.clone());
                self.tasks
                    .push((number, todo_of(str_of(input, "subject"), "pending")));
            }
            "TaskUpdate" => self.update(input),
            _ => return,
        }
        call.todos = Some(self.tasks.iter().map(|(_, todo)| todo.clone()).collect());
    }

    /// A made task's own number, from its result.
    pub(crate) fn settled(&mut self, id: &str, detail: Option<&Value>) {
        let Some(given) = self.made.remove(id) else {
            return;
        };
        let task = detail.and_then(|detail| detail.get("task"));
        let Some(number) = task.and_then(|task| number_of(task.get("id"))) else {
            return;
        };
        if let Some(task) = self.tasks.iter_mut().find(|(n, _)| *n == given) {
            task.0 = number;
        }
    }

    fn update(&mut self, input: &Value) {
        let Some(number) = number_of(input.get("taskId")) else {
            return;
        };
        let status = str_of(input, "status");
        if status == "deleted" {
            self.tasks.retain(|(n, _)| *n != number);
            return;
        }
        let subject = str_of(input, "subject").trim();
        match self.tasks.iter_mut().find(|(n, _)| *n == number) {
            Some((_, todo)) => {
                if !status.is_empty() {
                    todo.state = state_of(status);
                }
                if !subject.is_empty() {
                    todo.text = capped(subject, TODO_CHARS);
                }
            }
            // Made before what was read.
            None if !subject.is_empty() => self.tasks.push((number, todo_of(subject, status))),
            None => {}
        }
    }

    fn next_number(&self) -> String {
        let top = self
            .tasks
            .iter()
            .filter_map(|(n, _)| n.parse::<u64>().ok())
            .max();
        (top.unwrap_or(0) + 1).to_string()
    }
}

/// A whole list, as a call that sends one gives it.
pub(crate) fn todos_of(input: &Value) -> Vec<Todo> {
    list(input, "todos")
        .map(|todo| todo_of(str_of(todo, "content"), str_of(todo, "status")))
        .collect()
}

fn todo_of(text: &str, status: &str) -> Todo {
    Todo {
        text: capped(text.trim(), TODO_CHARS),
        state: state_of(status),
    }
}

fn state_of(status: &str) -> TodoState {
    match status {
        "completed" => TodoState::Done,
        "in_progress" => TodoState::Active,
        _ => TodoState::Pending,
    }
}

fn number_of(value: Option<&Value>) -> Option<String> {
    match value? {
        Value::String(number) if !number.is_empty() => Some(number.clone()),
        Value::Number(number) => Some(number.to_string()),
        _ => None,
    }
}

#[cfg(test)]
#[path = "agent_conversation_todos_tests.rs"]
mod tests;
