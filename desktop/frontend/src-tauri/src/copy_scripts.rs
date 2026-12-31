//! The two scripts a project can have for its copies: `copySetup` runs in each
//! copy or worktree once it's made, and `copyCleanup` just before one is
//! deleted. Both are the original's, from its own config or else its
//! `.lpm.yml`, and run however the copy was made or deleted. `""` in the
//! config turns the repo's off.
//!
//! A repo's script waits until it's allowed, like everything else a
//! `.lpm.yml` runs by itself (config/repo_trust.rs). A copy of a fork's pull
//! request holds anyone's code, so lpm writes `copyScripts: false` in it and
//! neither script runs there, nor in a copy made from it. One made before there
//! were scripts has no such line, and its branch tells.
use crate::config::{self, repo_trust};
use crate::copy_script_run;
use crate::copy_setup::Step;
use crate::rt::AppHandle;
use serde::Serialize;
use serde_norway::Value as Yaml;
use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::time::Duration;
use tauri::Emitter;

const OPT_OUT: &str = "copyScripts";
/// The phone may send `copyScripts`, `setCopyScripts` and `allowCopyScripts`.
pub const PHONE_FEATURE: &str = "copyScripts";
/// A copy's cleanup script failed: `{ name, message }`.
pub const CLEANUP_FAILED_EVENT: &str = "copy-cleanup-failed";
/// How the error starts when a copy was made but its setup script failed.
/// Frontends look for it (src/copyScripts.ts).
const SETUP_FAILED: &str = "Setup script failed";

#[derive(Clone, Copy, Debug, PartialEq)]
enum Kind {
    Setup,
    Cleanup,
}

impl Kind {
    const ALL: [Kind; 2] = [Kind::Setup, Kind::Cleanup];

    fn key(self) -> &'static str {
        match self {
            Kind::Setup => "copySetup",
            Kind::Cleanup => "copyCleanup",
        }
    }

    /// What the script is called where held commands are listed.
    fn held_prefix(self) -> &'static str {
        match self {
            Kind::Setup => "copy setup: ",
            Kind::Cleanup => "copy cleanup: ",
        }
    }

    fn limit(self) -> Duration {
        match self {
            Kind::Setup => Duration::from_secs(30 * 60),
            Kind::Cleanup => Duration::from_secs(5 * 60),
        }
    }

    fn entry(self, command: &str) -> String {
        format!("{}{command}", self.held_prefix())
    }
}

/// One script as the dialogs show it.
#[derive(Serialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CopyScript {
    /// What runs; empty for nothing.
    command: String,
    /// The one in the repo's `.lpm.yml`, or empty.
    repo: String,
    /// `command` is the repo's and hasn't been allowed, so it doesn't run.
    held: bool,
}

#[derive(Serialize, Clone, Debug, Default, PartialEq)]
pub struct CopyScripts {
    setup: CopyScript,
    cleanup: CopyScript,
}

impl CopyScripts {
    fn get(&self, kind: Kind) -> &CopyScript {
        match kind {
            Kind::Setup => &self.setup,
            Kind::Cleanup => &self.cleanup,
        }
    }
}

fn text(doc: &Yaml, kind: Kind) -> Option<String> {
    let value = doc.get(kind.key())?.as_str()?;
    Some(value.trim().to_string())
}

/// The scripts a `.lpm.yml` would run by itself, as `repo_trust` lists them.
pub(crate) fn held_entries(repo: &Yaml) -> Vec<String> {
    Kind::ALL
        .iter()
        .filter_map(|kind| Some((kind, text(repo, *kind)?)))
        .filter(|(_, command)| !command.is_empty())
        .map(|(kind, command)| kind.entry(&command))
        .collect()
}

/// Takes the scripts out of what a copy's `.lpm.yml` is asked about: only its
/// original's ever run.
pub(crate) fn drop_held_entries(held: &mut BTreeSet<String>) {
    held.retain(|entry| !Kind::ALL.iter().any(|k| entry.starts_with(k.held_prefix())));
}

fn resolve(own: &Yaml, repo: &Yaml, held: &BTreeSet<String>) -> CopyScripts {
    let one = |kind: Kind| {
        let repo = text(repo, kind).unwrap_or_default();
        match text(own, kind) {
            Some(command) => CopyScript {
                held: false,
                command,
                repo,
            },
            None => CopyScript {
                held: !repo.is_empty() && held.contains(&kind.entry(&repo)),
                command: repo.clone(),
                repo,
            },
        }
    };
    CopyScripts {
        setup: one(Kind::Setup),
        cleanup: one(Kind::Cleanup),
    }
}

