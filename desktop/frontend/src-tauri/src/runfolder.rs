//! The folder here a paired computer's code lands in for `lpm exec --on …
//! --with-changes` (peer/agentwork.rs). It is lpm's own, one per computer and
//! repository, so nothing the user has here is touched. It stays between runs,
//! and what git ignores in it is left alone, so installed packages are kept and
//! builds pick up where the last one stopped.
use crate::git::git_out;
use crate::gitbringapply as ga;
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, SystemTime};

/// The state the last run landed, which the next one starts from.
const LANDED: &str = "refs/lpm/run";
/// The code went with the connection it was sent on.
pub(crate) const CODE_GONE: &str = "the code that was sent is gone. Run it again";

/// Beside each folder, touched whenever it is used.
const USED: &str = "used";
/// Beside a folder made anew, until a run there did what it was asked and its
/// size is known (runroom.rs).
const UNMEASURED: &str = "unmeasured";
/// A run can wait for its turn, or be between two commands, for this long.
pub(crate) const JUST_USED: Duration = Duration::from_secs(60 * 60);
const KEEP_UNUSED: Duration = Duration::from_secs(30 * 24 * 60 * 60);
const ID_LEN: usize = 12;
/// What a folder's name starts with while it's being made, and while it's being
/// deleted.
const FRESH: &str = "new-";
const GOING: &str = "gone-";
const NAME_MAX: usize = 64;
const HAVES_MAX: usize = 512;

/// A working state: its commit, and one on top holding what wasn't committed.
#[derive(Clone, Debug)]
pub(crate) struct Sent {
    pub(crate) head: String,
    pub(crate) snapshot: Option<String>,
}

impl Sent {
    pub(crate) fn target(&self) -> &str {
        self.snapshot.as_deref().unwrap_or(&self.head)
    }
}

pub(crate) fn base() -> Result<PathBuf, String> {
    if crate::config::own_data_dir() {
        return Ok(crate::config::lpm_dir().join("runs"));
    }
    let cache = dirs::cache_dir().ok_or("there is no cache folder on the other computer")?;
    Ok(cache.join("lpm").join("runs"))
}

fn folder_name(name: &str) -> String {
    let safe: String = name
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || "-_.".contains(c) {
                c
            } else {
                '-'
            }
        })
        .take(NAME_MAX)
        .collect();
    let safe = safe.trim_matches(['-', '.']);
    if safe.is_empty() { "project" } else { safe }.to_string()
}

/// Where `device`'s `repo` goes. The last part is the project's own name, which
/// some tools name what they make after.
pub(crate) fn locate(base: &Path, device: &str, repo: &str, name: &str) -> PathBuf {
    let key = hex::encode(Sha256::digest(format!("{device}\0{repo}")));
    base.join(&key[..ID_LEN]).join(folder_name(name))
}

fn touch(folder: &Path) {
    if let Some(parent) = folder.parent() {
        let _ = std::fs::write(parent.join(USED), "");
    }
}

/// When a run last used `place`, one computer's folder for a repository.
pub(crate) fn used(place: &Path) -> Option<SystemTime> {
    crate::claude_dirs::modified(&place.join(USED))
}

/// Whether a run's code has been in `folder`, so its builds pick up from there.
pub(crate) fn has_landed(folder: &Path) -> bool {
    let root = folder.to_string_lossy();
    folder.join(".git").is_dir()
        && git_out(&root, &["rev-parse", "--verify", "--quiet", LANDED]).is_ok()
}

/// Whether the size of `place` is still to be measured. Said once.
pub(crate) fn take_unmeasured(place: &Path) -> bool {
    std::fs::remove_file(place.join(UNMEASURED)).is_ok()
}

/// The folder `id` names in `base`, one computer's for a repository, with the
/// project's name.
pub(crate) fn find(base: &Path, id: &str) -> Option<(PathBuf, String)> {
    let place = base.join(id);
    let is_id = id.len() == ID_LEN && id.chars().all(|c| c.is_ascii_hexdigit());
    if !is_id || !std::fs::symlink_metadata(&place).ok()?.is_dir() {
        return None;
    }
    let name = std::fs::read_dir(&place)
        .ok()?
        .flatten()
        .filter(|entry| entry.file_type().is_ok_and(|t| t.is_dir()))
        .filter_map(|entry| entry.file_name().into_string().ok())
        .find(|name| !name.starts_with(FRESH))?;
    Some((place, name))
}

/// The id of each folder in `base`, with the project's name.
pub(crate) fn all(base: &Path) -> Vec<(String, String)> {
    std::fs::read_dir(base)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| {
            let id = entry.file_name().into_string().ok()?;
            let (_, name) = find(base, &id)?;
            Some((id, name))
        })
        .collect()
}

/// Delete `place`, and what an earlier delete that was cut short left behind.
pub(crate) fn remove(base: &Path, place: &Path) -> Result<(), String> {
    set_aside(base, place)?;
    sweep(base)
}

/// Out of the way before it's deleted, so a run that starts meanwhile makes a
/// folder of its own instead of landing in half of this one.
pub(crate) fn set_aside(base: &Path, place: &Path) -> Result<(), String> {
    let going = base.join(format!("{GOING}{}", uuid::Uuid::new_v4()));
    std::fs::rename(place, going).map_err(|e| format!("{}: {e}", place.display()))
}

pub(crate) fn sweep(base: &Path) -> Result<(), String> {
    for entry in std::fs::read_dir(base).into_iter().flatten().flatten() {
        if entry.file_name().to_string_lossy().starts_with(GOING) {
            crate::config::remove_folder(&entry.path())?;
        }
    }
    Ok(())
}

