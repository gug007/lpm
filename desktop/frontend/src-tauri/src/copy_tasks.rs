//! What the CLI or a phone asked to run in the copies it makes. Rust can't drive a
//! terminal, so each copy's task goes to the main window, as soon as that copy is
//! there: its agent works while the rest are still being made.
use crate::rt::AppHandle;
use crate::tab_requests;
use crate::windowready;
use serde_json::{json, Value};
use tauri::Emitter;

pub(crate) struct CopyTasks<'a> {
    app: &'a AppHandle,
    /// The first task with a prompt.
    prompted: Option<Value>,
    queue: Queue,
}

impl<'a> CopyTasks<'a> {
    /// `select_first` shows the first copy in the window.
    pub(crate) fn new(app: &'a AppHandle, select_first: bool) -> Self {
        let queue = Queue {
            select_next: select_first,
            waiting: Vec::new(),
        };
        Self {
            app,
            prompted: None,
            queue,
        }
    }

    /// `copy` is there and runs `task`.
    pub(crate) fn copied(&mut self, copy: &str, task: Option<Value>) {
        let Some(task) = task else {
            return;
        };
        if self.prompted.is_none() && has_prompt(&task) {
            self.prompted = Some(task.clone());
        }
        self.queue.waiting.push((copy.to_string(), task));
        if windowready::ready(self.app) {
            self.send();
        }
    }

    /// Whether every copy got its task. A window that was away gets a last chance
    /// to come back.
    pub(crate) fn finish(&mut self) -> bool {
        if self.queue.waiting.is_empty() {
            return true;
        }
        let back = windowready::wait(self.app, windowready::RELOAD);
        if back {
            self.send();
        }
        back
    }

    /// The sentence that says the task's prompt goes nowhere, when it does, as the
    /// window that runs it knows. `project` is the one the copies are made from.
    pub(crate) fn unused_prompt(&self, project: &str) -> Option<String> {
        let task = self.prompted.as_ref()?;
        let said = tab_requests::check_task(self.app, project, task)?;
        said["warning"].as_str().map(str::to_string)
    }

    fn send(&mut self) {
        for (copy, task, select) in self.queue.take() {
            let _ = self.app.emit(
                "remote-run-task",
                json!({ "project": copy, "task": task, "select": select }),
            );
        }
    }
}

fn has_prompt(task: &Value) -> bool {
    task["prompt"].is_string()
}

struct Queue {
    waiting: Vec<(String, Value)>,
    select_next: bool,
}

impl Queue {
    /// The copies waiting, each with its task and whether it's the one to show.
    fn take(&mut self) -> Vec<(String, Value, bool)> {
        std::mem::take(&mut self.waiting)
            .into_iter()
            .map(|(copy, task)| (copy, task, std::mem::take(&mut self.select_next)))
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_task_with_a_prompt_is_asked_about() {
        let mut task = json!({ "kind": "action", "actionName": "review", "prompt": null });
        assert!(!has_prompt(&task));
        task["prompt"] = json!("Go");
        assert!(has_prompt(&task));
    }

    #[test]
    fn each_copy_is_sent_once_and_only_the_first_is_shown() {
        let mut queue = Queue {
            waiting: vec![("shop-a".into(), json!(1))],
            select_next: true,
        };
        assert_eq!(queue.take(), [("shop-a".to_string(), json!(1), true)]);
        assert!(queue.take().is_empty());
        queue.waiting = vec![("shop-b".into(), json!(2)), ("shop-c".into(), json!(3))];
        assert_eq!(
            queue.take(),
            [
                ("shop-b".to_string(), json!(2), false),
                ("shop-c".to_string(), json!(3), false)
            ]
        );
    }
}