/// The original's folder and its scripts. None for an SSH project, whose copies
/// aren't folders on this computer.
fn scripts_of(original: &str) -> Result<Option<(String, CopyScripts)>, String> {
    let (root, is_remote) = config::project_root(original)?;
    if is_remote || root.trim().is_empty() {
        return Ok(None);
    }
    let own = config::read_yaml_doc(&config::project_path(original));
    let repo = config::read_yaml_doc(&Path::new(&root).join(".lpm.yml"));
    let scripts = resolve(&own, &repo, &repo_trust::held(&root, false));
    Ok(Some((root, scripts)))
}

/// Whether the scripts stay out of this copy.
pub(crate) fn opted_out(name: &str) -> bool {
    let doc = config::read_yaml_doc(&config::project_path(name));
    if let Some(runs) = doc.get(OPT_OUT).and_then(Yaml::as_bool) {
        return !runs;
    }
    if doc.get("parent_name").is_none() {
        return false;
    }
    let Ok((root, false)) = config::project_root(name) else {
        return false;
    };
    doc.get("worktree_branch")
        .and_then(Yaml::as_str)
        .map(str::to_string)
        .or_else(|| crate::gitbringhost::branch_of(&root))
        .is_some_and(|branch| crate::pr_worktree::is_forks(&root, &branch))
}

/// Keeps both scripts out of a copy, for good.
pub(crate) fn opt_out(copy: &str) -> Result<(), String> {
    config::edit_project_yaml(copy, |doc| {
        config::set_key(doc, OPT_OUT, Some(Yaml::Bool(false)))
    })
    .map(|_| ())
}

/// What a script gets beside the login shell's own environment: the copy's
/// name, the original's folder, and the copy's ports when copies have their own.
fn script_env(copy: &str, original_root: &str) -> BTreeMap<String, String> {
    let mut env: BTreeMap<String, String> = config::spawn_info(copy)
        .map(|info| info.services)
        .unwrap_or_default()
        .into_values()
        .flat_map(|service| service.env)
        .filter(|(key, _)| key.starts_with("LPM_PORT_"))
        .collect();
    env.insert("LPM_PROJECT_NAME".into(), copy.to_string());
    env.insert("LPM_ORIGINAL_ROOT".into(), original_root.to_string());
    env
}

/// Running the original's setup script in a copy that was just made. None when
/// there's none, or it isn't allowed to.
pub(crate) fn setup_step(
    original: &str,
    copy: &str,
    copy_root: &Path,
) -> Result<Option<Step>, String> {
    let Some((root, scripts)) = scripts_of(original)? else {
        return Ok(None);
    };
    let script = scripts.setup;
    if script.command.is_empty() || script.held {
        return Ok(None);
    }
    Ok(Some(Step {
        kind: crate::copy_steps::Step::Setup,
        command: script.command,
        root: copy_root.to_path_buf(),
        env: script_env(copy, &root),
        limit: Some(Kind::Setup.limit()),
        failed: format!("{SETUP_FAILED} in {}", config::project_display_name(copy)),
    }))
}

/// The script `name`'s copies run when they are made, with the original's folder.
/// None when there is none to run, or it isn't allowed to.
pub(crate) fn setup_command(name: &str) -> Option<(PathBuf, String)> {
    if opted_out(name) {
        return None;
    }
    let (root, scripts) = scripts_of(&config::original_of(name)).ok()??;
    let script = scripts.setup;
    (!script.command.is_empty() && !script.held).then(|| (root.into(), script.command))
}

/// Why a copy made now starts without its setup script, for whoever can't see
/// the dialog's own note: the CLI and the phone.
pub(crate) fn setup_held_note(name: &str) -> Option<String> {
    if opted_out(name) {
        return None;
    }
    let original = config::original_of(name);
    let (_, scripts) = scripts_of(&original).ok()??;
    scripts.setup.held.then(|| {
        format!(
            "The repo's setup script didn't run. Allow it once in lpm: open {} and choose Allow.",
            config::project_display_name(&original)
        )
    })
}

/// A copy's cleanup script, read before anything of the copy or its original
/// is gone.
pub(crate) struct Cleanup {
    command: String,
    original_root: String,
}

