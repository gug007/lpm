//! To-dos: work the owner writes down (or says to Talk) to hand an agent later.
//! The list lives in one file in lpm's data folder, on the computer it was
//! written on, paired computers' projects included.

use crate::config;
use crate::status::now_millis;
use crate::todos_model::{apply, new_todo, prune, Snapshot, Todo, TodoChange, TodoStatus};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, State};

const CHANGED_EVENT: &str = "todos-changed";

const GONE: &str = "That to-do is gone.";

#[derive(Default)]
struct List {
    items: Vec<Todo>,
    rev: u64,
    loaded: bool,
}

impl List {
    fn snapshot(&self) -> Snapshot {
        Snapshot { rev: self.rev, items: self.items.clone() }
    }
}

#[derive(Default)]
pub struct TodoStore {
    list: Mutex<List>,
}

fn store_path() -> PathBuf {
    config::lpm_dir().join("todos.json")
}

fn load() -> Vec<Todo> {
    std::fs::read(store_path())
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default()
}

fn save(items: &[Todo]) -> Result<(), String> {
    let data = serde_json::to_vec_pretty(items).map_err(|e| e.to_string())?;
    std::fs::create_dir_all(config::lpm_dir()).map_err(|e| e.to_string())?;
    crate::fsatomic::write(&store_path(), &data, crate::fsatomic::Mode::Preserve(0o600))
        .map_err(|e| e.to_string())
}

impl TodoStore {
    fn with_list<T>(&self, read: impl FnOnce(&mut List) -> T) -> T {
        let mut list = self.list.lock().unwrap();
        if !list.loaded {
            list.items = load();
            list.loaded = true;
            if prune(&mut list.items, now_millis()) {
                let _ = save(&list.items);
            }
        }
        read(&mut list)
    }

    /// Applies a change, saves it and tells every window. A change that can't
    /// be saved is rolled back, so nothing shows that a restart would lose.
    fn mutate<T>(
        &self,
        app: &AppHandle,
        change: impl FnOnce(&mut Vec<Todo>) -> Result<T, String>,
    ) -> Result<T, String> {
        self.with_list(|list| {
            let before = list.items.clone();
            let out = change(&mut list.items)?;
            if let Err(e) = save(&list.items) {
                list.items = before;
                return Err(format!("Couldn't save your to-dos: {e}"));
            }
            list.rev += 1;
            let _ = app.emit(CHANGED_EVENT, list.snapshot());
            Ok(out)
        })
    }

    /// The to-dos waiting to be done, for Talk to match a sentence against.
    pub fn waiting(&self) -> Vec<Todo> {
        self.with_list(|list| list.items.iter().filter(|t| t.status == TodoStatus::Todo).cloned().collect())
    }
}

#[tauri::command(async)]
pub fn todos_list(store: State<'_, TodoStore>) -> Snapshot {
    store.with_list(|list| list.snapshot())
}

#[tauri::command(async)]
pub fn todo_add(
    app: AppHandle,
    store: State<'_, TodoStore>,
    project: String,
    text: String,
) -> Result<Todo, String> {
    let todo = new_todo(uuid::Uuid::new_v4().to_string(), &project, &text, now_millis())?;
    store.mutate(&app, |items| {
        items.push(todo.clone());
        Ok(todo)
    })
}

#[tauri::command(async)]
pub fn todo_update(
    app: AppHandle,
    store: State<'_, TodoStore>,
    id: String,
    change: TodoChange,
) -> Result<Todo, String> {
    store.mutate(&app, |items| {
        let todo = items.iter_mut().find(|t| t.id == id).ok_or(GONE)?;
        apply(todo, change, now_millis())?;
        Ok(todo.clone())
    })
}

#[tauri::command(async)]
pub fn todo_remove(app: AppHandle, store: State<'_, TodoStore>, id: String) -> Result<(), String> {
    store.mutate(&app, |items| {
        let before = items.len();
        items.retain(|t| t.id != id);
        if items.len() == before {
            return Err(GONE.into());
        }
        Ok(())
    })
}
