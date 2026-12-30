// What a skill's newer version would change, read from its source without touching
// the skill: SKILL.md as it is here and there, and which of its other files differ.
use crate::gitkept::listed;
use crate::lpm_commands::{current, global_store};
use crate::lpm_commands_cmds::{dispatch, Reply, Request};
use crate::lpm_skill_sources::{self as sources, blob_hash, files_in, LockEntry, Origin};
use crate::rt::AppHandle;
use serde::Serialize;
use std::collections::BTreeMap;
use std::path::{Component, Path};

const SKILL_FILE: &str = "SKILL.md";
const GONE: &str = "Its repository no longer has this skill.";
const UNREACHED: &str =
    "The clone's remote couldn't be reached. This is what it had the last time.";

#[derive(Serialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SkillChanges {
    /// SKILL.md as it is installed.
    pub installed: String,
    /// SKILL.md at its source; None when that couldn't be read.
    pub latest: Option<String>,
    /// The skill's other files that differ, by their place in its folder.
    pub others: Vec<String>,
    /// The skill's folder on its repository's site, or the repository's own page.
    pub url: Option<String>,
    /// Why the source couldn't be read, or read again.
    pub problem: Option<String>,
}

/// The source's SKILL.md and the other files that differ.
type Newer = (String, Vec<String>);

pub(crate) fn changes(name: &str) -> Result<SkillChanges, String> {
    let fs = global_store();
    let origin = sources::origin_of(&fs, &current(&fs)?, name)
        .ok_or_else(|| format!("/{name} has no source lpm can compare it with."))?;
    let (dir, _) = fs
        .real_dir(name)
        .ok_or_else(|| format!("/{name} isn't in this list any more."))?;
    Ok(match &origin {
        Origin::Skills(entry) => from_github(entry, &dir),
        Origin::Git { top, rel } => from_clone(
            &top.to_string_lossy(),
            rel,
            crate::gitorigin::quiet_fetch(&top.to_string_lossy()),
        ),
    })
}

impl SkillChanges {
    /// The lines of SKILL.md that change; None when its source couldn't be read.
    pub(crate) fn diff(&self) -> Result<Option<String>, String> {
        self.latest
            .as_ref()
            .map(|latest| crate::git::text_diff(SKILL_FILE, &self.installed, latest))
            .transpose()
    }
}

/// As the phone shows it: the diff in place of both texts whole.
pub(crate) fn for_phone(changes: &SkillChanges) -> Result<serde_json::Value, String> {
    Ok(serde_json::json!({
        "diff": changes.diff()?,
        "others": changes.others,
        "url": changes.url,
        "problem": changes.problem,
    }))
}

fn text_of(bytes: &[u8]) -> String {
    String::from_utf8_lossy(bytes).replace("\r\n", "\n")
}

fn installed_in(dir: &Path) -> String {
    text_of(&std::fs::read(dir.join(SKILL_FILE)).unwrap_or_default())
}

fn is_skill_file(rel: &str) -> bool {
    rel.eq_ignore_ascii_case(SKILL_FILE)
}

fn from_github(entry: &LockEntry, dir: &Path) -> SkillChanges {
    let installed = installed_in(dir);
    match newer_on_github(entry, dir) {
        Ok((latest, others)) => SkillChanges {
            installed,
            latest: Some(latest),
            others,
            url: github_page(entry, true),
            problem: None,
        },
        Err(why) => SkillChanges {
            installed,
            url: github_page(entry, false),
            problem: Some(why),
            ..SkillChanges::default()
        },
    }
}

fn newer_on_github(entry: &LockEntry, dir: &Path) -> Result<Newer, String> {
    if !entry.on_github() {
        return Err("Only skills installed from GitHub can be checked.".to_string());
    }
    let tree = sources::github_tree(&entry.source, entry.git_ref.as_deref())?;
    let now = files_in(&tree, &entry.folder());
    let (_, sha) = now.iter().find(|(rel, _)| is_skill_file(rel)).ok_or(GONE)?;
    let latest = text_of(&sources::github_blob(&entry.source, sha)?);
    // The folder as it was when it was installed: what skills.sh leaves out of a
    // copy isn't a change. Without it, the files here are what's left to compare.
    let others = match sources::github_tree(&entry.source, Some(&entry.skill_folder_hash)) {
        Ok(before) => differing(&files_in(&before, ""), &now),
        Err(_) => differing(&files_on_disk(dir, &now), &now),
    };
    Ok((latest, others))
}

