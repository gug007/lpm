//! The profile each project last started with, which its Start runs again.
//! Kept here rather than in the project's config, which a repo may share, with
//! the services it named, so a profile renamed since is still found.
use crate::lpm_commands_layout as saved;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

/// With no profile of this name, it starts every service.
const DEFAULT: &str = "default";

type Profiles = BTreeMap<String, Vec<String>>;

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(default)]
struct Last {
    name: String,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    services: Vec<String>,
}

fn path() -> PathBuf {
    crate::config::lpm_dir().join("last-profiles.json")
}

fn load(path: &Path) -> BTreeMap<String, Last> {
    saved::read(Some(path))
}

fn edit(path: &Path, change: impl Fn(&mut BTreeMap<String, Last>)) {
    if let Err(e) = saved::rewrite(Some(path), &mut |kept| change(kept)) {
        eprintln!("lpm: couldn't save the last profile: {e}");
    }
}

fn remember_at(path: &Path, project: &str, profile: &str, profiles: &Profiles) {
    // A start that names none, as `lpm start` does, says nothing about the
    // profile the user works with.
    if profile.is_empty() {
        return;
    }
    let last = Last {
        name: profile.into(),
        services: profiles.get(profile).cloned().unwrap_or_default(),
    };
    edit(path, |kept| {
        kept.insert(project.into(), last.clone());
    });
}

fn find(last: &Last, profiles: &Profiles) -> String {
    if profiles.contains_key(&last.name) || last.name == DEFAULT {
        return last.name.clone();
    }
    profiles
        .iter()
        .find(|(_, services)| !last.services.is_empty() && **services == last.services)
        .map(|(name, _)| name.clone())
        .unwrap_or_default()
}

/// `project` just started with `profile`.
pub(crate) fn remember(project: &str, profile: &str, profiles: &Profiles) {
    remember_at(&path(), project, profile, profiles);
}

/// The profile Start runs in `project`, among those it has now; empty when none
/// was started yet or it's gone.
pub(crate) fn of(project: &str, profiles: &Profiles) -> String {
    if profiles.is_empty() {
        return String::new();
    }
    load(&path())
        .get(project)
        .map(|last| find(last, profiles))
        .unwrap_or_default()
}

/// A project gone from lpm.
pub(crate) fn forget(project: &str) {
    edit(&path(), |kept| {
        kept.remove(project);
    });
}

#[cfg(test)]
#[path = "lastprofile_tests.rs"]
mod tests;
