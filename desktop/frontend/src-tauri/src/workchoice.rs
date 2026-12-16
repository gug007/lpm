//! What the user chose in the menu at the foot of a project about who runs its
//! heavy work (worksharing.rs): the computers switched off for it, the ones with
//! another system it may use anyway, and the ones its agents may run commands on
//! without being asked about. A project and its copies share one choice, and
//! nothing is kept for what nobody changed. Whether this computer is spared while
//! it runs on battery is one choice for all of them.
//!
//! Only lpm's own screens change it, never the socket an agent talks to.
use crate::agentrace::HERE;
use crate::lpm_commands_layout as saved;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

/// Computers by slug, or [`HERE`].
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(default)]
pub(crate) struct Choice {
    #[serde(skip_serializing_if = "BTreeSet::is_empty")]
    pub(crate) off: BTreeSet<String>,
    #[serde(skip_serializing_if = "BTreeSet::is_empty")]
    pub(crate) anyway: BTreeSet<String>,
    #[serde(skip_serializing_if = "BTreeSet::is_empty")]
    pub(crate) always: BTreeSet<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(default, rename_all = "camelCase")]
struct Kept {
    projects: BTreeMap<String, Choice>,
    spare_on_battery: bool,
}

fn path() -> PathBuf {
    crate::config::lpm_dir().join("work-sharing.json")
}

fn load(path: &Path) -> Kept {
    saved::read(Some(path))
}

fn edit(path: &Path, change: impl Fn(&mut Kept)) -> Result<(), String> {
    saved::rewrite(Some(path), &mut |kept: &mut Kept| {
        change(kept);
        kept.projects
            .retain(|_, choice| *choice != Choice::default());
    })
    .map_err(|e| format!("couldn't save the choice: {e}"))
}

fn edit_choice(path: &Path, project: &str, change: impl Fn(&mut Choice)) -> Result<(), String> {
    edit(path, |kept| {
        change(kept.projects.entry(project.to_string()).or_default())
    })
}

fn switch_at(path: &Path, project: &str, id: &str, on: bool) -> Result<(), String> {
    edit_choice(path, project, |choice| {
        if on {
            choice.off.remove(id);
        } else {
            // One with another system goes back to not being used at all, and
            // one used again asks again.
            if !choice.anyway.remove(id) {
                choice.off.insert(id.to_string());
            }
            choice.always.remove(id);
        }
    })
}

/// Use computer `id` for `project`, or stop using it.
pub(crate) fn switch(project: &str, id: &str, on: bool) -> Result<(), String> {
    switch_at(&path(), &crate::config::original_of(project), id, on)
}

/// Use computer `id` though what runs here may not run on its system.
pub(crate) fn use_anyway(project: &str, id: &str) -> Result<(), String> {
    edit_choice(&path(), &crate::config::original_of(project), |choice| {
        choice.anyway.insert(id.to_string());
    })
}

/// Agents in `project` may run commands on computer `id` from now on.
pub(crate) fn allow_always(project: &str, id: &str) -> Result<(), String> {
    edit_choice(&path(), &crate::config::original_of(project), |choice| {
        choice.always.insert(id.to_string());
    })
}

/// The choice for `project`, or for the one it is a copy of.
pub(crate) fn of(project: &str) -> Choice {
    load(&path())
        .projects
        .remove(&crate::config::original_of(project))
        .unwrap_or_default()
}

/// Whether anyone chose anything, for any project.
pub(crate) fn any() -> bool {
    !load(&path()).projects.is_empty()
}

/// Drop the choice of a project that is gone.
pub(crate) fn forget(project: &str) {
    if let Err(e) = edit(&path(), |kept| {
        kept.projects.remove(project);
    }) {
        eprintln!("warning: work sharing: {e}");
    }
}

pub(crate) fn spares_on_battery() -> bool {
    load(&path()).spare_on_battery
}

pub(crate) fn spare_on_battery(on: bool) -> Result<(), String> {
    edit(&path(), |kept| kept.spare_on_battery = on)
}

/// Whether the others go first now: this computer is spared, and on battery.
pub(crate) fn spares_here() -> bool {
    spares_on_battery() && !crate::keepawake_hold::on_power()
}

impl Choice {
    pub(crate) fn is_on(&self, id: &str) -> bool {
        !self.off.contains(id)
    }

    pub(crate) fn here(&self) -> bool {
        self.is_on(HERE)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn set(ids: &[&str]) -> BTreeSet<String> {
        ids.iter().map(|id| id.to_string()).collect()
    }

    #[test]
    fn a_computer_switched_off_stays_off_for_that_project_alone() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("work-sharing.json");
        switch_at(&file, "web", "studio", false).unwrap();
        switch_at(&file, "web", HERE, false).unwrap();
        switch_at(&file, "api", "studio", false).unwrap();
        switch_at(&file, "web", HERE, true).unwrap();
        let kept = load(&file);
        assert_eq!(kept.projects["web"].off, set(&["studio"]));
        assert!(kept.projects["web"].here());
        assert_eq!(kept.projects["api"].off, set(&["studio"]));
        switch_at(&file, "api", "studio", true).unwrap();
        assert!(!load(&file).projects.contains_key("api"), "nothing to keep");
        edit(&file, |kept| kept.spare_on_battery = true).unwrap();
        switch_at(&file, "web", "studio", true).unwrap();
        assert!(load(&file).spare_on_battery, "kept without any project");
        edit(&file, |kept| kept.spare_on_battery = false).unwrap();
        assert!(!file.exists());
    }

    #[test]
    fn switching_a_computer_off_takes_back_what_it_was_allowed() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("work-sharing.json");
        edit_choice(&file, "web", |choice| {
            choice.always = set(&["studio", "server"]);
            choice.anyway = set(&["server"]);
        })
        .unwrap();
        switch_at(&file, "web", "studio", false).unwrap();
        switch_at(&file, "web", "studio", true).unwrap();
        let web = load(&file).projects["web"].clone();
        assert_eq!(web.always, set(&["server"]), "it asks again");
        switch_at(&file, "web", "server", false).unwrap();
        assert!(load(&file).projects.is_empty(), "as if never used");
    }
}
