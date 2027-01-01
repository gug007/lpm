//! To-dos: work the owner writes down (or says to Talk) to hand an agent later.
//! The list lives in one file in lpm's data folder, on the computer it was
//! written on, paired computers' projects included.

use crate::config;
use crate::rt::AppHandle;
use crate::status::now_millis;
use crate::todos_day::{bring_up_due, clean_day, today};
use crate::todos_images;
use crate::todos_model::{
    add_missing, apply, move_todo, new_todo, place_new, prune, put_back, waiting_in_order,
    Snapshot, Todo, TodoChange, GONE,
};
use chrono::NaiveDate;
use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{Emitter, State};

pub(crate) const CHANGED_EVENT: &str = "todos-changed";

#[derive(Default)]
struct List {
    items: Vec<Todo>,
    rev: u64,
    loaded: bool,
    /// The last day whose to-dos were brought up.
    day: NaiveDate,
}

impl List {
    fn snapshot(&self) -> Snapshot {
        Snapshot {
            rev: self.rev,
            items: self.items.clone(),
        }
    }

    fn sweep_images(&self) {
        let live: HashSet<String> = self.items.iter().map(|t| t.id.clone()).collect();
        todos_images::sweep(&live);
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
            let day = today();
            list.day = day;
            let pruned = prune(&mut list.items, now_millis());
            if bring_up_due(&mut list.items, day) || pruned {
                let _ = save(&list.items);
            }
            list.sweep_images();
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
            bring_up_due(&mut list.items, today());
            if let Err(e) = save(&list.items) {
                list.items = before;
                return Err(format!("Couldn't save your to-dos: {e}"));
            }
            list.rev += 1;
            let _ = app.emit(CHANGED_EVENT, list.snapshot());
            Ok(out)
        })
    }

    /// Moves the to-dos whose day has come to the top of To do. Called every
    /// minute, and does nothing until the date changes.
    pub fn new_day(&self, app: &AppHandle) {
        self.with_list(|list| {
            let day = today();
            if list.day == day {
                return;
            }
            list.day = day;
            list.sweep_images();
            if bring_up_due(&mut list.items, day) {
                let _ = save(&list.items);
                list.rev += 1;
                let _ = app.emit(CHANGED_EVENT, list.snapshot());
            }
        })
    }

    /// The to-dos waiting to be done, in To do's order, for Talk to match a
    /// sentence against.
    pub fn waiting(&self) -> Vec<Todo> {
        self.with_list(|list| waiting_in_order(&list.items))
    }

    pub fn snapshot(&self) -> Snapshot {
        self.with_list(|list| list.snapshot())
    }

    pub fn find(&self, id: &str) -> Option<Todo> {
        self.with_list(|list| list.items.iter().find(|t| t.id == id).cloned())
    }

    /// `next_on` is the day it waits for, "" for any day.
    pub fn add(
        &self,
        app: &AppHandle,
        project: &str,
        text: &str,
        next_on: &str,
    ) -> Result<Todo, String> {
        let id = uuid::Uuid::new_v4().to_string();
        let text = todos_images::keep(&id, text);
        let mut todo = new_todo(id, project, &text, now_millis())?;
        todo.next_on = clean_day(next_on)?;
        let id = self.mutate(app, |items| Ok(place_new(items, todo).id))?;
        self.find(&id).ok_or_else(|| GONE.into())
    }

    /// Adds the to-dos of an imported config that aren't listed yet.
    pub(crate) fn bring_in(&self, app: &AppHandle, incoming: Vec<Todo>) -> Result<(), String> {
        self.mutate(app, |items| {
            add_missing(items, incoming);
            Ok(())
        })
    }

    pub fn update(
        &self,
        app: &AppHandle,
        id: &str,
        mut change: TodoChange,
    ) -> Result<Todo, String> {
        change.text = change.text.map(|text| todos_images::keep(id, &text));
        self.mutate(app, |items| {
            let todo = items.iter_mut().find(|t| t.id == id).ok_or(GONE)?;
            apply(todo, change, now_millis())
        })?;
        self.find(id).ok_or_else(|| GONE.into())
    }

    /// Puts a to-do just before `before`, or just after `after`, in To do.
    pub fn move_to(
        &self,
        app: &AppHandle,
        id: &str,
        before: Option<&str>,
        after: Option<&str>,
    ) -> Result<Snapshot, String> {
        self.mutate(app, |items| move_todo(items, id, before, after))?;
        Ok(self.snapshot())
    }

    pub fn remove(&self, app: &AppHandle, id: &str) -> Result<(), String> {
        self.mutate(app, |items| {
            let before = items.len();
            items.retain(|t| t.id != id);
            if items.len() == before {
                return Err(GONE.into());
            }
            Ok(())
        })?;
        todos_images::release(id);
        Ok(())
    }
}

#[tauri::command(async)]
pub fn todos_list(store: State<'_, TodoStore>) -> Snapshot {
    store.snapshot()
}

#[tauri::command(async)]
pub fn todo_add(
    app: AppHandle,
    store: State<'_, TodoStore>,
    project: String,
    text: String,
    next_on: Option<String>,
) -> Result<Todo, String> {
    store.add(&app, &project, &text, &next_on.unwrap_or_default())
}

#[tauri::command(async)]
pub fn todo_update(
    app: AppHandle,
    store: State<'_, TodoStore>,
    id: String,
    change: TodoChange,
) -> Result<Todo, String> {
    store.update(&app, &id, change)
}

#[tauri::command(async)]
pub fn todo_move(
    app: AppHandle,
    store: State<'_, TodoStore>,
    id: String,
    before: Option<String>,
    after: Option<String>,
) -> Result<Snapshot, String> {
    store.move_to(&app, &id, before.as_deref(), after.as_deref())
}

/// Undoes a delete: the to-dos it took, and the order they were in.
#[tauri::command(async)]
pub fn todos_put_back(
    app: AppHandle,
    store: State<'_, TodoStore>,
    todos: Vec<Todo>,
    order: Vec<String>,
) -> Result<Snapshot, String> {
    store.mutate(&app, |items| {
        put_back(items, todos, &order);
        Ok(())
    })?;
    Ok(store.snapshot())
}

#[tauri::command(async)]
pub fn todo_remove(app: AppHandle, store: State<'_, TodoStore>, id: String) -> Result<(), String> {
    store.remove(&app, &id)
}
