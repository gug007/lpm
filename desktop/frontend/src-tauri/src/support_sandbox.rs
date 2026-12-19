// The copy of lpm's own source a support chat's agent works in. lpm's source at
// the version this app runs is downloaded once into a shared cache, then each
// chat gets its own checkout of it on a fresh branch, so one chat's fix never
// shows up in the next and the user's projects are never touched.
use crate::clonerun;
use crate::rt::AppHandle;
use serde::Serialize;
use std::collections::HashSet;
use std::path::{Path, PathBuf};

pub(crate) const SOURCE_REPO: &str = "gug007/lpm";
const SOURCE_URL: &str = "https://github.com/gug007/lpm.git";
/// Where a chat's checkout started, which its fix is measured from.
pub(crate) const BASE_REF: &str = "refs/lpm/support-base";
const DEFAULT_BRANCH: &str = "main";
pub(crate) const KEEP_CHATS: std::time::Duration =
    std::time::Duration::from_secs(30 * 24 * 60 * 60);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportSandbox {
    pub path: String,
    /// What it was checked out at: the release tag, or main for a dev build.
    pub source_ref: String,
    pub branch: String,
}

pub(crate) fn support_dir() -> PathBuf {
    crate::config::lpm_dir().join("support")
}

fn chats_dir() -> PathBuf {
    support_dir().join("chats")
}

pub(crate) fn attachments_dir() -> PathBuf {
    support_dir().join("attachments")
}

/// Chat `id`'s copy of lpm's source, once it has one.
pub(crate) fn chat_dir(id: &str) -> Result<PathBuf, String> {
    let dir = chats_dir().join(id);
    if !valid_chat_id(id) || !dir.join(".git").is_dir() {
        return Err("This support chat has no copy of lpm's source.".into());
    }
    Ok(dir)
}

/// The release tag of `version`, or main when the app wasn't built from a
/// release ("dev", "0.0.0").
fn source_ref(version: &str) -> String {
    let v = version.trim().trim_start_matches('v');
    let released = !v.is_empty()
        && v != "0.0.0"
        && v.split('.').count() == 3
        && v.split('.')
            .all(|part| !part.is_empty() && part.chars().all(|c| c.is_ascii_digit()));
    if released {
        format!("v{v}")
    } else {
        DEFAULT_BRANCH.to_string()
    }
}

/// A chat id safe to use as a folder and branch name.
fn valid_chat_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 64 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

pub(crate) fn git(cwd: &Path, args: &[&str]) -> Result<String, String> {
    crate::git::git_out(&cwd.to_string_lossy(), args)
}

fn full_ref(reference: &str) -> String {
    if reference == DEFAULT_BRANCH {
        format!("refs/heads/{DEFAULT_BRANCH}")
    } else {
        format!("refs/tags/{reference}")
    }
}

fn owned(args: &[&str]) -> Vec<String> {
    args.iter().map(|s| s.to_string()).collect()
}

/// Make sure the cache holds `reference`, downloading only what it lacks: a
/// release tag never moves, so once cached it's never fetched again. The cache
/// is bare, so a newer main lands on its own main, where a chat's clone of the
/// cache finds it.
fn fill_cache(
    app: &AppHandle,
    clone_id: &str,
    cache: &Path,
    reference: &str,
) -> Result<(), String> {
    let cache_s = cache.to_string_lossy();
    if cache.join("HEAD").is_file() {
        if reference != DEFAULT_BRANCH && cached_commit(cache, reference).is_ok() {
            return Ok(());
        }
        let full = full_ref(reference);
        let wanted = format!("+{full}:{full}");
        let argv = owned(&[
            "-C",
            &cache_s,
            "fetch",
            "--progress",
            "--depth",
            "1",
            "origin",
            &wanted,
        ]);
        return clonerun::clone_for_app(app, Some(clone_id), &argv).map_err(|f| f.message());
    }
    if let Some(parent) = cache.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("could not create {}: {e}", parent.display()))?;
    }
    let argv = owned(&[
        "clone",
        "--bare",
        "--progress",
        "--depth",
        "1",
        "--branch",
        reference,
        "--",
        SOURCE_URL,
        &cache_s,
    ]);
    clonerun::clone_for_app(app, Some(clone_id), &argv).map_err(|failure| {
        clonerun::remove_partial(cache);
        failure.message()
    })
}

/// The commit `reference` names in the cache.
fn cached_commit(cache: &Path, reference: &str) -> Result<String, String> {
    let name = format!("{}^{{commit}}", full_ref(reference));
    git(cache, &["rev-parse", "--verify", "--quiet", &name])
}

/// The checkout for chat `chat_id`, made on its first call and found again on
/// later ones. The download reports progress as clone `clone_id`.
#[tauri::command(async)]
pub fn prepare_support_sandbox(
    app: AppHandle,
    chat_id: String,
    version: String,
    clone_id: String,
) -> Result<SupportSandbox, String> {
    if !valid_chat_id(&chat_id) {
        return Err("invalid support chat id".into());
    }
    let reference = source_ref(&version);
    let branch = format!("support/{}", &chat_id[..chat_id.len().min(8)]);
    let chats = chats_dir();
    let dest = chats.join(&chat_id);
    if dest.join(".git").is_dir() {
        return Ok(SupportSandbox {
            path: dest.to_string_lossy().into_owned(),
            source_ref: reference,
            branch,
        });
    }

    let cache = support_dir().join("source.git");
    fill_cache(&app, &clone_id, &cache, &reference)?;
    let commit = cached_commit(&cache, &reference)
        .map_err(|_| format!("lpm's source has no {reference} to start from."))?;

    std::fs::create_dir_all(&chats)
        .map_err(|e| format!("could not create {}: {e}", chats.display()))?;
    let dest_s = dest.to_string_lossy().into_owned();
    let made = git(
        &chats,
        &[
            "clone",
            "--quiet",
            "--no-checkout",
            "--",
            &cache.to_string_lossy(),
            &dest_s,
        ],
    )
    .and_then(|_| git(&dest, &["checkout", "--quiet", "-b", &branch, &commit]))
    .and_then(|_| git(&dest, &["update-ref", BASE_REF, &commit]))
    .and_then(|_| git(&dest, &["remote", "set-url", "origin", SOURCE_URL]));
    if let Err(e) = made {
        clonerun::remove_partial(&dest);
        return Err(format!("Could not set up lpm's source: {e}"));
    }
    let keep = HashSet::from([chat_id]);
    std::thread::spawn(move || {
        crate::todos_images::sweep_in(&chats, &keep, KEEP_CHATS);
        crate::todos_images::sweep_in(&attachments_dir(), &HashSet::new(), KEEP_CHATS);
    });
    Ok(SupportSandbox {
        path: dest_s,
        source_ref: reference,
        branch,
    })
}

#[cfg(test)]
#[path = "support_sandbox_tests.rs"]
mod tests;
