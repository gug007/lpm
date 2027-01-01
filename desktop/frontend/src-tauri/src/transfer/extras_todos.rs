// The to-dos in an export. Each has its images in lpm's folder and its text points
// at them by their full path, which is another one on another computer, so in the
// archive the text holds a word of its own for each (`PICTURE`). The tab and chat a
// to-do ran in stay on this computer, so they aren't taken along.
use super::extras::{append_bytes, TODOS};
use crate::todos_images;
use crate::todos_model::{Todo, TodoStatus};
use crate::upload::{is_image_path, quote_image_path};
use std::io::Write;
use std::path::Path;

const DIR: &str = "todos";
const PICTURE: &str = "lpm-todo-image:";

pub(super) fn read(lpm: &Path) -> Vec<Todo> {
    std::fs::read(lpm.join(TODOS))
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

pub(super) fn append<W: Write>(tw: &mut tar::Builder<W>, lpm: &Path) -> Result<(), String> {
    let mut todos = read(lpm);
    if todos.is_empty() {
        return Ok(());
    }
    for todo in &mut todos {
        todo.tab.clear();
        todo.session.clear();
        if todo.status == TodoStatus::Running {
            todo.status = TodoStatus::Todo;
            todo.began_at = 0;
            todo.worked_ms = 0;
        }
        pack_pictures(tw, todo, &lpm.join(DIR))?;
    }
    let data = serde_json::to_vec_pretty(&todos).map_err(|e| e.to_string())?;
    append_bytes(tw, TODOS, &data)
}

fn pack_pictures<W: Write>(
    tw: &mut tar::Builder<W>,
    todo: &mut Todo,
    root: &Path,
) -> Result<(), String> {
    let Some(dir) = todos_images::own_dir(root, &todo.id) else {
        return Ok(());
    };
    // A kept image is named by its real path.
    let Ok(dir) = std::fs::canonicalize(dir) else {
        return Ok(());
    };
    let mut packed: Vec<String> = Vec::new();
    for (span, path) in todos_images::image_paths(&todo.text).into_iter().rev() {
        let path = Path::new(&path);
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        let plain = !name.contains(char::is_whitespace);
        let parent = path.parent().and_then(|p| std::fs::canonicalize(p).ok());
        if parent.as_ref() != Some(&dir) || !path.is_file() || !plain {
            continue;
        }
        let rel = format!("{}/{name}", todo.id);
        if !packed.contains(&rel) {
            tw.append_path_with_name(path, format!("{DIR}/{rel}"))
                .map_err(|e| e.to_string())?;
            packed.push(rel.clone());
        }
        todo.text.replace_range(span, &format!("{PICTURE}{rel}"));
    }
    Ok(())
}

/// The to-dos with their images copied from the archive into `lpm`, and pointing
/// at the copies.
pub(super) fn bring_pictures(mut todos: Vec<Todo>, archive: &Path, lpm: &Path) -> Vec<Todo> {
    for todo in &mut todos {
        let root = lpm.join(DIR);
        let (Some(from), Some(to)) = (
            todos_images::own_dir(&archive.join(DIR), &todo.id),
            todos_images::own_dir(&root, &todo.id),
        ) else {
            continue;
        };
        for entry in std::fs::read_dir(from).into_iter().flatten().flatten() {
            let Ok(name) = entry.file_name().into_string() else {
                continue;
            };
            let word = format!("{PICTURE}{}/{name}", todo.id);
            if !is_image_path(&name) || !todo.text.contains(&word) {
                continue;
            }
            let copy = to.join(&name);
            let copied = std::fs::create_dir_all(&to)
                .is_ok_and(|()| std::fs::copy(entry.path(), &copy).is_ok());
            if copied {
                let path = quote_image_path(&copy.to_string_lossy());
                todo.text = todo.text.replace(&word, &path);
            }
        }
    }
    todos
}
