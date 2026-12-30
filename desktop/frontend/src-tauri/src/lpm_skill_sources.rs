// Where a global skill lpm didn't make came from: skills.sh's lock file names the
// repository it installed one from, and a skill linked in from a clone has that
// clone's remote. Each source says when it has a newer version: GitHub keeps a hash
// of every folder, which skills.sh saved at install time, and git counts the commits
// upstream that touch the skill's folder.
use crate::lpm_commands::{LocalFs, Snapshot};
use serde::{Deserialize, Serialize};
use sha1::{Digest, Sha1};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

const LOCK_FILE: &str = ".skill-lock.json";
/// The first lock version that saves each folder's hash; skills.sh reads an older
/// one as empty.
const LOCK_WITH_HASHES: u32 = 3;

#[derive(Serialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum SourceKind {
    /// Installed by `npx skills add`.
    Skills,
    /// Linked in from a git clone.
    Git,
}

#[derive(Deserialize, Default)]
struct Lock {
    #[serde(default)]
    version: u32,
    #[serde(default)]
    skills: BTreeMap<String, LockEntry>,
}

#[derive(Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct LockEntry {
    #[serde(default)]
    pub source: String,
    #[serde(default)]
    pub source_type: String,
    #[serde(default, rename = "ref")]
    pub git_ref: Option<String>,
    #[serde(default)]
    pub skill_path: Option<String>,
    #[serde(default)]
    pub skill_folder_hash: String,
}

impl LockEntry {
    /// GitHub, the one host whose folder hashes skills.sh saves.
    pub(crate) fn on_github(&self) -> bool {
        self.source_type == "github"
            && is_owner_repo(&self.source)
            && !self.skill_folder_hash.is_empty()
    }

    /// The skill's folder in its repository, "" for one at the top.
    pub(crate) fn folder(&self) -> String {
        let mut path = self
            .skill_path
            .as_deref()
            .unwrap_or_default()
            .replace('\\', "/");
        if path.to_lowercase().ends_with("skill.md") {
            path.truncate(path.len() - "skill.md".len());
        }
        path.trim_matches('/').to_string()
    }
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) enum Origin {
    Skills(LockEntry),
    /// The clone's top folder and the skill's folder inside it, with `/`.
    Git {
        top: PathBuf,
        rel: String,
    },
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Found {
    pub name: String,
    pub origin: Origin,
}

impl Found {
    pub(crate) fn kind(&self) -> SourceKind {
        match self.origin {
            Origin::Skills(_) => SourceKind::Skills,
            Origin::Git { .. } => SourceKind::Git,
        }
    }

    /// What the list shows under the name: the repository skills.sh installed it
    /// from, or the clone's folder.
    pub(crate) fn label(&self) -> String {
        match &self.origin {
            Origin::Skills(entry) => entry.source.clone(),
            Origin::Git { top, .. } => home_relative(top),
        }
    }
}

fn is_owner_repo(source: &str) -> bool {
    let ok = |part: &str| {
        !part.is_empty()
            && part
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
    };
    matches!(source.split_once('/'), Some((owner, repo)) if ok(owner) && ok(repo) && repo != "." && repo != "..")
}

/// The clone's folder is canonical, so it is measured against the canonical home.
fn home_relative(path: &Path) -> String {
    let path = path.to_string_lossy();
    match dirs::home_dir().and_then(|h| std::fs::canonicalize(h).ok()) {
        Some(home) => {
            crate::config::collapse_home_in(&path, &home.to_string_lossy(), cfg!(windows))
        }
        None => path.into_owned(),
    }
}

/// skills.sh's global lock: `$XDG_STATE_HOME/skills` when that is set, else
/// `~/.agents`. An app started from the Dock doesn't have the shell's variables,
/// so the login shell is asked once.
fn lock_path() -> PathBuf {
    static STATE_HOME: std::sync::OnceLock<Option<String>> = std::sync::OnceLock::new();
    let state = STATE_HOME.get_or_init(|| {
        std::env::var("XDG_STATE_HOME")
            .ok()
            .or_else(|| crate::login_env::exported("XDG_STATE_HOME"))
            .filter(|v| !v.trim().is_empty())
    });
    match state {
        Some(dir) => Path::new(dir).join("skills").join(LOCK_FILE),
        None => dirs::home_dir()
            .unwrap_or_default()
            .join(".agents")
            .join(LOCK_FILE),
    }
}

fn parse_lock(text: &str) -> BTreeMap<String, LockEntry> {
    match serde_json::from_str::<Lock>(text) {
        Ok(lock) if lock.version >= LOCK_WITH_HASHES => lock.skills,
        _ => BTreeMap::new(),
    }
}

fn read_lock() -> BTreeMap<String, LockEntry> {
    std::fs::read_to_string(lock_path())
        .map(|t| parse_lock(&t))
        .unwrap_or_default()
}

/// The clone a folder sits in and the folder's place inside it.
fn clone_of(dir: &Path) -> Option<(PathBuf, String)> {
    let top =
        crate::git::git_out(&dir.to_string_lossy(), &["rev-parse", "--show-toplevel"]).ok()?;
    let top = std::fs::canonicalize(top.trim()).ok()?;
    let rel = dir
        .strip_prefix(&top)
        .ok()?
        .to_string_lossy()
        .replace('\\', "/");
    Some((top, rel))
}

/// The source of every other skill in the global list that has one lpm can update
/// from.
pub(crate) fn found(fs: &LocalFs, snap: &Snapshot) -> Vec<Found> {
    let lock = read_lock();
    snap.listed_others
        .iter()
        .filter_map(|other| {
            Some(Found {
                name: other.name.clone(),
                origin: origin_in(fs, &lock, &other.name)?,
            })
        })
        .collect()
}

/// The source of that one alone.
pub(crate) fn origin_of(fs: &LocalFs, snap: &Snapshot, name: &str) -> Option<Origin> {
    snap.listed_others.iter().find(|other| other.name == name)?;
    origin_in(fs, &read_lock(), name)
}

fn origin_in(fs: &LocalFs, lock: &BTreeMap<String, LockEntry>, name: &str) -> Option<Origin> {
    match (lock.get(name), fs.real_dir(name)?) {
        (Some(entry), (_, false)) => Some(Origin::Skills(entry.clone())),
        (_, (dir, true)) => {
            let (top, rel) = clone_of(&dir)?;
            Some(Origin::Git { top, rel })
        }
        _ => None,
    }
}

/// The hash GitHub gives a repository's folder, from its whole tree: the top's own
/// for "".
pub(crate) fn folder_hash(tree: &serde_json::Value, folder: &str) -> Option<String> {
    if folder.is_empty() {
        return tree.get("sha")?.as_str().map(str::to_string);
    }
    tree.get("tree")?
        .as_array()?
        .iter()
        .find(|e| {
            e.get("type").and_then(|t| t.as_str()) == Some("tree")
                && e.get("path").and_then(|p| p.as_str()) == Some(folder)
        })
        .and_then(|e| e.get("sha")?.as_str().map(str::to_string))
}

/// The files under `folder` in a whole tree from GitHub, by their place in it, each
/// with its hash; all of them for "".
pub(crate) fn files_in(tree: &serde_json::Value, folder: &str) -> BTreeMap<String, String> {
    let text = |e: &serde_json::Value, key: &str| Some(e.get(key)?.as_str()?.to_string());
    let entries = tree.get("tree").and_then(|t| t.as_array());
    entries
        .into_iter()
        .flatten()
        .filter(|e| e.get("type").and_then(|t| t.as_str()) == Some("blob"))
        .filter_map(|e| {
            let path = text(e, "path")?;
            let rel = if folder.is_empty() {
                path
            } else {
                path.strip_prefix(folder)?.strip_prefix('/')?.to_string()
            };
            Some((rel, text(e, "sha")?))
        })
        .collect()
}

/// The name git gives a file's contents.
pub(crate) fn blob_hash(bytes: &[u8]) -> String {
    let mut hash = Sha1::new();
    hash.update(format!("blob {}\0", bytes.len()));
    hash.update(bytes);
    hex::encode(hash.finalize())
}

pub(crate) fn github_client() -> Result<&'static reqwest::blocking::Client, String> {
    static CLIENT: std::sync::OnceLock<Option<reqwest::blocking::Client>> =
        std::sync::OnceLock::new();
    CLIENT
        .get_or_init(|| {
            reqwest::blocking::Client::builder()
                .timeout(std::time::Duration::from_secs(20))
                .user_agent("lpm")
                .build()
                .ok()
        })
        .as_ref()
        .ok_or_else(|| "GitHub couldn't be reached.".to_string())
}

