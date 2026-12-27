// "Keep as tab": the quick terminal's running shell becomes a tab of the project
// whose folder it is in, or one in Terminals when it's in none.
use crate::config;
use crate::pty::PtyState;
use crate::rt::AppHandle;
use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::Manager;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KeptTerminal {
    project: String,
    folder: Option<String>,
    /// Whether the tab's screen is sent everything the shell wrote. When not, the
    /// quick terminal's window hands over what it shows.
    replays: bool,
}

/// Files terminal `id` under the project it is in and brings lpm forward for its
/// tab, which the main window opens (keptQuickTerminal.ts).
#[tauri::command(async)]
pub fn keep_quick_terminal(app: AppHandle, id: String) -> Result<KeptTerminal, String> {
    let state = app.state::<PtyState>();
    let folder = crate::termfolder::folder_of(&state, &id);
    let project = folder
        .as_deref()
        .and_then(|folder| project_holding(Path::new(folder), local_projects()))
        .unwrap_or_else(|| config::RESERVED_PROJECT_NAME.to_string());
    let replays = crate::pty::keep_quick(&state, &id)?;
    crate::terminal_move::move_terminal(app.clone(), id, project.clone())?;
    crate::quicktermwin::give_way(&app);
    Ok(KeptTerminal {
        project,
        folder,
        replays,
    })
}

fn local_projects() -> Vec<(String, PathBuf)> {
    let hidden = crate::project_archive::hidden_names();
    config::project_names()
        .into_iter()
        .filter(|name| !hidden.contains(name))
        .filter_map(|name| match config::project_root(&name) {
            Ok((root, false)) if !root.is_empty() => Some((name, PathBuf::from(root))),
            _ => None,
        })
        .collect()
}

/// The project `folder` is in: the innermost, where one's folder holds another's.
fn project_holding(folder: &Path, projects: Vec<(String, PathBuf)>) -> Option<String> {
    let real = |path: &Path| std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let folder = real(folder);
    projects
        .into_iter()
        .map(|(name, root)| (name, real(&root)))
        .filter(|(_, root)| folder.starts_with(root))
        .max_by_key(|(_, root)| root.components().count())
        .map(|(name, _)| name)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_folder_belongs_to_the_innermost_project_around_it() {
        let dir = tempfile::tempdir().unwrap();
        let at = |path: &str| dir.path().join(path);
        for path in ["shop/apps/web", "shop-old", "notes"] {
            std::fs::create_dir_all(at(path)).unwrap();
        }
        let holding = |path: &str| {
            let projects = [("shop", "shop"), ("web", "shop/apps/web")]
                .map(|(name, root)| (name.to_string(), at(root)));
            project_holding(&at(path), projects.to_vec())
        };
        assert_eq!(holding("shop").as_deref(), Some("shop"));
        assert_eq!(holding("shop/apps").as_deref(), Some("shop"));
        assert_eq!(holding("shop/apps/web").as_deref(), Some("web"));
        assert_eq!(holding("shop-old"), None);
        assert_eq!(holding("notes"), None);
    }

    #[cfg(unix)]
    #[test]
    fn a_folder_reached_through_a_link_is_the_same_folder() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(dir.path().join("real/src")).unwrap();
        std::os::unix::fs::symlink(dir.path().join("real"), dir.path().join("link")).unwrap();
        let projects = vec![("app".to_string(), dir.path().join("link"))];
        let found = project_holding(&dir.path().join("real/src"), projects);
        assert_eq!(found.as_deref(), Some("app"));
    }
}
