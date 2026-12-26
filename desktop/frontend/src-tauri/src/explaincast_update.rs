//! Keeps the explaincast skill lpm downloaded (video_setup.rs) at its newest
//! version, without asking. Only a copy nobody has changed since is lpm's to
//! replace: one that was edited, installed another way or linked in from a clone
//! is left as it is. GitHub is asked logged out, at launch and every 24 hours,
//! and says each file's hash, which is all it takes to tell an older copy.
use crate::lpm_skill_sources::github_tree;
use crate::rt::AppHandle;
use crate::video_setup::{agents_skill, download_skill};
use crate::videomaking::{videos_making, Stage};
use serde_json::Value;
use sha1::{Digest, Sha1};
use std::os::unix::fs::MetadataExt;
use std::path::Path;
use std::time::{Duration, SystemTime};
use tauri::Manager;

const REPO: &str = "gug007/explaincast";
const FOLDER: &str = "skills/explaincast/";
const EVERY: Duration = Duration::from_secs(24 * 60 * 60);
const RETRY: Duration = Duration::from_secs(60 * 60);
/// Short, since a sleep doesn't count down while the Mac sleeps.
const TICK: Duration = Duration::from_secs(15 * 60);
const AFTER_LAUNCH: Duration = Duration::from_secs(60);

#[derive(Debug, PartialEq)]
enum Outcome {
    /// It's the newest, or not lpm's to replace.
    Settled,
    /// A video is being made with it.
    Busy,
}

pub(crate) fn start(app: AppHandle) {
    if crate::updates::current_version() == "dev" {
        return;
    }
    std::thread::spawn(move || {
        std::thread::sleep(AFTER_LAUNCH);
        let mut next = SystemTime::now();
        loop {
            if SystemTime::now() >= next {
                let wait = match refresh(&app, &agents_skill()) {
                    Ok(Outcome::Settled) => EVERY,
                    Ok(Outcome::Busy) => Duration::ZERO,
                    Err(e) => {
                        eprintln!("warning: couldn't update the explaincast skill: {e}");
                        RETRY
                    }
                };
                next = SystemTime::now() + wait;
            }
            std::thread::sleep(TICK);
        }
    });
}

fn refresh(app: &AppHandle, copy: &Path) -> Result<Outcome, String> {
    if !is_untouched(copy) {
        return Ok(Outcome::Settled);
    }
    let newest = github_tree(REPO, None)?;
    if !is_behind(copy, &newest)? {
        return Ok(Outcome::Settled);
    }
    if is_used(app) {
        return Ok(Outcome::Busy);
    }
    replace(copy, &newest, download_skill)?;
    if let Some(engine) = app.try_state::<crate::autosync::Engine>() {
        engine.notify_local_change();
    }
    Ok(Outcome::Settled)
}

/// Whether `dir` is as it was downloaded: GitHub gives every file of an archive
/// its commit's time, to the second, and an edit or any other way in doesn't.
fn is_untouched(dir: &Path) -> bool {
    let is_real = |path: &Path| path.symlink_metadata().is_ok_and(|m| m.is_dir());
    if !is_real(dir) || !dir.join("SKILL.md").is_file() {
        return false;
    }
    let mut commit = None;
    let mut folders = vec![dir.to_path_buf()];
    while let Some(folder) = folders.pop() {
        let Ok(entries) = std::fs::read_dir(&folder) else {
            return false;
        };
        for entry in entries.flatten().filter(|e| e.file_name() != ".DS_Store") {
            let Ok(meta) = entry.metadata() else {
                return false;
            };
            if meta.is_dir() {
                folders.push(entry.path());
            } else if !meta.is_file()
                || meta.mtime_nsec() != 0
                || *commit.get_or_insert(meta.mtime()) != meta.mtime()
            {
                return false;
            }
        }
    }
    true
}

/// Whether a file of the skill in `tree` is missing from `dir` or another there.
fn is_behind(dir: &Path, tree: &Value) -> Result<bool, String> {
    let text = |entry: &Value, key: &str| Some(entry.get(key)?.as_str()?.to_string());
    let files: Vec<(String, String)> = tree
        .get("tree")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter(|entry| text(entry, "type").as_deref() == Some("blob"))
        .filter_map(|entry| {
            let path = text(entry, "path")?.strip_prefix(FOLDER)?.to_string();
            Some((path, text(entry, "sha")?))
        })
        .collect();
    let whole = tree.get("truncated").and_then(Value::as_bool) != Some(true);
    if !whole || !files.iter().any(|(path, _)| path == "SKILL.md") {
        return Err("GitHub didn't list the whole skill".into());
    }
    Ok(files.iter().any(|(path, hash)| {
        !std::fs::read(dir.join(path)).is_ok_and(|bytes| blob_hash(&bytes) == *hash)
    }))
}

/// The name git gives a file's contents.
fn blob_hash(bytes: &[u8]) -> String {
    let mut hash = Sha1::new();
    hash.update(format!("blob {}\0", bytes.len()));
    hash.update(bytes);
    hex::encode(hash.finalize())
}

/// Whether a video is being made: one lpm follows, or a run from anywhere else.
fn is_used(app: &AppHandle) -> bool {
    videos_making(app.clone())
        .iter()
        .any(|video| video.stage == Stage::Making)
        || crate::osproc::command("/usr/bin/pgrep")
            .args(["-f", "explaincast/scripts/"])
            .output()
            .is_ok_and(|out| out.status.success())
}

/// Puts the skill `tree` lists in the place of `copy`, whole or not at all.
fn replace(
    copy: &Path,
    tree: &Value,
    download: impl FnOnce(&Path) -> Result<(), String>,
) -> Result<(), String> {
    // On the same disk, but out of the skills folder, whose folders agents read.
    let beside = copy
        .parent()
        .and_then(Path::parent)
        .ok_or("no folder to download it to")?;
    let staging = tempfile::Builder::new()
        .prefix(".lpm-explaincast-")
        .tempdir_in(beside)
        .map_err(|e| e.to_string())?;
    let (new, old) = (staging.path().join("new"), staging.path().join("old"));
    download(&new)?;
    if is_behind(&new, tree)? {
        return Err("the download isn't the version GitHub lists".into());
    }
    if !is_untouched(copy) {
        return Err("the copy was changed in the meantime".into());
    }
    std::fs::rename(copy, &old).map_err(|e| e.to_string())?;
    std::fs::rename(&new, copy).map_err(|e| {
        let _ = std::fs::rename(&old, copy);
        e.to_string()
    })
}

#[cfg(test)]
#[path = "explaincast_update_tests.rs"]
mod tests;