/// GitHub's answer to `path`, None when it has no such thing. Asked without
/// credentials, so GitHub's hourly limit for anyone applies.
fn ask_github(path: &str, accept: &str) -> Result<Option<reqwest::blocking::Response>, String> {
    let response = github_client()?
        .get(format!("https://api.github.com/repos/{path}"))
        .header("Accept", accept)
        .send()
        .map_err(|_| "GitHub couldn't be reached.".to_string())?;
    match response.status().as_u16() {
        200 => Ok(Some(response)),
        403 | 429 => {
            Err("GitHub's limit for checks is used up for now. lpm tries again later.".into())
        }
        _ => Ok(None),
    }
}

/// A file's bytes, by the hash a tree gives it.
pub(crate) fn github_blob(source: &str, sha: &str) -> Result<Vec<u8>, String> {
    let path = format!("{source}/git/blobs/{}", urlencoding::encode(sha));
    ask_github(&path, "application/vnd.github.raw+json")?
        .ok_or("GitHub couldn't send the new version.")?
        .bytes()
        .map(|bytes| bytes.to_vec())
        .map_err(|_| "GitHub couldn't be reached.".to_string())
}

/// The repository's whole tree at `git_ref`, or at its default branch. A folder's
/// hash is a ref too, and gives that folder alone.
pub(crate) fn github_tree(
    source: &str,
    git_ref: Option<&str>,
) -> Result<serde_json::Value, String> {
    if !is_owner_repo(source) {
        return Err(format!("{source} isn't a GitHub repository."));
    }
    let refs = git_ref.map_or(vec!["HEAD", "main", "master"], |r| vec![r]);
    for git_ref in refs {
        let path = format!(
            "{source}/git/trees/{}?recursive=1",
            urlencoding::encode(git_ref)
        );
        if let Some(response) = ask_github(&path, "application/vnd.github+json")? {
            return response.json().map_err(|e| e.to_string());
        }
    }
    Err(format!("GitHub has no {source} that lpm can read."))
}

/// How many commits upstream of the clone's branch touch the skill's folder.
pub(crate) fn commits_behind(top: &Path, rel: &str) -> Result<u32, String> {
    let path = if rel.is_empty() { "." } else { rel };
    crate::git::git_out(
        &top.to_string_lossy(),
        &["rev-list", "--count", "HEAD..@{u}", "--", path],
    )
    .map_err(|_| "The clone's branch has no upstream to pull from.".to_string())?
    .trim()
    .parse()
    .map_err(|_| "git didn't say how far behind the clone is.".to_string())
}

#[cfg(test)]
#[path = "lpm_skill_sources_tests.rs"]
mod tests;