/// Remove the folders no run has used in [`KEEP_UNUSED`].
pub(crate) fn reap(base: &Path) {
    let now = SystemTime::now();
    for entry in std::fs::read_dir(base).into_iter().flatten().flatten() {
        let stale = used(&entry.path())
            .and_then(|at| now.duration_since(at).ok())
            .is_some_and(|age| age > KEEP_UNUSED);
        if stale {
            let _ = set_aside(base, &entry.path());
        }
    }
    let _ = sweep(base);
}

/// Make `folder` a repository if it isn't one yet, starting from `like`, a
/// project here of the same repository, so only what that one lacks has to be
/// sent.
pub(crate) fn prepare(
    folder: &Path,
    origin: Option<&str>,
    like: impl FnOnce() -> Option<PathBuf>,
) -> Result<(), String> {
    static MAKING: Mutex<()> = Mutex::new(());
    let _one = MAKING.lock().unwrap_or_else(|e| e.into_inner());
    if !folder.join(".git").is_dir() {
        let parent = folder.parent().ok_or("that folder has no place to go")?;
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        let fresh = parent.join(format!("{FRESH}{}", uuid::Uuid::new_v4()));
        let made = make(&fresh, origin, like()).and_then(|_| {
            let _ = std::fs::remove_dir_all(folder);
            std::fs::rename(&fresh, folder).map_err(|e| e.to_string())
        });
        if let Err(e) = made {
            let _ = std::fs::remove_dir_all(&fresh);
            return Err(format!("couldn't make a folder for the code there: {e}"));
        }
        let _ = std::fs::write(parent.join(UNMEASURED), "");
    }
    touch(folder);
    Ok(())
}

fn make(fresh: &Path, origin: Option<&str>, like: Option<PathBuf>) -> Result<(), String> {
    let root = fresh.to_string_lossy().into_owned();
    if like.is_none_or(|like| clone(&like, &root).is_err()) {
        let _ = std::fs::remove_dir_all(fresh);
        std::fs::create_dir_all(fresh).map_err(|e| e.to_string())?;
        git_out(&root, &["init", "-q"])?;
    }
    // A clone's origin is the project it came from; a push from a run must
    // never land there.
    let _ = git_out(&root, &["remote", "remove", "origin"]);
    if let Some(url) = origin.filter(|u| !u.starts_with('-')) {
        let _ = git_out(&root, &["remote", "add", "origin", url]);
    }
    Ok(())
}

/// A local clone links the objects rather than copying them. The project's own
/// remote branches come along, since most of what is sent builds on those.
fn clone(like: &Path, fresh: &str) -> Result<(), String> {
    let like = like.to_string_lossy();
    git_out(&like, &["clone", "-q", "--no-checkout", "--", &like, fresh])?;
    git_out(
        fresh,
        &[
            "fetch",
            "-q",
            "--",
            &like,
            "+refs/remotes/*:refs/lpm/like/*",
        ],
    )?;
    git_out(
        fresh,
        &[
            "fetch",
            "-q",
            "--",
            &like,
            "+refs/heads/*:refs/lpm/like/heads/*",
        ],
    )
    .map(|_| ())
}

/// The commits here a sender can build on, the last run's first: that one is
/// usually all but the same code.
pub(crate) fn haves(root: &str) -> Vec<String> {
    let mut ids: Vec<String> = [LANDED, "HEAD"]
        .iter()
        .filter_map(|rev| git_out(root, &["rev-parse", "--verify", "--quiet", rev]).ok())
        .collect();
    ids.extend(ga::have_list(root));
    ga::dedup_cap(ids, HAVES_MAX)
}

/// Make `root` hold exactly what was sent, with what wasn't committed there
/// uncommitted here too. Only files that differ from the last run are written,
/// so a build tool sees just those as changed.
pub(crate) fn land(root: &str, pack: Option<&Path>, sent: &Sent) -> Result<(), String> {
    let target = sent.target();
    if !ga::is_object_id(&sent.head) || !ga::is_object_id(target) {
        return Err("the other computer sent an unusable change id".into());
    }
    if !ga::has_object(root, target) {
        ga::index_pack(root, pack.ok_or("the code didn't arrive")?)?;
    }
    // Runs take turns, so a lock still here was left by a git that was stopped.
    let _ = std::fs::remove_file(Path::new(root).join(".git").join("index.lock"));
    if git_out(root, &["rev-parse", "--verify", "--quiet", LANDED]).is_ok() {
        git_out(root, &["reset", "-q", "--mixed", LANDED])?;
        let _ = git_out(root, &["update-index", "-q", "--refresh"]);
    }
    git_out(root, &["checkout", "-q", "--force", "--detach", target])?;
    git_out(root, &["clean", "-q", "-f", "-d"])?;
    git_out(root, &["update-ref", LANDED, target])?;
    if sent.snapshot.is_some() {
        git_out(root, &["reset", "-q", "--mixed", &sent.head])?;
    }
    touch(Path::new(root));
    Ok(())
}

/// The files in `root` that no longer read as they do in `commit`, new ones and
/// deleted ones included; what git ignores is left out.
pub(crate) fn changed_since(root: &str, commit: &str) -> Result<Vec<String>, String> {
    let now = crate::gitworkstate::quick_state_tree(root, commit)?;
    let names = git_out(
        root,
        &[
            "diff-tree",
            "-r",
            "-z",
            "--no-renames",
            "--name-only",
            commit,
            &now,
        ],
    )?;
    Ok(split_names(&names))
}

pub(crate) fn split_names(listed: &str) -> Vec<String> {
    listed
        .split('\0')
        .filter(|n| !n.is_empty())
        .map(str::to_string)
        .collect()
}

#[cfg(test)]
#[path = "runfolder_tests.rs"]
mod tests;
