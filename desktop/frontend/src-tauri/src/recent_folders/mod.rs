//! Folders the person worked in lately, read from the lists other apps already
//! keep on this machine: VS Code and its forks, JetBrains IDEs, Claude Code,
//! Codex and Gemini CLI. Nothing here writes, and nothing leaves the machine.
//!
//! A subfolder or linked worktree counts as its repository. On macOS a folder
//! inside Desktop, Documents, Downloads, iCloud Drive or an external drive is
//! listed without being looked at: touching it would make macOS ask for access
//! before the person chose anything.
mod agents;
mod editors;

use serde::Serialize;
use std::collections::HashMap;
use std::path::{Component, Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const LIMIT: usize = 50;

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentUse {
    pub app: &'static str,
    pub label: String,
    pub used_at: Option<i64>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentFolder {
    pub path: String,
    pub name: String,
    pub stack: Option<&'static str>,
    /// Newest first.
    pub uses: Vec<RecentUse>,
    /// The macOS place lpm left unread, like "Documents".
    pub protected_place: Option<&'static str>,
}

/// One entry from one app's list, before folders are merged.
pub(crate) struct Seen {
    pub path: PathBuf,
    pub app: &'static str,
    pub label: String,
    pub used_at: Option<i64>,
}

#[tauri::command]
pub async fn recent_folders() -> Vec<RecentFolder> {
    tauri::async_runtime::spawn_blocking(collect)
        .await
        .unwrap_or_default()
}

fn collect() -> Vec<RecentFolder> {
    let Some(home) = dirs::home_dir() else {
        return Vec::new();
    };
    let mut seen = Vec::new();
    editors::vscode_family(&mut seen);
    editors::jetbrains(&home, &mut seen);
    agents::claude(&home, &mut seen);
    agents::codex(&mut seen);
    agents::gemini(&mut seen);
    let places = Places::here(&home);
    let mut folders = rank(merge(seen, &places, &OnDisk));
    for folder in folders.iter_mut().filter(|f| f.protected_place.is_none()) {
        folder.stack = stack_of(Path::new(&folder.path));
    }
    folders
}

/// What the merge asks of the file system, so tests can answer without one.
pub(crate) trait Disk {
    fn is_dir(&self, path: &Path) -> bool;
    /// The repository `dir` belongs to: itself, the nearest folder above it
    /// (below `home`) holding `.git`, or a linked worktree's main checkout.
    fn repo_root(&self, dir: &Path, home: &Path) -> PathBuf;
}

struct OnDisk;

impl Disk for OnDisk {
    fn is_dir(&self, path: &Path) -> bool {
        path.is_dir()
    }

    fn repo_root(&self, dir: &Path, home: &Path) -> PathBuf {
        for candidate in dir.ancestors() {
            if candidate == home || candidate.parent().is_none() {
                break;
            }
            let dot_git = candidate.join(".git");
            if dot_git.is_dir() {
                return candidate.to_path_buf();
            }
            if dot_git.is_file() {
                return std::fs::read_to_string(&dot_git)
                    .ok()
                    .and_then(|text| worktree_main(&text))
                    .filter(|main| main.is_dir())
                    .unwrap_or_else(|| candidate.to_path_buf());
            }
        }
        dir.to_path_buf()
    }
}

/// The main checkout a linked worktree's `.git` file points into
/// (`gitdir: /repo/.git/worktrees/name`), or nothing for a submodule.
pub(crate) fn worktree_main(dot_git: &str) -> Option<PathBuf> {
    let gitdir = dot_git
        .lines()
        .find_map(|l| l.strip_prefix("gitdir:"))?
        .trim();
    let normalized = gitdir.replace('\\', "/");
    let at = normalized.find("/.git/worktrees/")?;
    Some(PathBuf::from(&gitdir[..at]))
}

const UNIX_TEMP: &[&str] = if cfg!(unix) {
    &[
        "/tmp",
        "/private/tmp",
        "/var/folders",
        "/private/var/folders",
    ]
} else {
    &[]
};

pub(crate) struct Places {
    pub home: PathBuf,
    pub skipped: Vec<PathBuf>,
    pub guarded: Vec<(PathBuf, &'static str)>,
}

impl Places {
    fn here(home: &Path) -> Self {
        let skipped = [
            dirs::config_dir(),
            dirs::data_dir(),
            dirs::data_local_dir(),
            dirs::cache_dir(),
            Some(std::env::temp_dir()),
            Some(crate::config::lpm_dir()),
        ]
        .into_iter()
        .flatten()
        .chain(UNIX_TEMP.iter().map(PathBuf::from))
        .collect();
        Self {
            home: home.to_path_buf(),
            skipped,
            guarded: guarded_places(home),
        }
    }
}

#[cfg(target_os = "macos")]
fn guarded_places(home: &Path) -> Vec<(PathBuf, &'static str)> {
    vec![
        (home.join("Desktop"), "Desktop"),
        (home.join("Documents"), "Documents"),
        (home.join("Downloads"), "Downloads"),
        (
            home.join("Library").join("Mobile Documents"),
            "iCloud Drive",
        ),
        (PathBuf::from("/Volumes"), "an external drive"),
    ]
}

#[cfg(not(target_os = "macos"))]
fn guarded_places(_home: &Path) -> Vec<(PathBuf, &'static str)> {
    Vec::new()
}

struct Merged {
    uses: Vec<RecentUse>,
    protected_place: Option<&'static str>,
}

pub(crate) fn merge(seen: Vec<Seen>, places: &Places, disk: &dyn Disk) -> Vec<RecentFolder> {
    let mut roots: HashMap<PathBuf, Option<PathBuf>> = HashMap::new();
    let mut merged: HashMap<PathBuf, Merged> = HashMap::new();
    for s in seen {
        let path = normalize(&s.path);
        let guarded = places
            .guarded
            .iter()
            .find(|(place, _)| path.starts_with(place))
            .map(|(place, label)| (place.clone(), *label));
        let folder = match &guarded {
            Some((place, _)) => {
                let depth = path
                    .strip_prefix(place)
                    .map_or(0, |rest| rest.components().count());
                let shallowest = if place == Path::new("/Volumes") { 2 } else { 1 };
                (depth >= shallowest).then(|| path.clone())
            }
            None => roots
                .entry(path.clone())
                .or_insert_with(|| {
                    disk.is_dir(&path)
                        .then(|| normalize(&disk.repo_root(&path, &places.home)))
                })
                .clone(),
        };
        let Some(folder) = folder.filter(|f| wanted(f, places)) else {
            continue;
        };
        let entry = merged.entry(folder).or_insert_with(|| Merged {
            uses: Vec::new(),
            protected_place: guarded.map(|(_, label)| label),
        });
        match entry
            .uses
            .iter_mut()
            .find(|u| u.app == s.app && u.label == s.label)
        {
            Some(existing) => existing.used_at = existing.used_at.max(s.used_at),
            None => entry.uses.push(RecentUse {
                app: s.app,
                label: s.label,
                used_at: s.used_at,
            }),
        }
    }
    merged
        .into_iter()
        .map(|(path, mut m)| {
            m.uses.sort_by(|a, b| {
                b.used_at
                    .cmp(&a.used_at)
                    .then_with(|| a.label.cmp(&b.label))
            });
            RecentFolder {
                name: path
                    .file_name()
                    .map(|n| n.to_string_lossy().into_owned())
                    .unwrap_or_default(),
                path: path.to_string_lossy().into_owned(),
                stack: None,
                uses: m.uses,
                protected_place: m.protected_place,
            }
        })
        .collect()
}

/// Whether a folder is worth suggesting: a real project folder somewhere the
/// person keeps code, not an app's data, a temp folder or the home folder.
fn wanted(folder: &Path, places: &Places) -> bool {
    if folder == places.home || folder.parent().is_none() || !folder.is_absolute() {
        return false;
    }
    if places.skipped.iter().any(|p| folder.starts_with(p)) {
        return false;
    }
    let guarded = places.guarded.iter().any(|(p, _)| folder.starts_with(p));
    if cfg!(target_os = "macos") && !guarded && folder.starts_with(places.home.join("Library")) {
        return false;
    }
    !folder.components().any(|c| match c {
        Component::Normal(name) => {
            let name = name.to_string_lossy();
            name.starts_with('.') || name == "node_modules"
        }
        _ => false,
    })
}

fn rank(mut folders: Vec<RecentFolder>) -> Vec<RecentFolder> {
    let newest = |f: &RecentFolder| f.uses.iter().filter_map(|u| u.used_at).max();
    folders.sort_by(|a, b| {
        newest(b)
            .cmp(&newest(a))
            .then_with(|| b.uses.len().cmp(&a.uses.len()))
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    folders.truncate(LIMIT);
    folders
}

/// One spelling per folder: no trailing separator, and on Windows no verbatim
/// prefix, backslashes only and an upper-case drive letter.
pub(crate) fn normalize(path: &Path) -> PathBuf {
    let text = path.to_string_lossy();
    if cfg!(windows) {
        let mut t = text.trim_start_matches(r"\\?\").replace('/', "\\");
        if t.len() >= 2 && t.as_bytes()[1] == b':' {
            t.replace_range(..1, &t[..1].to_ascii_uppercase());
        }
        while t.len() > 3 && t.ends_with('\\') {
            t.pop();
        }
        PathBuf::from(t)
    } else {
        let trimmed = text.trim_end_matches('/');
        PathBuf::from(if trimmed.is_empty() { "/" } else { trimmed })
    }
}

/// What a folder is built with, read off the files at its top.
fn stack_of(dir: &Path) -> Option<&'static str> {
    let names: Vec<String> = std::fs::read_dir(dir)
        .ok()?
        .flatten()
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .collect();
    stack_from_names(&names)
}

pub(crate) fn stack_from_names(names: &[String]) -> Option<&'static str> {
    let has = |n: &str| names.iter().any(|x| x == n);
    let ends = |s: &str| names.iter().any(|x| x.ends_with(s));
    let stack = if has("Cargo.toml") {
        "Rust"
    } else if has("go.mod") {
        "Go"
    } else if has("Package.swift") || ends(".xcodeproj") || ends(".xcworkspace") {
        "Swift"
    } else if has("pubspec.yaml") {
        "Dart"
    } else if has("mix.exs") {
        "Elixir"
    } else if has("Gemfile") {
        "Ruby"
    } else if has("composer.json") {
        "PHP"
    } else if ["pyproject.toml", "requirements.txt", "setup.py", "Pipfile"]
        .iter()
        .any(|n| has(n))
    {
        "Python"
    } else if has("build.gradle.kts") {
        "Kotlin"
    } else if has("pom.xml") || has("build.gradle") {
        "Java"
    } else if ends(".csproj") || ends(".fsproj") || ends(".sln") {
        ".NET"
    } else if has("deno.json") || has("deno.jsonc") {
        "Deno"
    } else if has("package.json") {
        "Node"
    } else if ends(".tf") {
        "Terraform"
    } else if has("CMakeLists.txt") {
        "C++"
    } else {
        return None;
    };
    Some(stack)
}

pub(crate) fn millis(time: SystemTime) -> Option<i64> {
    time.duration_since(UNIX_EPOCH)
        .ok()
        .map(|d| d.as_millis() as i64)
        .filter(|ms| *ms > 0)
}

pub(crate) fn modified_ms(path: &Path) -> Option<i64> {
    std::fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(millis)
}

/// The newest modification time among the files in `dir` that `keep` accepts.
pub(crate) fn newest_file(dir: &Path, keep: impl Fn(&str) -> bool) -> Option<i64> {
    std::fs::read_dir(dir)
        .ok()?
        .flatten()
        .filter(|e| keep(&e.file_name().to_string_lossy()))
        .filter_map(|e| e.metadata().ok()?.modified().ok())
        .max()
        .and_then(millis)
}

#[cfg(test)]
mod tests;
