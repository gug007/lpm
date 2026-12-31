// The Files tab's edits to the tree: a new file or folder, a rename, a move to
// the Trash. Every path is project-relative and has to land inside the root
// with its folders' symlinks resolved, so no edit reaches past the folder the
// tab shows. The entry itself is never resolved: a symlink is renamed or
// trashed as the link, not as what it points to.
use crate::config::expand_home;
use crate::file_browser::{checked_rel, HIDDEN_DIRS};
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

pub(crate) fn canonical_root(root: &str) -> Result<PathBuf, String> {
    if root.trim().is_empty() {
        return Err("empty project root".into());
    }
    crate::files::refuse_remote_write(root)?;
    let base = expand_home(root);
    let canon = dunce::canonicalize(&base).map_err(|e| format!("cannot open {base}: {e}"))?;
    if !canon.is_dir() {
        return Err(format!("not a folder: {base}"));
    }
    Ok(canon)
}

/// The entry `rel` names under `root`, and its name.
fn entry_path(root: &Path, rel: &str) -> Result<(PathBuf, String), String> {
    let rel = checked_rel(rel)?;
    let (dir, name) = rel.rsplit_once('/').unwrap_or(("", rel.as_str()));
    if name.is_empty() {
        return Err("no file or folder named".into());
    }
    if rel.split('/').any(|part| HIDDEN_DIRS.contains(&part)) {
        return Err(format!(
            "{rel} is part of version control and stays as it is"
        ));
    }
    let parent =
        dunce::canonicalize(root.join(dir)).map_err(|e| format!("cannot open {dir}: {e}"))?;
    if !parent.starts_with(root) {
        return Err(format!("{rel} is outside the project"));
    }
    Ok((parent.join(name), name.to_string()))
}

/// Where a new or moved entry goes.
pub(crate) struct Place {
    pub(crate) path: PathBuf,
    pub(crate) name: String,
    /// The folders on the way that aren't there yet, the outermost first.
    new_dirs: Vec<PathBuf>,
}

pub(crate) fn new_place(root: &Path, rel: &str) -> Result<Place, String> {
    let rel = checked_rel(rel)?;
    let mut there = rel.rsplit_once('/').map_or("", |(dir, _)| dir);
    let mut missing = Vec::new();
    while !there.is_empty()
        && std::fs::symlink_metadata(root.join(there))
            .is_err_and(|e| e.kind() == ErrorKind::NotFound)
    {
        let (above, name) = there.rsplit_once('/').unwrap_or(("", there));
        checked_name(name)?;
        missing.push(name);
        there = above;
    }
    // The part that exists goes through the same checks as any other entry.
    let Some(first) = missing.pop() else {
        let (path, name) = entry_path(root, &rel)?;
        checked_name(&name)?;
        return Ok(Place {
            path,
            name,
            new_dirs: Vec::new(),
        });
    };
    if rel.split('/').any(|part| HIDDEN_DIRS.contains(&part)) {
        return Err(format!(
            "{rel} is part of version control and stays as it is"
        ));
    }
    let top = if there.is_empty() {
        first.to_string()
    } else {
        format!("{there}/{first}")
    };
    let mut dir = entry_path(root, &top)?.0;
    let mut new_dirs = vec![dir.clone()];
    for part in missing.into_iter().rev() {
        dir = dir.join(part);
        new_dirs.push(dir.clone());
    }
    let name = rel.rsplit('/').next().unwrap_or(&rel).to_string();
    checked_name(&name)?;
    Ok(Place {
        path: dir.join(&name),
        name,
        new_dirs,
    })
}

/// Makes the folders `place` needs, then does `act`. If either fails, the
/// folders just made go again.
pub(crate) fn with_folders<T>(
    place: &Place,
    act: impl FnOnce() -> std::io::Result<T>,
) -> std::io::Result<T> {
    let mut made = Vec::new();
    let done = place
        .new_dirs
        .iter()
        .try_for_each(|dir| std::fs::create_dir(dir).map(|()| made.push(dir)))
        .and_then(|()| act());
    if done.is_err() {
        for dir in made.into_iter().rev() {
            let _ = std::fs::remove_dir(dir);
        }
    }
    done
}

