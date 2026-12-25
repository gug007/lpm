//! What the CLI or a phone asked to run in the copies it makes. Rust can't drive a
//! terminal, so each copy's task goes to the main window, as soon as that copy is
//! there: its agent works while the rest are still being made.
use crate::rt::AppHandle;
use crate::tab_requests;
use crate::windowready;
use serde_json::{json, Value};
use std::time::Duration;
use tauri::Emitter;

const UNUSED_PROMPT_EVENT: &str = "unused-prompt-request";
const UNUSED_PROMPT_WAIT: Duration = Duration::from_secs(5);

pub(crate) struct CopyTasks<'a> {
    app: &'a AppHandle,
    task: Option<Value>,
    queue: Queue,
}

impl<'a> CopyTasks<'a> {
    /// `select_first` shows the first copy in the window.
    pub(crate) fn new(app: &'a AppHandle, task: Option<Value>, select_first: bool) -> Self {
        let queue = Queue {
            select_next: select_first,
            waiting: Vec::new(),
        };
        Self { app, task, queue }
    }

    pub(crate) fn copied(&mut self, copy: &str) {
        if self.task.is_none() {
            return;
        }
        self.queue.waiting.push(copy.to_string());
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
        let asked = prompt_question(self.task.as_ref()?, project)?;
        let said =
            tab_requests::ask_within(self.app, UNUSED_PROMPT_EVENT, asked, UNUSED_PROMPT_WAIT)?;
        said["warning"].as_str().map(str::to_string)
    }

    fn send(&mut self) {
        for (copy, select) in self.queue.take() {
            let _ = self.app.emit(
                "remote-run-task",
                json!({ "project": copy, "task": self.task, "select": select }),
            );
        }
    }
}

/// What the window is asked about a task's prompt. None for a task without one.
fn prompt_question(task: &Value, project: &str) -> Option<Value> {
    task["prompt"]
        .is_string()
        .then(|| json!({ "project": project, "task": task }))
}

struct Queue {
    waiting: Vec<String>,
    select_next: bool,
}

impl Queue {
    /// The copies waiting, and whether each is the one to show.
    fn take(&mut self) -> Vec<(String, bool)> {
        std::mem::take(&mut self.waiting)
            .into_iter()
            .map(|copy| (copy, std::mem::take(&mut self.select_next)))
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_task_with_a_prompt_is_asked_about() {
        let mut task = json!({ "kind": "action", "actionName": "review", "prompt": null });
        assert_eq!(prompt_question(&task, "shop"), None);
        task["prompt"] = json!("Go");
        assert_eq!(
            prompt_question(&task, "shop"),
            Some(json!({ "project": "shop", "task": task }))
        );
    }

    #[test]
    fn each_copy_is_sent_once_and_only_the_first_is_shown() {
        let mut queue = Queue {
            waiting: vec!["shop-a".into()],
            select_next: true,
        };
        assert_eq!(queue.take(), [("shop-a".to_string(), true)]);
        assert!(queue.take().is_empty());
        queue.waiting = vec!["shop-b".into(), "shop-c".into()];
        assert_eq!(
            queue.take(),
            [("shop-b".to_string(), false), ("shop-c".to_string(), false)]
        );
    }
}
