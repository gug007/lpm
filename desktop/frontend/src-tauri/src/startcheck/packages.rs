//! Packages a command needs that were never installed, for the managers that
//! keep them in the project. One that keeps them elsewhere (RubyGems, a Poetry
//! cache, Cargo, Go) can't be told by looking at files, so nothing is said.
use super::command::Step;
use super::Fix;
use std::path::{Path, PathBuf};
use std::time::Duration;

/// An install with no closing mark is taken as over once its folder has been
/// left alone this long.
const SETTLED: Duration = Duration::from_secs(4);

pub(super) struct Project<'a> {
    pub root: &'a Path,
    /// Installs started from the bar.
    pub fixing: &'a [&'a Fix],
}

impl Project<'_> {
    pub fn fixing(&self, dir: &Path) -> bool {
        self.fixing.iter().any(|fix| fix.dir == dir)
    }

    /// Managers leave their closing mark before they run the project's own
    /// install scripts, so nothing counts until the command itself has ended.
    pub fn installing(&self, dir: &Path) -> bool {
        self.fixing.iter().any(|fix| fix.running && fix.dir == dir)
    }
}

#[derive(Debug, Clone, PartialEq)]
pub(super) struct Missing {
    pub dir: PathBuf,
    pub command: String,
}

pub(super) fn missing(step: &Step, project: &Project) -> Option<Missing> {
    super::node::missing(step, project)
        .or_else(|| composer(step, project))
        .or_else(|| python(step, project))
        .or_else(|| poetry(step, project))
        .or_else(|| bundler(step, project))
        .or_else(|| mix(step, project))
}

fn composer(step: &Step, project: &Project) -> Option<Missing> {
    let runs = (step.program == "php" && step.arg(0) == "artisan")
        || (step.program == "composer" && matches!(step.arg(0), "run" | "run-script" | "dev"));
    let manifest = std::fs::read_to_string(step.dir.join("composer.json")).ok()?;
    if !runs || manifest.contains("vendor-dir") {
        return None;
    }
    if step.dir.join("vendor/autoload.php").exists() && !project.installing(&step.dir) {
        return None;
    }
    Some(Missing {
        dir: step.dir.clone(),
        command: "composer install".into(),
    })
}

/// A command that runs from a virtual environment nobody made yet.
fn python(step: &Step, project: &Project) -> Option<Missing> {
    let named = if matches!(step.program.as_str(), "source" | ".") {
        step.arg(0)
    } else {
        &step.program
    };
    let named = named.trim_start_matches("./").replace('\\', "/");
    let venv = named
        .split_once("/bin/")
        .or_else(|| named.split_once("/Scripts/"))
        .map(|(venv, _)| venv)
        .filter(|venv| matches!(*venv, ".venv" | "venv"))?;
    let there = step.dir.join(venv);
    if there.exists() && !project.fixing(&step.dir) {
        return None;
    }
    if there.exists() && !project.installing(&step.dir) && settled(&packages_in(&there).unwrap_or(there)) {
        return None;
    }
    let has = |file: &str| step.dir.join(file).exists();
    let command = if has("uv.lock") && venv == ".venv" {
        "uv sync".to_string()
    } else if has("requirements.txt") {
        let (python, pip) = if cfg!(windows) {
            ("python", format!("{venv}/Scripts/python"))
        } else {
            ("python3", format!("{venv}/bin/python"))
        };
        format!("{python} -m venv {venv} && {pip} -m pip install -r requirements.txt")
    } else {
        return None;
    };
    Some(Missing {
        dir: step.dir.clone(),
        command,
    })
}

/// The folder of the packages in a Python environment.
pub(crate) fn packages_in(venv: &Path) -> Option<PathBuf> {
    let windows = venv.join("Lib/site-packages");
    if windows.is_dir() {
        return Some(windows);
    }
    let versions = std::fs::read_dir(venv.join("lib")).ok()?.flatten();
    let mut all = versions.map(|version| version.path().join("site-packages"));
    all.find(|packages| packages.is_dir())
}

fn poetry(step: &Step, project: &Project) -> Option<Missing> {
    if step.program != "poetry" || step.arg(0) != "run" {
        return None;
    }
    let own = std::fs::read_to_string(step.dir.join("poetry.toml")).ok()?;
    let in_project = own.lines().any(|line| {
        line.split_once('=')
            .is_some_and(|(k, v)| k.trim() == "in-project" && v.trim() == "true")
    });
    kept_here(step, project, in_project, ".venv", "poetry install")
}

/// Only when Bundler was told to keep the gems in the project.
fn bundler(step: &Step, project: &Project) -> Option<Missing> {
    let runs = (step.program == "bundle" && step.arg(0) == "exec")
        || step.program == "rails"
        || matches!(step.program.as_str(), "bin/rails" | "./bin/rails");
    if !runs {
        return None;
    }
    let own = std::fs::read_to_string(step.dir.join(".bundle/config")).ok()?;
    let path = own.lines().find_map(|line| {
        let value = line.strip_prefix("BUNDLE_PATH:")?;
        Some(value.trim().trim_matches(['"', '\'']).to_string())
    })?;
    kept_here(
        step,
        project,
        !Path::new(&path).is_absolute(),
        &path,
        "bundle install",
    )
}

fn mix(step: &Step, project: &Project) -> Option<Missing> {
    if step.program != "mix" || step.installs() {
        return None;
    }
    let own = std::fs::read_to_string(step.dir.join("mix.exs")).ok()?;
    let here = step.dir.join("mix.lock").exists() && !own.contains("deps_path");
    kept_here(step, project, here, "deps", "mix deps.get")
}

fn kept_here(
    step: &Step,
    project: &Project,
    here: bool,
    folder: &str,
    command: &str,
) -> Option<Missing> {
    let folder = step.dir.join(folder);
    let there = if project.fixing(&step.dir) {
        !project.installing(&step.dir) && settled(&folder)
    } else {
        folder.exists()
    };
    (here && !there).then(|| Missing {
        dir: step.dir.clone(),
        command: command.into(),
    })
}

/// An empty folder is what a container's volume leaves behind, not packages.
fn holds_anything(dir: &Path) -> bool {
    std::fs::read_dir(dir).is_ok_and(|mut entries| entries.next().is_some())
}

pub(super) fn settled(dir: &Path) -> bool {
    holds_anything(dir)
        && std::fs::metadata(dir)
            .and_then(|m| m.modified())
            .ok()
            .and_then(|at| at.elapsed().ok())
            .is_some_and(|age| age >= SETTLED)
}
