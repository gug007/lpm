//! What a repo's `.lpm.yml` does to the keys and buttons its user already
//! knows, left out until it's allowed for the folder in the app, so the CLI
//! shows the actions the app runs. The rule and the wording of its entries are
//! the app's `src-tauri/src/config/repo_reach.rs`, which keeps the list.
use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use serde_norway::Value;

use super::{merge_action, ActionDef, ActionFull, Ctx};

type Actions = BTreeMap<String, ActionFull>;

/// What's been allowed for any of `roots`: a project's folder, and its
/// original's when it's a copy.
pub(super) fn allowed(ctx: &Ctx, roots: &[String]) -> BTreeSet<String> {
    let all: BTreeMap<String, BTreeSet<String>> =
        std::fs::read(ctx.lpm_dir.join("allowed-repo-commands.json"))
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default();
    roots
        .iter()
        .filter_map(|root| all.get(&key(root)))
        .flatten()
        .cloned()
        .collect()
}

/// The folder as the app writes it, which on Windows is the `\\?\` form.
fn key(root: &str) -> String {
    std::fs::canonicalize(root)
        .unwrap_or_else(|_| Path::new(root).to_path_buf())
        .to_string_lossy()
        .into_owned()
}

/// Takes out of `repo`, the actions `source` declares, what isn't in `allowed`.
/// `above` and `below` are the user's own layers around it.
pub(super) fn hold(
    repo: &mut Actions,
    source: &Value,
    above: &Actions,
    below: &Actions,
    allowed: &BTreeSet<String>,
) {
    repo.retain(|key, action| {
        let mut mine = ActionFull::default();
        for layer in [above.get(key), below.get(key)].into_iter().flatten() {
            merge_action(&mut mine, layer);
        }
        if runs(&mine) {
            let entry = format!("changes your action {key}: {}", written(source, key));
            return allowed.contains(&entry);
        }
        hold_shortcuts(key, action, allowed);
        true
    });
}

/// Whether an action does something of its own, unlike one that only sets a
/// position or a color on whatever a lower layer declares.
fn runs(action: &ActionFull) -> bool {
    !action.cmd.is_empty()
        || !action.actions.is_empty()
        || action.popup
        || action.app
        || matches!(action.kind.as_str(), "terminal" | "app")
}

fn hold_shortcuts(path: &str, action: &mut ActionFull, allowed: &BTreeSet<String>) {
    if !action.shortcut.is_empty() && !allowed.contains(&shortcut_entry(path, action)) {
        action.shortcut.clear();
    }
    for (key, child) in action.actions.iter_mut() {
        if let ActionDef::Full(child) = child {
            hold_shortcuts(&format!("{path}:{key}"), child, allowed);
        }
    }
}

fn shortcut_entry(path: &str, action: &ActionFull) -> String {
    let entry = format!("shortcut {} runs {path}", action.shortcut);
    let mut cmd = action.cmd.clone();
    action.os.pick(&mut cmd);
    if cmd.is_empty() {
        entry
    } else {
        format!("{entry}: {cmd}")
    }
}

fn written(source: &Value, key: &str) -> String {
    ["actions", "terminals"]
        .iter()
        .filter_map(|section| source.get(section)?.as_mapping())
        .flatten()
        .filter(|(k, _)| key_text(k).as_deref() == Some(key))
        .map(|(_, body)| as_written(body))
        .collect::<Vec<_>>()
        .join(" ")
}

fn key_text(key: &Value) -> Option<String> {
    match key {
        Value::String(s) => Some(s.clone()),
        Value::Number(n) => Some(n.to_string()),
        Value::Bool(b) => Some(b.to_string()),
        _ => None,
    }
}

fn as_written(part: &Value) -> String {
    serde_json::to_string(part)
        .or_else(|_| serde_norway::to_string(part).map(|y| y.trim().replace('\n', " ")))
        .unwrap_or_default()
}

#[cfg(test)]
#[path = "repo_reach_tests.rs"]
mod tests;