pub(crate) fn checked_name(name: &str) -> Result<(), String> {
    if name.trim().is_empty() {
        return Err("Enter a name".into());
    }
    if name == "." || name == ".." {
        return Err(format!("\"{name}\" isn't a valid name"));
    }
    if name.contains(['/', '\\']) {
        return Err("A name can't contain / or \\".into());
    }
    if name.chars().any(char::is_control) {
        return Err("A name can't contain control characters".into());
    }
    #[cfg(windows)]
    if let Some(problem) = windows_name_problem(name) {
        return Err(problem);
    }
    Ok(())
}

#[cfg(any(windows, test))]
fn windows_name_problem(name: &str) -> Option<String> {
    if name.contains(['<', '>', ':', '"', '|', '?', '*']) {
        return Some("A name can't contain < > : \" | ? *".into());
    }
    if name.ends_with(['.', ' ']) {
        return Some("A name can't end with a dot or a space".into());
    }
    let stem = name
        .split('.')
        .next()
        .unwrap_or(name)
        .trim_end()
        .to_ascii_uppercase();
    let device = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (stem.len() == 4
            && (stem.starts_with("COM") || stem.starts_with("LPT"))
            && matches!(stem.as_bytes()[3], b'1'..=b'9'));
    device.then(|| format!("\"{name}\" is reserved by Windows"))
}

pub(crate) fn io_message(name: &str, e: std::io::Error) -> String {
    if e.kind() == ErrorKind::AlreadyExists {
        format!("{name} already exists")
    } else {
        format!("{name}: {e}")
    }
}

/// Whether `target` is an entry other than `source`. A case-insensitive disk
/// finds the source under any spelling of its name, so for a new spelling only
/// an entry listed under exactly that name is in the way.
fn taken(target: &Path, source: &Path) -> bool {
    if std::fs::symlink_metadata(target).is_err() {
        return false;
    }
    let (Some(dir), Some(want), Some(have)) =
        (target.parent(), target.file_name(), source.file_name())
    else {
        return true;
    };
    let respelled = source.parent() == Some(dir)
        && want.to_string_lossy().to_lowercase() == have.to_string_lossy().to_lowercase();
    if !respelled {
        return true;
    }
    std::fs::read_dir(dir)
        .map(|entries| {
            entries
                .filter_map(Result::ok)
                .any(|e| e.file_name() == want)
        })
        .unwrap_or(true)
}

/// A new empty file, or folder, at `rel`, with the folders it needs. Whatever
/// is already there stays.
#[tauri::command(async)]
pub fn create_project_entry(root: String, rel: String, is_dir: bool) -> Result<(), String> {
    let base = canonical_root(&root)?;
    let place = new_place(&base, &rel)?;
    with_folders(&place, || {
        if is_dir {
            std::fs::create_dir(&place.path)
        } else {
            std::fs::OpenOptions::new()
                .write(true)
                .create_new(true)
                .open(&place.path)
                .map(drop)
        }
    })
    .map_err(|e| io_message(&place.name, e))?;
    crate::gitmoved::announce(&root);
    Ok(())
}

/// Rename `from` to `to`, or move it to another folder of the project, made if
/// it isn't there. An entry already at `to` is never replaced.
#[tauri::command(async)]
pub fn rename_project_entry(root: String, from: String, to: String) -> Result<(), String> {
    let base = canonical_root(&root)?;
    let (source, old) = entry_path(&base, &from)?;
    let place = new_place(&base, &to)?;
    let (target, new) = (&place.path, &place.name);
    std::fs::symlink_metadata(&source).map_err(|_| format!("{old} no longer exists"))?;
    if source == *target {
        return Ok(());
    }
    if target.starts_with(&source) {
        return Err(format!("Can't move {old} into itself"));
    }
    if taken(target, &source) {
        return Err(format!("{new} already exists"));
    }
    with_folders(&place, || std::fs::rename(&source, target))
        .map_err(|e| format!("Couldn't rename {old}: {e}"))?;
    crate::gitmoved::announce(&root);
    Ok(())
}

/// Send `rel` to the host's Trash, or the Recycle Bin on Windows. A host with
/// neither refuses rather than deleting.
#[tauri::command(async)]
pub fn trash_project_entry(root: String, rel: String) -> Result<(), String> {
    let base = canonical_root(&root)?;
    let (path, name) = entry_path(&base, &rel)?;
    std::fs::symlink_metadata(&path).map_err(|_| format!("{name} no longer exists"))?;
    crate::trash::move_to_trash(&path)?;
    crate::gitmoved::announce(&root);
    Ok(())
}

#[cfg(test)]
#[path = "file_ops_tests.rs"]
mod tests;
