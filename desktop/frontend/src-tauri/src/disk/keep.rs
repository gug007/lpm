//! What the owner said never to clean, on the computer it's on: a project,
//! wherever it moves or whatever it's called later, or a download cache. Asked
//! when lpm looks and again right before it deletes.
use crate::{config, fsatomic, project_size};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

static SAVING: Mutex<()> = Mutex::new(());

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
struct Kept {
    /// The place, as the page names it: "project/web".
    id: String,
    /// The project's folder when it was chosen.
    root: Option<PathBuf>,
}

fn file() -> PathBuf {
    config::lpm_dir().join("disk-keep.json")
}

/// An error rather than an empty list: with one lpm would clean what the owner
/// said to keep.
fn load(file: &Path) -> Result<Vec<Kept>, String> {
    match std::fs::read(file) {
        Ok(bytes) => serde_json::from_slice(&bytes)
            .map_err(|e| format!("what lpm should never clean couldn't be read: {e}")),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Vec::new()),
        Err(e) => Err(format!("what lpm should never clean couldn't be read: {e}")),
    }
}

fn is_same(kept: &Kept, id: &str, root: Option<&Path>) -> bool {
    kept.id == id || (root.is_some() && kept.root.as_deref() == root)
}

/// Whether `id` is kept, or the project in the folder `root`.
pub(crate) fn has(id: &str, root: Option<&Path>) -> Result<bool, String> {
    Ok(load(&file())?.iter().any(|kept| is_same(kept, id, root)))
}

/// The same for the page's list, where one that can't be read stays, too.
pub(super) fn is_kept(id: &str, root: Option<&Path>) -> bool {
    has(id, root).unwrap_or(true)
}

pub(super) fn ensure_allowed(id: &str, root: Option<&Path>) -> Result<(), String> {
    match has(id, root)? {
        true => Err("You asked lpm never to clean this.".into()),
        false => Ok(()),
    }
}

fn changed(mut all: Vec<Kept>, id: String, root: Option<PathBuf>, keep: bool) -> Vec<Kept> {
    all.retain(|kept| !is_same(kept, &id, root.as_deref()));
    if keep {
        all.push(Kept { id, root });
    }
    all
}

/// Never clean one of [`super::disk_places`] again, or allow it again.
#[tauri::command(async)]
pub fn disk_keep(place: String, keep: bool) -> Result<(), String> {
    let root = match place.split_once('/') {
        Some(("project", name)) => project_size::local_root(name)?
            .map(|root| dunce::canonicalize(root).map_err(|e| e.to_string()))
            .transpose()?,
        Some(("cache", _)) => None,
        _ => return Err(format!("lpm doesn't know the place {place:?}")),
    };
    let _saving = SAVING.lock().unwrap();
    let all = changed(load(&file())?, place, root, keep);
    let bytes = serde_json::to_vec_pretty(&all).map_err(|e| e.to_string())?;
    fsatomic::write(&file(), &bytes, fsatomic::Mode::Preserve(0o644)).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn keep(all: Vec<Kept>, id: &str, root: &str) -> Vec<Kept> {
        changed(all, id.into(), Some(root.into()), true)
    }

    fn is_kept(all: &[Kept], id: &str, root: &str) -> bool {
        all.iter().any(|k| is_same(k, id, Some(Path::new(root))))
    }

    #[test]
    fn a_kept_project_stays_kept_when_renamed_or_moved() {
        let all = keep(Vec::new(), "project/web", "/code/web");
        assert!(is_kept(&all, "project/site", "/code/web"));
        assert!(is_kept(&all, "project/web", "/work/web"));
        assert!(!is_kept(&all, "project/api", "/code/api"));
    }

    #[test]
    fn allowing_it_again_works_under_its_new_name() {
        let all = keep(Vec::new(), "project/web", "/code/web");
        let all = keep(all, "project/api", "/code/api");
        let all = changed(all, "project/site".into(), Some("/code/web".into()), false);
        assert!(!is_kept(&all, "project/web", "/code/web"));
        assert!(is_kept(&all, "project/api", "/code/api"));
    }

    #[test]
    fn a_cache_is_kept_by_its_name_alone() {
        let all = changed(Vec::new(), "cache/npm".into(), None, true);
        assert!(all.iter().any(|k| is_same(k, "cache/npm", None)));
        assert!(!all.iter().any(|k| is_same(k, "cache/go", None)));
    }

    #[test]
    fn a_list_that_cannot_be_read_is_an_error() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("disk-keep.json");
        assert_eq!(load(&file), Ok(Vec::new()));
        std::fs::write(&file, "{").unwrap();
        assert!(load(&file).is_err());
    }
}
