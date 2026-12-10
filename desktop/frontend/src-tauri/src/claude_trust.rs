// A copy lpm makes of a folder Claude Code already trusts starts out trusted
// too, so its first Claude tab opens on the prompt instead of the folder-trust
// question, whose preselected answer is "No, exit". Each account keeps its
// answers in its own `.claude.json`, so each is marked only where it trusts the
// source; a folder nobody trusted keeps asking.
//
// The file is large, rewritten often by every running Claude, and its key order
// is the user's, so only the copy's entry is spliced in: every other value is
// written back exactly as it was read.
use crate::jsonsplice::{write_if_unchanged, Ordered};
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

const TRUSTED: &str = "hasTrustDialogAccepted";

/// Marks `copy` trusted in every account that trusts `source`. Never fails the
/// copy: a file it can't update is left alone.
pub(crate) fn carry_trust(source: &Path, copy: &Path) {
    let Some(name) = copy.file_name().and_then(|n| n.to_str()) else {
        return;
    };
    if copy.parent() != source.parent() {
        return;
    }
    let source_keys = keys_of(source);
    let mut done: Vec<PathBuf> = Vec::new();
    for id in crate::agent_limits_login::login_ids() {
        let file = crate::claude_pool_members::claude_json_path(&id);
        if done.contains(&file) {
            continue;
        }
        if let Err(e) = carry_in(&file, &source_keys, name) {
            eprintln!("claude trust: {}: {e}", file.display());
        }
        done.push(file);
    }
}

/// The spellings Claude may have filed `dir` under: as configured, and with
/// links resolved, as its working directory reports it.
fn keys_of(dir: &Path) -> Vec<String> {
    let mut keys = crate::agent_sessions::root_spellings(&dir.to_string_lossy());
    if cfg!(windows) {
        let slashed: Vec<String> = keys.iter().map(|k| k.replace('\\', "/")).collect();
        keys.extend(slashed);
    }
    keys.dedup();
    keys
}

fn carry_in(file: &Path, source_keys: &[String], copy_name: &str) -> Result<(), String> {
    // Copies made at once take turns, as they share the temp file and each must
    // read what the one before it wrote.
    static CARRYING: Mutex<()> = Mutex::new(());
    let _carrying = CARRYING.lock().unwrap_or_else(|broken| broken.into_inner());
    for _ in 0..5 {
        let Ok(meta) = std::fs::metadata(file) else {
            return Ok(());
        };
        let text = std::fs::read_to_string(file).map_err(|e| e.to_string())?;
        let Some(next) = with_copy_trusted(&text, source_keys, copy_name)? else {
            return Ok(());
        };
        if write_if_unchanged(file, &meta, &next)? {
            return Ok(());
        }
    }
    Err("kept changing while it was being updated".into())
}

/// `text` with the copy marked trusted, or None when the source isn't trusted
/// there or the copy already is. The copy is a sibling of the source, so its
/// key is the source's with the last folder swapped, in the same spelling.
fn with_copy_trusted(
    text: &str,
    source_keys: &[String],
    copy_name: &str,
) -> Result<Option<String>, String> {
    let mut top = Ordered::parse(text)?;
    let Some(projects_text) = top.raw("projects") else {
        return Ok(None);
    };
    let mut projects = Ordered::parse(projects_text)?;
    let Some(source_key) = source_keys
        .iter()
        .find(|k| projects.raw(k).is_some_and(trusted))
    else {
        return Ok(None);
    };
    let Some(cut) = source_key.rfind(['/', '\\']) else {
        return Ok(None);
    };
    let copy_key = format!("{}{copy_name}", &source_key[..=cut]);
    if projects.raw(&copy_key).is_some_and(trusted) {
        return Ok(None);
    }

    let entry = match projects.raw(&copy_key) {
        Some(raw) => {
            let mut fields = Ordered::parse(raw)?;
            fields.set(TRUSTED, "true".into());
            fields.text(2)
        }
        None => format!("{{\n      \"{TRUSTED}\": true\n    }}"),
    };
    projects.set(&copy_key, entry);
    top.set("projects", projects.text(1));
    let mut next = top.text(0);
    if text.ends_with('\n') {
        next.push('\n');
    }

    let mut expected: Value = serde_json::from_str(text).map_err(|e| e.to_string())?;
    let slot = &mut expected["projects"][copy_key.as_str()];
    if !slot.is_object() {
        *slot = Value::Object(Default::default());
    }
    slot[TRUSTED] = Value::Bool(true);
    let got: Value = serde_json::from_str(&next).map_err(|e| e.to_string())?;
    if got != expected {
        return Err("rewrite would change more than the copy's trust".into());
    }
    Ok(Some(next))
}

fn trusted(raw: &str) -> bool {
    serde_json::from_str::<Value>(raw)
        .ok()
        .and_then(|v| v.get(TRUSTED).and_then(Value::as_bool))
        .unwrap_or(false)
}

#[cfg(test)]
#[path = "claude_trust_tests.rs"]
mod tests;
