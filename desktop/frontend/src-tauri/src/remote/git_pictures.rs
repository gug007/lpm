//! A changed picture for the phone's review, before or after: a `fileChunk`
//! whose `git` says which review it's from and which of the two versions it
//! wants, rather than the file on disk.
use crate::git::{review_revs, FileDiffRequest};
use crate::gitimages::{version, Side, Version};
use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::hash::{Hash, Hasher};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

/// A `fileChunk` may carry `git`.
pub const FEATURE: &str = "gitPictures";

const MAX_BYTES: u64 = 10 * 1024 * 1024;
/// How long a picture that takes more than one piece stays in memory for the rest.
const KEPT_FOR: Duration = Duration::from_secs(60);
/// How long the commits a pull request compares are taken to be the same.
const PULL_KNOWN_FOR: Duration = Duration::from_secs(120);

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum From {
    Working,
    Turn,
    Branch,
    Commit,
    Pr,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Ask {
    from: From,
    side: Side,
    status: Option<String>,
    old_path: Option<String>,
    base: Option<String>,
    head: Option<String>,
    commit: Option<String>,
    number: Option<u64>,
}

#[derive(Debug)]
struct Picture {
    bytes: Vec<u8>,
    stamp: u64,
}

type Revs = Option<(String, String)>;

pub(super) fn chunk_reply(
    project: &str,
    path: &str,
    git: &Value,
    offset: u64,
    length: u64,
    req_id: Value,
) -> Value {
    let mut reply = match crate::config::project_root(project) {
        Ok((root, _)) => piece(&root, path, git, offset, length),
        Err(error) => failed(false, &error),
    };
    if !req_id.is_null() {
        reply["reqId"] = req_id;
    }
    reply
}

fn failed(missing: bool, error: &str) -> Value {
    json!({ "t": "fileChunk", "ok": false, "missing": missing, "error": error })
}

fn piece(root: &str, path: &str, git: &Value, offset: u64, length: u64) -> Value {
    let key = format!("{root}\n{path}\n{git}");
    let held = (offset > 0).then(|| kept().lock().unwrap().get(&key).cloned());
    let read = match held.flatten() {
        Some(held) => Ok(Some(held)),
        None => read(root, path, git).and_then(picture),
    };
    match read {
        Ok(Some(picture)) => {
            let bytes = &picture.bytes;
            let from = (offset.min(bytes.len() as u64)) as usize;
            let want = length.min(crate::phonefile::MAX_CHUNK) as usize;
            let to = from.saturating_add(want).min(bytes.len());
            if offset == 0 && to < bytes.len() {
                keep(key, picture.clone());
            }
            json!({
                "t": "fileChunk",
                "ok": true,
                "path": path,
                "projectPath": path,
                "size": bytes.len(),
                "mtime": picture.stamp,
                "offset": offset,
                "data": B64.encode(&bytes[from..to]),
            })
        }
        Ok(None) => failed(true, "There's no such version of this picture."),
        Err(error) => failed(false, &error),
    }
}

fn picture(version: Version) -> Result<Option<Arc<Picture>>, String> {
    match version {
        Version::Picture(bytes) => Ok(Some(Arc::new(Picture {
            stamp: stamp(&bytes),
            bytes,
        }))),
        Version::Absent => Ok(None),
        Version::TooLarge(size) => Err(format!(
            "Too large to show here ({} MB)",
            size.div_ceil(1024 * 1024)
        )),
        Version::NotDownloaded => Err("Kept in Git LFS, and not downloaded".into()),
    }
}

fn read(root: &str, path: &str, git: &Value) -> Result<Version, String> {
    let ask = Ask::deserialize(git).map_err(|_| "Which version of the picture?".to_string())?;
    let mut file = FileDiffRequest {
        path: path.to_string(),
        status: ask.status,
        old_path: ask.old_path,
    };
    let revs = match ask.from {
        From::Working => None,
        From::Turn => Some((saved(ask.base)?, saved(ask.head)?)),
        From::Branch => {
            let base = crate::git_branch_base::git_branch_base(root.to_string())
                .ok_or("This branch has nothing to compare with.")?;
            review_revs(root, "base", base.rev, None)?
        }
        From::Commit => commit_revs(ask.commit.as_deref().unwrap_or_default())?,
        From::Pr => {
            let place = crate::gitpaths::Place::of(root);
            file.path = place.from_top(&file.path);
            file.old_path = file.old_path.map(|old| place.from_top(&old));
            Some(pull_revs(root, ask.number.ok_or("Which pull request?")?)?)
        }
    };
    version(root, &file, ask.side, revs, MAX_BYTES)
}

/// One of the copies saved around a turn, as `gitTurnFiles` names it.
fn saved(copy: Option<String>) -> Result<String, String> {
    copy.filter(|name| crate::gitbringapply::is_object_id(name))
        .ok_or_else(|| "Ask for the last turn again.".into())
}

fn commit_revs(hash: &str) -> Result<Revs, String> {
    if !crate::git_mentions::is_commit_hash(hash) {
        return Err("Which commit?".into());
    }
    Ok(Some((format!("{hash}^"), hash.to_string())))
}

/// The commits pull request `number` compares. Both of its pictures ask at once,
/// so the second waits for the first's answer.
fn pull_revs(root: &str, number: u64) -> Result<(String, String), String> {
    type Known = HashMap<(String, u64), (Instant, (String, String))>;
    static KNOWN: OnceLock<Mutex<Known>> = OnceLock::new();
    let mut known = KNOWN.get_or_init(Default::default).lock().unwrap();
    known.retain(|_, (at, _)| at.elapsed() < PULL_KNOWN_FOR);
    let key = (root.to_string(), number);
    if let Some((_, revs)) = known.get(&key) {
        return Ok(revs.clone());
    }
    let revs = crate::pull_request_changes::revs(root, number)?;
    known.insert(key, (Instant::now(), revs.clone()));
    Ok(revs)
}

/// Pictures too big for one piece, so the next pieces are of the same bytes.
fn kept() -> &'static Mutex<HashMap<String, Arc<Picture>>> {
    static KEPT: OnceLock<Mutex<HashMap<String, Arc<Picture>>>> = OnceLock::new();
    KEPT.get_or_init(Default::default)
}

fn keep(key: String, picture: Arc<Picture>) {
    kept().lock().unwrap().insert(key.clone(), picture.clone());
    std::thread::spawn(move || {
        std::thread::sleep(KEPT_FOR);
        let mut kept = kept().lock().unwrap();
        if kept.get(&key).is_some_and(|now| Arc::ptr_eq(now, &picture)) {
            kept.remove(&key);
        }
    });
}

/// Stands in for a modification time, which a version in git has none of: the
/// same for the same picture. 53 bits, as a phone may read it as a double.
fn stamp(bytes: &[u8]) -> u64 {
    let mut hasher = std::hash::DefaultHasher::new();
    bytes.hash(&mut hasher);
    hasher.finish() >> 11
}

#[cfg(test)]
#[path = "git_pictures_tests.rs"]
mod tests;