pub(crate) fn cleanup_of(name: &str) -> Option<Cleanup> {
    let original = config::peek_parent(name)?;
    if opted_out(name) {
        return None;
    }
    let (original_root, scripts) = scripts_of(&original).ok()??;
    let script = scripts.cleanup;
    (!script.command.is_empty() && !script.held).then_some(Cleanup {
        command: script.command,
        original_root,
    })
}

impl Cleanup {
    /// Runs the script in the copy's folder. A failure doesn't keep the copy,
    /// which was asked to go: it's said in the app, and returned for the others.
    pub(crate) fn run(&self, app: &AppHandle, copy: &str, copy_root: &Path) -> Option<String> {
        let outcome = if copy_root.is_dir() {
            copy_script_run::run(
                &self.command,
                copy_root,
                &script_env(copy, &self.original_root),
                Kind::Cleanup.limit(),
            )
        } else {
            Err("its folder was already gone, so the script didn't run".into())
        };
        let message = format!(
            "Cleanup script failed in {}: {}",
            config::project_display_name(copy),
            outcome.err()?
        );
        let _ = app.emit(
            CLEANUP_FAILED_EVENT,
            serde_json::json!({ "name": copy, "message": message }),
        );
        Some(message)
    }
}

/// Writes one script in the original's config, leaving out what its `.lpm.yml`
/// says already.
fn apply(doc: &mut Yaml, kind: Kind, command: &str, repo: &str) -> Result<bool, String> {
    let command = command.trim();
    config::set_key(doc, kind.key(), (command != repo).then(|| command.into()))
}

fn read(name: &str) -> Result<CopyScripts, String> {
    if opted_out(name) {
        return Err("This copy runs none of its original's scripts.".into());
    }
    scripts_of(&config::original_of(name))?
        .map(|(_, scripts)| scripts)
        .ok_or_else(|| "An SSH project has no copies on this computer.".into())
}

/// The scripts `name`'s copies run. `name` may be any copy: they're the
/// original's.
#[tauri::command(async)]
pub fn copy_scripts(name: String) -> Result<CopyScripts, String> {
    config::validate_name(&name)?;
    read(&name)
}

/// Saves both scripts in the original's config, and answers with them as they
/// now stand.
#[tauri::command(async)]
pub fn set_copy_scripts(
    name: String,
    setup: String,
    cleanup: String,
) -> Result<CopyScripts, String> {
    config::validate_name(&name)?;
    let now = read(&name)?;
    config::edit_project_yaml(&config::original_of(&name), |doc| {
        let mut changed = false;
        for (kind, command) in [(Kind::Setup, &setup), (Kind::Cleanup, &cleanup)] {
            changed |= apply(doc, kind, command, &now.get(kind).repo)?;
        }
        Ok(changed)
    })?;
    read(&name)
}

/// The entries to allow for the scripts someone was shown, "" for one they
/// weren't asked about. Refused when the repo's have changed since: what runs
/// must be what was read.
fn shown_entries(repo: &Yaml, setup: &str, cleanup: &str) -> Result<Vec<String>, String> {
    [(Kind::Setup, setup), (Kind::Cleanup, cleanup)]
        .into_iter()
        .filter(|(_, shown)| !shown.is_empty())
        .map(|(kind, shown)| {
            if text(repo, kind).as_deref() == Some(shown) {
                Ok(kind.entry(shown))
            } else {
                Err(
                    "The repo's scripts just changed. Read them again before you allow them."
                        .into(),
                )
            }
        })
        .collect()
}

/// Allows the scripts in the original's `.lpm.yml` that were shown as held, and
/// nothing else in it.
#[tauri::command(async)]
pub fn allow_copy_scripts(
    app: AppHandle,
    name: String,
    setup: String,
    cleanup: String,
) -> Result<CopyScripts, String> {
    config::validate_name(&name)?;
    let (root, is_remote) = config::project_root(&config::original_of(&name))?;
    if is_remote || root.trim().is_empty() {
        return read(&name);
    }
    let repo = config::read_yaml_doc(&Path::new(&root).join(".lpm.yml"));
    repo_trust::allow_only(&root, &shown_entries(&repo, &setup, &cleanup)?)?;
    let _ = app.emit("projects-changed", ());
    read(&name)
}

#[cfg(test)]
#[path = "copy_scripts_tests.rs"]
mod tests;
