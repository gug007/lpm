// What an export takes along only when its tick box is on (src/configExport.ts):
// sidebar folders, Refine with AI rewrites, to-dos and agent memory. An import adds
// what isn't here yet and never touches what is.
use super::{extras_todos, now_secs};
use crate::rt::AppHandle;
use crate::todos::TodoStore;
use crate::todos_model::Todo;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashSet;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::Manager;

/// The settings.json key that remembers which boxes are on.
pub const SETTINGS_KEY: &str = "exportIncludes";

pub(super) const FOLDERS: &str = "groups.json";
pub(super) const REWRITES: &str = "composer-actions.json";
pub(super) const TODOS: &str = "todos.json";
pub(super) const MEMORY: &str = "memory";

#[derive(Clone, Copy, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Extras {
    pub folders: bool,
    pub rewrites: bool,
    pub todos: bool,
    pub memory: bool,
}

pub(super) fn append<W: Write>(
    tw: &mut tar::Builder<W>,
    lpm: &Path,
    extras: Extras,
) -> Result<(), String> {
    for (on, name) in [(extras.folders, FOLDERS), (extras.rewrites, REWRITES)] {
        let path = lpm.join(name);
        if on && path.is_file() {
            tw.append_path_with_name(&path, name)
                .map_err(|e| e.to_string())?;
        }
    }
    if extras.todos {
        extras_todos::append(tw, lpm)?;
    }
    if extras.memory {
        for file in memory_files(&lpm.join(MEMORY)) {
            tw.append_path_with_name(lpm.join(MEMORY).join(&file), Path::new(MEMORY).join(&file))
                .map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

pub(super) fn append_bytes<W: Write>(
    tw: &mut tar::Builder<W>,
    name: &str,
    bytes: &[u8],
) -> Result<(), String> {
    let mut header = tar::Header::new_gnu();
    header.set_mode(0o644);
    header.set_size(bytes.len() as u64);
    header.set_mtime(now_secs());
    tw.append_data(&mut header, name, bytes)
        .map_err(|e| e.to_string())
}

/// One kind of thing in an archive: what isn't here yet, and how many are.
#[derive(Debug, PartialEq)]
pub(super) struct Found<T> {
    pub add: Vec<T>,
    pub kept: usize,
}

impl<T> Found<T> {
    fn split(items: Vec<T>, mut is_new: impl FnMut(&T) -> bool) -> Self {
        let all = items.len();
        let add: Vec<T> = items.into_iter().filter(|item| is_new(item)).collect();
        Found {
            kept: all - add.len(),
            add,
        }
    }
}

pub(super) struct Plan {
    pub folders: Found<Value>,
    pub rewrites: Found<Value>,
    pub todos: Found<Todo>,
    /// `<project>/<session>.md`.
    pub memory: Found<PathBuf>,
}

/// One kind of thing an import adds, for its dialog.
#[derive(Serialize, Debug, PartialEq)]
pub struct Added {
    pub kind: &'static str,
    pub count: usize,
    /// The folders, the rewrites, or the projects the memory is of.
    pub names: Vec<String>,
}

impl Plan {
    pub fn read(archive: &Path, lpm: &Path) -> Plan {
        let listed = |dir: &Path, name: &str, key: &str| list_in(&read_json(&dir.join(name)), key);
        let my_todos: HashSet<String> = extras_todos::read(lpm).into_iter().map(|t| t.id).collect();
        let memory = lpm.join(MEMORY);
        Plan {
            folders: new_folders(
                listed(archive, FOLDERS, "groups"),
                &listed(lpm, FOLDERS, "groups"),
            ),
            rewrites: new_rewrites(
                listed(archive, REWRITES, "actions"),
                &listed(lpm, REWRITES, "actions"),
            ),
            todos: Found::split(extras_todos::read(archive), |t| !my_todos.contains(&t.id)),
            memory: Found::split(memory_files(&archive.join(MEMORY)), |file| {
                !memory.join(file).exists()
            }),
        }
    }

    pub fn added(&self) -> Vec<Added> {
        let mut projects: Vec<String> = self
            .memory
            .add
            .iter()
            .filter_map(|file| Some(file.parent()?.to_string_lossy().into_owned()))
            .collect();
        projects.dedup();
        [
            (
                "folders",
                self.folders.add.len(),
                texts(&self.folders.add, "name"),
            ),
            (
                "rewrites",
                self.rewrites.add.len(),
                texts(&self.rewrites.add, "label"),
            ),
            ("todos", self.todos.add.len(), Vec::new()),
            ("memory", self.memory.add.len(), projects),
        ]
        .into_iter()
        .filter(|(_, count, _)| *count > 0)
        .map(|(kind, count, names)| Added { kind, count, names })
        .collect()
    }

    fn counts(&self, of: impl Fn(&Self) -> [usize; 4]) -> [Option<String>; 4] {
        let words = [
            ("sidebar folder", "sidebar folders"),
            ("Refine with AI rewrite", "Refine with AI rewrites"),
            ("to-do", "to-dos"),
            ("agent memory session", "agent memory sessions"),
        ];
        let counts = of(self);
        std::array::from_fn(|i| {
            let (n, (one, many)) = (counts[i], words[i]);
            (n > 0).then(|| format!("{n} {}", if n == 1 { one } else { many }))
        })
    }

    /// Folders, rewrites, to-dos and memory, each None when there are none to add.
    pub fn added_words(&self) -> [Option<String>; 4] {
        self.counts(|p| {
            [
                p.folders.add.len(),
                p.rewrites.add.len(),
                p.todos.add.len(),
                p.memory.add.len(),
            ]
        })
    }

    pub fn kept_words(&self) -> Vec<String> {
        self.counts(|p| [p.folders.kept, p.rewrites.kept, p.todos.kept, p.memory.kept])
            .into_iter()
            .flatten()
            .collect()
    }
}

pub(super) fn import(
    app: &AppHandle,
    archive: &Path,
    lpm: &Path,
    report: &mut super::ImportReport,
) {
    let plan = Plan::read(archive, lpm);
    report.skipped.extend(plan.kept_words());

    let [folders, rewrites, todos, memory] = plan.added_words();
    report.note(folders, add_folders(&plan.folders.add));
    report.note(rewrites, add_rewrites(&plan.rewrites.add));
    report.note(todos, add_todos(app, archive, lpm, plan.todos.add));
    report.note(
        memory,
        add_memory(&archive.join(MEMORY), &lpm.join(MEMORY), &plan.memory.add),
    );
}

fn add_todos(app: &AppHandle, archive: &Path, lpm: &Path, new: Vec<Todo>) -> Result<(), String> {
    if new.is_empty() {
        return Ok(());
    }
    let todos = extras_todos::bring_pictures(new, archive, lpm);
    app.state::<TodoStore>().bring_in(app, todos)
}

fn add_folders(new: &[Value]) -> Result<(), String> {
    if new.is_empty() {
        return Ok(());
    }
    let mut config = crate::commands_real::read_groups()?;
    if let Some(groups) = config["groups"].as_array_mut() {
        groups.extend_from_slice(new);
    }
    crate::commands_real::save_groups(config)
}

fn add_rewrites(new: &[Value]) -> Result<(), String> {
    if new.is_empty() {
        return Ok(());
    }
    let actions = with_rewrites(&crate::commands_real::load_composer_actions(), new);
    crate::commands_real::save_composer_actions(json!({ "actions": actions }))
}

/// My rewrites with `new` after them. Until mine are saved they are the built-in
/// ones, and one in `new` with the same id takes its place.
fn with_rewrites(mine: &Value, new: &[Value]) -> Vec<Value> {
    let saved = mine.is_array() || mine.get("actions").is_some_and(Value::is_array);
    let mut actions = if saved {
        list_in(mine, "actions")
    } else {
        crate::commands_real::default_composer_actions()
    };
    for action in new {
        match actions
            .iter_mut()
            .find(|a| text(a, "id") == text(action, "id"))
        {
            Some(same) => *same = action.clone(),
            None => actions.push(action.clone()),
        }
    }
    actions
}

fn add_memory(from: &Path, to: &Path, files: &[PathBuf]) -> Result<(), String> {
    for file in files {
        let (src, dst) = (from.join(file), to.join(file));
        if let Some(dir) = dst.parent() {
            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        super::copy_file(&src, &dst, 0o644)?;
        // The Memory tab lists the newest first, by the file's time.
        if let (Ok(when), Ok(out)) = (
            src.metadata().and_then(|m| m.modified()),
            std::fs::File::options().write(true).open(&dst),
        ) {
            let _ = out.set_modified(when);
        }
    }
    Ok(())
}

/// Folders whose id and name aren't taken, each without the projects that are in
/// one of mine: a project sits in one folder.
fn new_folders(theirs: Vec<Value>, mine: &[Value]) -> Found<Value> {
    let name_of = |g: &Value| text(g, "name").trim().to_lowercase();
    let mut ids: HashSet<String> = mine.iter().map(|g| text(g, "id").to_string()).collect();
    let mut names: HashSet<String> = mine.iter().map(name_of).collect();
    let mut placed: HashSet<String> = mine.iter().flat_map(members).collect();
    let all = theirs.len();
    let mut add = Vec::new();
    for mut folder in theirs {
        let (id, name) = (text(&folder, "id").to_string(), name_of(&folder));
        let had = members(&folder);
        let left: Vec<String> = had
            .iter()
            .filter(|m| !placed.contains(*m))
            .cloned()
            .collect();
        let emptied = left.is_empty() && !had.is_empty();
        if id.is_empty() || ids.contains(&id) || names.contains(&name) || emptied {
            continue;
        }
        ids.insert(id);
        names.insert(name);
        placed.extend(left.iter().cloned());
        folder["members"] = json!(left);
        add.push(folder);
    }
    Found {
        kept: all - add.len(),
        add,
    }
}

fn new_rewrites(theirs: Vec<Value>, mine: &[Value]) -> Found<Value> {
    let mut ids: HashSet<String> = mine.iter().map(|a| text(a, "id").to_string()).collect();
    Found::split(theirs, |a| {
        let id = text(a, "id");
        !id.is_empty() && ids.insert(id.to_string())
    })
}

/// The sessions in a memory folder, `<project>/<session>.md`, by name.
fn memory_files(memory: &Path) -> Vec<PathBuf> {
    let names_in = |dir: &Path| -> Vec<String> {
        let mut names: Vec<String> = std::fs::read_dir(dir)
            .map(|entries| {
                entries
                    .flatten()
                    .filter_map(|e| e.file_name().into_string().ok())
                    .filter(|name| !name.starts_with('.'))
                    .collect()
            })
            .unwrap_or_default();
        names.sort();
        names
    };
    let mut files = Vec::new();
    for project in names_in(memory) {
        let dir = memory.join(&project);
        files.extend(
            names_in(&dir)
                .into_iter()
                .filter(|name| name.ends_with(".md") && dir.join(name).is_file())
                .map(|name| Path::new(&project).join(name)),
        );
    }
    files
}

fn read_json(path: &Path) -> Value {
    std::fs::read(path)
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or(Value::Null)
}

fn list_in(config: &Value, key: &str) -> Vec<Value> {
    let list = config.as_array().or_else(|| config.get(key)?.as_array());
    list.map(|items| items.iter().filter(|i| i.is_object()).cloned().collect())
        .unwrap_or_default()
}

fn text<'a>(item: &'a Value, key: &str) -> &'a str {
    item.get(key).and_then(Value::as_str).unwrap_or_default()
}

fn texts(items: &[Value], key: &str) -> Vec<String> {
    items.iter().map(|i| text(i, key).to_string()).collect()
}

fn members(folder: &Value) -> Vec<String> {
    folder
        .get("members")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|m| m.as_str().map(String::from))
        .collect()
}

#[cfg(test)]
#[path = "extras_tests.rs"]
mod tests;
