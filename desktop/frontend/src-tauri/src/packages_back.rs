//! Packages of tools other than Node's that lpm removed to free space, and
//! bringing them back before the project starts (copy_reinstall.rs does Node's).
//! Only a folder that its lock file brings back whole counts: one that someone
//! installed something in by hand stays. That is told by reading files, as looking
//! at a project must not run anything of it.
use crate::disk::saved::Saved;
use crate::sys;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

mod python;

pub(crate) const PODS: &str = "Pods";
pub(crate) const VENV: &str = ".venv";

/// The command that brings a folder back; `All` where optional packages are in it.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
enum How {
    Pods,
    BundledPods,
    Uv,
    UvAll,
    Poetry,
    PoetryAll,
    Pdm,
    PdmAll,
    Pipenv,
}

impl How {
    fn command(self) -> &'static str {
        match self {
            How::Pods => "pod install",
            How::BundledPods => "bundle exec pod install",
            How::Uv => "uv sync",
            How::UvAll => "uv sync --all-packages --all-extras --all-groups",
            // Without the setting both would make a new environment somewhere else.
            How::Poetry => "POETRY_VIRTUALENVS_IN_PROJECT=true poetry install",
            How::PoetryAll => "POETRY_VIRTUALENVS_IN_PROJECT=true poetry install --all-extras",
            How::Pdm => "pdm install",
            How::PdmAll => "pdm install -G :all",
            How::Pipenv => "PIPENV_VENV_IN_PROJECT=1 pipenv sync --dev",
        }
    }

    /// The program that has to be here.
    fn tool(self) -> &'static str {
        match self {
            How::Pods => "pod",
            How::BundledPods => "bundle",
            How::Uv | How::UvAll => "uv",
            How::Poetry | How::PoetryAll => "poetry",
            How::Pdm | How::PdmAll => "pdm",
            How::Pipenv => "pipenv",
        }
    }
}

/// How the project in the folder around `dir` gets `dir` back, as it is now.
fn how(dir: &Path) -> Option<How> {
    let project = dir.parent()?;
    match dir.file_name()?.to_str()? {
        PODS => pods(dir, project),
        VENV => python::how(dir, project),
        _ => None,
    }
}

/// CocoaPods leaves the lock file it installed by in the folder. Another one
/// there means that something else would come back.
fn pods(dir: &Path, project: &Path) -> Option<How> {
    let read = |file: PathBuf| std::fs::read_to_string(file).ok();
    let locked = read(project.join("Podfile.lock"))?;
    let is_same = project.join("Podfile").is_file() && read(dir.join("Manifest.lock"))? == locked;
    let bundled = read(project.join("Gemfile.lock")).is_some_and(|gems| {
        let mut gems = gems.lines().map(str::trim_start);
        gems.any(|gem| gem.starts_with("cocoapods ("))
    });
    is_same.then_some(match bundled {
        true => How::BundledPods,
        false => How::Pods,
    })
}

/// Whether lpm can delete `dir` and have the next Start bring it back.
pub(crate) fn is_restorable(dir: &Path) -> bool {
    how(dir).is_some_and(|how| sys::which(how.tool()))
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
struct Removed {
    /// Relative to the project, `/`-separated.
    folder: String,
    how: How,
}

/// By project.
static REMOVED: Saved<BTreeMap<String, Vec<Removed>>> =
    Saved::new("reinstall-more.json", "what the next Start installs");

/// Notes which of `going`, folders of the project in `root` about to be deleted,
/// the next Start of `name` has to bring back.
pub(crate) fn remember(name: &str, root: &Path, going: &[(PathBuf, u64)]) -> Result<(), String> {
    let removed: Vec<Removed> = going
        .iter()
        .filter_map(|(folder, _)| {
            Some(Removed {
                how: how(&root.join(folder))?,
                folder: folder.to_string_lossy().replace('\\', "/"),
            })
        })
        .collect();
    if removed.is_empty() {
        return Ok(());
    }
    REMOVED.change(|all| {
        let mut all = all.unwrap_or_default();
        let own = all.entry(name.into()).or_default();
        own.retain(|old| removed.iter().all(|new| new.folder != old.folder));
        own.extend(removed);
        Ok(all)
    })
}

pub(crate) fn is_pending(name: &str) -> bool {
    REMOVED.load().is_ok_and(|all| all.contains_key(name))
}

/// Brings back what is still missing in the project in `root`. One that fails is
/// tried again the next time.
pub(crate) fn install(
    name: &str,
    root: &Path,
    run: impl Fn(&Path, &str) -> Result<(), String>,
) -> Result<(), String> {
    let all = REMOVED.load().unwrap_or_default();
    let Some(removed) = all.get(name) else {
        return Ok(());
    };
    for (dir, command) in missing(root, removed) {
        run(&dir, command)?;
    }
    REMOVED.change(|all| {
        let mut all = all.unwrap_or_default();
        all.remove(name);
        Ok(all)
    })
}

/// Where to run what. Not where it's back by now, or where the project doesn't
/// use the tool any more, as on another branch.
fn missing(root: &Path, removed: &[Removed]) -> Vec<(PathBuf, &'static str)> {
    let work = |one: &Removed| {
        let folder = root.join(&one.folder);
        let dir = folder.parent()?;
        let own = match one.how {
            How::Pods | How::BundledPods => "Podfile",
            How::Pipenv => "Pipfile",
            _ => "pyproject.toml",
        };
        let is_missing = dir.join(own).is_file() && !folder.exists();
        is_missing.then(|| (dir.to_path_buf(), one.how.command()))
    };
    removed.iter().filter_map(work).collect()
}

#[cfg(test)]
#[path = "packages_back/tests.rs"]
mod tests;
