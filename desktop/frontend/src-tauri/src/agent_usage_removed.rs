//! Projects taken out of lpm whose agent sessions the Stats page still counts:
//! their folders, kept when a project is removed, so tidying up never changes
//! what a period used.
use crate::agent_usage::normalize_path;
use crate::config;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// Their usage is keyed `Removed projects/<name>`. A project's own name can't
/// hold a slash, and an older lpm that shows the key as it is still reads well.
const REMOVED: &str = "Removed projects/";
const FILE: &str = "removed-projects.json";

static WRITING: Mutex<()> = Mutex::new(());

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub(crate) struct RemovedProject {
    name: String,
    /// The folder as the project had it, and where it really was when a link led
    /// there: agents write down either one.
    folders: Vec<PathBuf>,
}

impl RemovedProject {
    /// To be made while the project and its folder are still there.
    pub(crate) fn of(name: &str, root: &str) -> Option<Self> {
        if root.trim().is_empty() {
            return None;
        }
        let folder = PathBuf::from(root);
        let real = real_path(&folder);
        let mut folders = vec![folder];
        if !folders.contains(&real) {
            folders.push(real);
        }
        Some(Self {
            name: config::project_display_name(name),
            folders,
        })
    }

    pub(crate) fn remember(self) {
        let _writing = WRITING.lock().unwrap_or_else(|e| e.into_inner());
        let path = config::lpm_dir().join(FILE);
        let projects = with(load_from(&path), self);
        if let Ok(data) = serde_json::to_vec_pretty(&projects) {
            if let Err(e) =
                crate::fsatomic::write(&path, &data, crate::fsatomic::Mode::Preserve(0o644))
            {
                eprintln!("could not remember a removed project's folder: {e}");
            }
        }
    }
}

// Where the folder is, also when it was just moved to the Trash.
fn real_path(folder: &Path) -> PathBuf {
    if folder.exists() {
        return normalize_path(folder);
    }
    match (folder.parent(), folder.file_name()) {
        (Some(parent), Some(name)) => normalize_path(parent).join(name),
        _ => folder.to_path_buf(),
    }
}

// A folder has one project: the one removed from it last.
fn with(mut projects: Vec<RemovedProject>, removed: RemovedProject) -> Vec<RemovedProject> {
    for project in &mut projects {
        project.folders.retain(|f| !removed.folders.contains(f));
    }
    projects.retain(|project| !project.folders.is_empty());
    projects.push(removed);
    projects
}

fn load_from(path: &Path) -> Vec<RemovedProject> {
    std::fs::read(path)
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

/// Every removed project's folders, each with the key its usage is counted under.
pub(crate) fn folders() -> HashMap<PathBuf, String> {
    folders_of(load_from(&config::lpm_dir().join(FILE)))
}

fn folders_of(projects: Vec<RemovedProject>) -> HashMap<PathBuf, String> {
    projects
        .into_iter()
        .flat_map(|project| {
            let key = format!("{REMOVED}{}", project.name);
            project.folders.into_iter().map(move |f| (f, key.clone()))
        })
        .collect()
}

#[cfg(test)]
#[path = "agent_usage_removed_tests.rs"]
mod tests;