/// Those of `like` that are in `dir`, each with the hash git gives it.
fn files_on_disk(dir: &Path, like: &BTreeMap<String, String>) -> BTreeMap<String, String> {
    like.keys()
        .filter(|rel| {
            Path::new(rel)
                .components()
                .all(|c| matches!(c, Component::Normal(_)))
        })
        .filter_map(|rel| Some((rel.clone(), blob_hash(&std::fs::read(dir.join(rel)).ok()?))))
        .collect()
}

/// The files besides SKILL.md that were changed, added or taken away.
fn differing(before: &BTreeMap<String, String>, now: &BTreeMap<String, String>) -> Vec<String> {
    let mut rels: Vec<String> = before
        .keys()
        .chain(now.keys())
        .filter(|rel| !is_skill_file(rel) && before.get(*rel) != now.get(*rel))
        .cloned()
        .collect();
    rels.sort();
    rels.dedup();
    rels
}

fn github_page(entry: &LockEntry, folder: bool) -> Option<String> {
    if !entry.on_github() {
        return None;
    }
    let repo = format!("https://github.com/{}", entry.source);
    let git_ref = entry.git_ref.as_deref().unwrap_or("HEAD");
    Some(if folder {
        folder_page(&repo, "tree", git_ref, &entry.folder())
    } else {
        repo
    })
}

fn folder_page(repo: &str, tree: &str, git_ref: &str, folder: &str) -> String {
    let place: Vec<_> = git_ref
        .split('/')
        .chain(folder.split('/'))
        .filter(|part| !part.is_empty())
        .map(urlencoding::encode)
        .collect();
    format!("{repo}/{tree}/{}", place.join("/"))
}

fn from_clone(top: &str, rel: &str, reached: bool) -> SkillChanges {
    let installed = installed_in(&Path::new(top).join(rel));
    let (latest, others, problem) = match newer_in_clone(top, rel) {
        Ok((latest, others)) => (Some(latest), others, (!reached).then(|| UNREACHED.into())),
        Err(why) => (None, Vec::new(), Some(why)),
    };
    SkillChanges {
        installed,
        url: clone_page(top, latest.is_some().then_some(rel)),
        latest,
        others,
        problem,
    }
}

/// What the clone last fetched from its remote.
fn newer_in_clone(top: &str, rel: &str) -> Result<Newer, String> {
    crate::git::git_out(top, &["rev-parse", "-q", "--verify", "@{u}"])
        .map_err(|_| "The clone's branch has no upstream to pull from.".to_string())?;
    let prefix = if rel.is_empty() {
        String::new()
    } else {
        format!("{rel}/")
    };
    let latest = crate::git::git_bytes(top, &["show", &format!("@{{u}}:{prefix}{SKILL_FILE}")]);
    if latest.is_empty() {
        return Err(GONE.to_string());
    }
    let path = if rel.is_empty() { "." } else { rel };
    let names = listed(
        top,
        &[
            "diff",
            "--name-only",
            "--no-renames",
            "-z",
            "HEAD...@{u}",
            "--",
            path,
        ],
    )
    .unwrap_or_default();
    let others = names
        .iter()
        .filter_map(|name| name.strip_prefix(prefix.as_str()))
        .filter(|name| !is_skill_file(name))
        .map(str::to_string)
        .collect();
    Ok((text_of(&latest), others))
}

/// The page of the clone's repository, or of `folder` in it on the hosts whose
/// addresses lpm knows.
fn clone_page(top: &str, folder: Option<&str>) -> Option<String> {
    let Some((kind, repo)) = crate::branch_links::web_repo(top) else {
        let origin = crate::git::git_out(top, &["remote", "get-url", "origin"]).ok()?;
        let (host, path) = crate::githost::origin_parts(&origin)?;
        return host.contains('.').then(|| format!("https://{host}/{path}"));
    };
    let upstream = crate::git::git_out(top, &["rev-parse", "--abbrev-ref", "@{u}"]).ok();
    let branch = upstream
        .as_deref()
        .and_then(|name| name.strip_prefix("origin/"));
    Some(match (folder, branch) {
        (Some(folder), Some(branch)) => {
            let tree = if kind == "gitlab" { "-/tree" } else { "tree" };
            folder_page(&repo, tree, branch, folder)
        }
        _ => repo,
    })
}

#[tauri::command(async)]
pub fn skill_changes(
    app: AppHandle,
    project: String,
    name: String,
) -> Result<SkillChanges, String> {
    match dispatch(&app, &project, Request::Changes { name })? {
        Reply::Changes(changes) => Ok(changes),
        _ => Err("unexpected reply".into()),
    }
}

#[cfg(test)]
#[path = "lpm_skill_changes_tests.rs"]
mod tests;
