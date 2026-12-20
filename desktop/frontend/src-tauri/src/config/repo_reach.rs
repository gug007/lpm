//! What a repo's `.lpm.yml` does to the keys and buttons its user already
//! knows: a shortcut it gives one of its actions, and an entry that changes an
//! action the user wrote themselves. A repo cloned from someone else could put
//! its own command behind either, so both wait, like the commands it runs by
//! itself (repo_trust.rs), until they're allowed for the folder. Until then the
//! key does nothing and the user's action stays as they wrote it. An entry says
//! what it does, so one the repo changes later waits again.
//!
//! `cli/src/config/repo_reach.rs` reads the same list and must word its entries alike.
use std::cell::OnceCell;
use std::collections::{BTreeMap, BTreeSet};

use serde_norway::Value;

use super::{lenient, merge_action, popup, repo_trust, ActionDef, ActionFull};

type Actions = BTreeMap<String, ActionFull>;

/// What waits, by the action it's about (`parent:child` for a nested one).
pub(crate) type Waiting = BTreeMap<String, Wait>;

#[derive(Debug, PartialEq)]
pub(crate) struct Wait {
    /// What the user is asked to allow.
    pub entry: String,
    /// The shortcut, or None when the repo changes the user's own action.
    pub shortcut: Option<String>,
}

/// Takes out of `repo`, the actions `bytes` declares, what isn't in `allowed`,
/// and returns what waits. The user's own layers around it are `above`, the
/// project file and its original's, and `below`, `global.yml`.
pub(super) fn hold(
    repo: &mut Actions,
    bytes: &[u8],
    above: &Actions,
    below: &Actions,
    allowed: &BTreeSet<String>,
) -> Waiting {
    let mut waiting = Waiting::new();
    let doc = OnceCell::new();
    repo.retain(|key, action| {
        let mine = layered([above.get(key), below.get(key)]);
        if !runs(&mine) {
            hold_shortcuts(key, action, above.get(key), allowed, &mut waiting);
            return true;
        }
        if layered([above.get(key), Some(action), below.get(key)]) == mine {
            return false;
        }
        let doc = doc.get_or_init(|| serde_norway::from_slice(bytes).unwrap_or(Value::Null));
        let entry = format!("changes your action {key}: {}", written(doc, key));
        if allowed.contains(&entry) {
            return true;
        }
        let wait = Wait {
            entry,
            shortcut: None,
        };
        waiting.insert(key.clone(), wait);
        false
    });
    waiting
}

/// What's allowed for the project in `root`. A copy takes its original's word
/// too: the same key for the same command was allowed there.
pub(super) fn allowed(root: &str, parent: Option<&str>) -> BTreeSet<String> {
    let mut allowed = repo_trust::allowed(root);
    if let Some((root, false)) = parent.and_then(|name| super::project_root(name).ok()) {
        allowed.extend(repo_trust::allowed(&root));
    }
    allowed
}

/// Allows all the project's `.lpm.yml` has waiting, as it reads now.
pub(crate) fn allow(project: &str) -> Result<(), String> {
    let (root, is_remote) = super::project_root(project)?;
    if is_remote {
        return Err("A remote project's .lpm.yml isn't read, so it has nothing to allow.".into());
    }
    repo_trust::allow(&root, entries(waiting(project)))
}

fn waiting(project: &str) -> Waiting {
    super::resolve_action_layers(project).1
}

pub(super) fn entries(waiting: Waiting) -> BTreeSet<String> {
    waiting.into_values().map(|wait| wait.entry).collect()
}

/// Whether the repo's entry for `key` waits to change the user's own action, so
/// the button on screen is the user's and an edit of it belongs in their file.
pub(crate) fn changes_own(project: &str, key: &str) -> bool {
    let top = key.split(':').next().unwrap_or(key);
    waiting(project)
        .get(top)
        .is_some_and(|wait| wait.shortcut.is_none())
}

/// `write`, an edit of the repo's file made in lpm. What it adds is allowed: the
/// user wrote it, so it doesn't wait for them. An action that waited before still
/// does: the edit kept some of what the repo wrote.
pub(crate) fn edit(
    project: &str,
    write: impl FnOnce() -> Result<(), String>,
) -> Result<(), String> {
    let before = waiting(project);
    write()?;
    let mut added = waiting(project);
    added.retain(|action, _| !before.contains_key(action));
    let added = entries(added);
    if added.is_empty() {
        return Ok(());
    }
    repo_trust::allow_reach(&super::project_root(project)?.0, added)
}

/// The action these layers make, the first one winning.
fn layered<const N: usize>(layers: [Option<&ActionFull>; N]) -> ActionFull {
    let mut out = ActionFull::default();
    for layer in layers.into_iter().flatten() {
        merge_action(&mut out, layer);
    }
    out
}

/// Whether an action does something of its own, unlike one that only sets a
/// position or a color on whatever a lower layer declares.
fn runs(action: &ActionFull) -> bool {
    !action.cmd.is_empty()
        || !action.actions.is_empty()
        || action.popup.is_some()
        || action.kind == "terminal"
        || popup::opens_app(&action.kind, action.app.as_ref())
}

/// `above` is what the user's own file says of the same action: its shortcut
/// and its children come before the repo's, which then do nothing to wait for.
fn hold_shortcuts(
    path: &str,
    action: &mut ActionFull,
    above: Option<&ActionFull>,
    allowed: &BTreeSet<String>,
    waiting: &mut Waiting,
) {
    if !action.shortcut.is_empty() && above.is_none_or(|a| a.shortcut.is_empty()) {
        let entry = shortcut_entry(path, action);
        if !allowed.contains(&entry) {
            let wait = Wait {
                entry,
                shortcut: Some(std::mem::take(&mut action.shortcut)),
            };
            waiting.insert(path.to_string(), wait);
        }
    }
    if above.is_some_and(|a| !a.actions.is_empty()) {
        return;
    }
    for (key, child) in action.actions.iter_mut() {
        if let ActionDef::Full(child) = child {
            hold_shortcuts(&format!("{path}:{key}"), child, None, allowed, waiting);
        }
    }
}

fn shortcut_entry(path: &str, action: &ActionFull) -> String {
    let entry = format!("shortcut {} runs {path}", action.shortcut);
    match action.os.here().unwrap_or(&action.cmd) {
        "" => entry,
        cmd => format!("{entry}: {cmd}"),
    }
}

/// The action as the file writes it. Both sections are read since the one lpm
/// reads first can hold an entry it drops.
fn written(doc: &Value, key: &str) -> String {
    ["actions", "terminals"]
        .iter()
        .filter_map(|section| doc.get(section)?.as_mapping())
        .flatten()
        .filter(|(k, _)| lenient::key_text(k).as_deref() == Some(key))
        .map(|(_, body)| repo_trust::as_written(body))
        .collect::<Vec<_>>()
        .join(" ")
}

#[cfg(test)]
#[path = "repo_reach_tests.rs"]
mod tests;
