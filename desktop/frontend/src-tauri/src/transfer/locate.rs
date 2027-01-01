// Pointing imported projects at their folders on this computer. An import keeps
// each project's path from the computer it was made on, so a folder chosen for one
// also finds the others that moved along with it.
use super::MissingRoot;
use crate::rt::AppHandle;
use crate::{config, projects_crud};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use tauri::Emitter;

/// Local projects whose folder isn't there, with the path their config has.
pub(super) fn missing() -> Vec<(String, String)> {
    let mut out: Vec<(String, String)> = config::project_names()
        .into_iter()
        .filter_map(|name| Some((config::local_root(&name)?, name)))
        .filter(|(root, _)| crate::project_folder::is_gone(root, false))
        .map(|(root, name)| (name, root))
        .collect();
    out.sort();
    out
}

/// Sets `project`'s folder, and that of every other missing project found beside
/// it. Answers with each project it changed and where it is now.
#[tauri::command(async)]
pub fn locate_imported_project(
    app: AppHandle,
    project: String,
    folder: String,
) -> Result<Vec<MissingRoot>, String> {
    let folder = PathBuf::from(config::expand_home(&folder));
    if !folder.is_dir() {
        return Err(format!("{} isn't a folder", folder.display()));
    }
    let (picked, others): (Vec<_>, Vec<_>) = missing()
        .into_iter()
        .partition(|(name, _)| *name == project);
    let was = match picked.into_iter().next() {
        Some((_, root)) => root,
        None => config::local_root(&project).ok_or("That project isn't on this computer.")?,
    };
    let mut found = vec![(project, folder.clone())];
    found.extend(beside(&was, &folder, others, taken_roots()));

    let mut out = Vec::new();
    for (project, root) in found {
        let root = root.to_string_lossy();
        match projects_crud::rewrite_project_root(&project, &root) {
            Ok(()) => {
                // A moved worktree and the repository it's from each hold the
                // other's path.
                let _ = crate::git::git_out(&root, &["worktree", "repair"]);
                out.push(MissingRoot {
                    project,
                    root: config::collapse_home(&root),
                });
            }
            // The one that was asked for has to be saved; the rest stay listed.
            Err(e) if out.is_empty() => return Err(e),
            Err(_) => {}
        }
    }
    let _ = app.emit("projects-changed", ());
    Ok(out)
}

/// The folders other projects are in, so none is handed to a second one.
fn taken_roots() -> HashSet<PathBuf> {
    config::project_names()
        .iter()
        .filter_map(|name| config::local_root(name))
        .filter_map(|root| std::fs::canonicalize(root).ok())
        .collect()
}

/// Which of `others` are where `was` moving to `now` puts them: the same folder,
/// one inside it, or one of the same name next to it.
fn beside(
    was: &str,
    now: &Path,
    others: Vec<(String, String)>,
    mut taken: HashSet<PathBuf>,
) -> Vec<(String, PathBuf)> {
    taken.extend(std::fs::canonicalize(now).ok());
    let mut found = Vec::new();
    for (name, root) in others {
        if let Ok(inside) = Path::new(&root).strip_prefix(was) {
            let at = if inside.as_os_str().is_empty() {
                now.to_path_buf()
            } else {
                now.join(inside)
            };
            if at.is_dir() {
                found.push((name, at));
            }
            continue;
        }
        let Some(at) = now.parent().map(|dir| dir.join(folder_name(&root))) else {
            continue;
        };
        let Ok(real) = std::fs::canonicalize(&at) else {
            continue;
        };
        if real.is_dir() && taken.insert(real) {
            found.push((name, at));
        }
    }
    found
}

/// The last name in a path from any platform: one exported on Windows has
/// backslashes, which are part of a name elsewhere.
fn folder_name(root: &str) -> &str {
    let windows = root.contains(":\\") || root.starts_with("\\\\") || root.starts_with("~\\");
    let is_sep = |c: char| c == '/' || (windows && c == '\\');
    root.trim_end_matches(is_sep)
        .rsplit(is_sep)
        .next()
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn others(list: &[(&str, &str)]) -> Vec<(String, String)> {
        list.iter()
            .map(|(n, r)| (n.to_string(), r.to_string()))
            .collect()
    }

    #[test]
    fn projects_that_moved_along_are_found() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("Projects");
        for name in ["billing", "storefront", "billing/docs", "taken"] {
            std::fs::create_dir_all(dir.join(name)).unwrap();
        }
        let taken = HashSet::from([std::fs::canonicalize(dir.join("taken")).unwrap()]);
        let found = beside(
            "/work/billing",
            &dir.join("billing"),
            others(&[
                ("copy", "/work/billing"),
                ("docs", "/work/billing/docs"),
                ("gone", "/work/billing/gone"),
                ("handbook", "/writing/handbook"),
                ("shop", "/work/storefront"),
                ("shop-too", "/old/storefront"),
                ("used", "/work/taken"),
            ]),
            taken,
        );
        assert_eq!(
            found,
            [
                ("copy".to_string(), dir.join("billing")),
                ("docs".to_string(), dir.join("billing/docs")),
                ("shop".to_string(), dir.join("storefront")),
            ]
        );
    }

    #[test]
    fn a_folder_of_the_same_name_as_the_chosen_one_isnt_it() {
        let tmp = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(tmp.path().join("web")).unwrap();
        let now = tmp.path().join("web");
        let found = beside("/a/web", &now, others(&[("b", "/b/web")]), HashSet::new());
        assert!(found.is_empty());
    }

    #[test]
    fn the_folder_name_is_read_from_either_kind_of_path() {
        assert_eq!(folder_name("/work/shop/"), "shop");
        assert_eq!(folder_name("C:\\work\\shop"), "shop");
        assert_eq!(folder_name("/work/odd\\name"), "odd\\name");
    }
}
