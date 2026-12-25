// What a sync replaced in a synced folder, kept so it can be put back
// (gitputback.rs). Each is a commit of the working state as it stood, under a ref
// of its own, with everything needed to have it again as parents: the commit that
// was checked out, what was staged, and the changed files byte for byte, since a
// Git set to convert line endings doesn't write back what it read.
//
// Only so many stay: the last versions of the same files, so that one file a tool
// rewrites on every sync can't push out an edit made once, then the last of all.
use crate::git::{git_command, git_out};
use crate::gitbringapply::bring_ref;
use crate::gitscratch::{commit_tree, now_ms, ScratchIndex};
use crate::gitworkstate::{head_sha, tree_of, working_state_tree};
use serde::Serialize;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::io::Write;

const PREFIX: &str = "refs/lpm/replaced/";
const KEEP_ALIKE: usize = 3;
const KEEP_ALL: usize = 20;
const KEEP_MS: u64 = 30 * 24 * 60 * 60 * 1000;
const SUMMARY: &str = "lpm: replaced local changes";
const FILES_NAMED: usize = 5;
/// Windows takes about 32,000 characters in one command.
const ARGS_LIMIT: usize = 8_000;

/// What the folder holds now.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct State {
    pub(crate) head: String,
    /// None with no branch checked out.
    pub(crate) branch: Option<String>,
    pub(crate) tree: String,
    /// What is staged. None while a conflict is, which has no tree.
    pub(crate) staged: Option<String>,
}

#[derive(Clone, Debug)]
pub(crate) struct Kept {
    pub(crate) id: String,
    pub(crate) slug: String,
    pub(crate) state: State,
    /// The changed files as they were on disk.
    pub(crate) raw: Option<String>,
    /// The commit was one a sync brought, not the user's own.
    pub(crate) head_landed: bool,
    files: Vec<String>,
}

/// The part of it the UI says.
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Replaced {
    pub(crate) id: String,
    pub(crate) files: Vec<String>,
    pub(crate) count: usize,
}

impl Kept {
    pub(crate) fn summary(&self) -> Replaced {
        Replaced {
            id: self.id.clone(),
            files: self.files.iter().take(FILES_NAMED).cloned().collect(),
            count: self.files.len(),
        }
    }
}

/// One path that differs between two trees, as the second has it.
pub(crate) struct Change {
    pub(crate) mode: String,
    pub(crate) path: String,
    pub(crate) gone: bool,
}

/// NUL-separated output as it is: `git_out` trims, and a name may start with a space.
pub(crate) fn listed(root: &str, args: &[&str]) -> Result<Vec<String>, String> {
    let out = git_command(root, args, &[])
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    Ok(String::from_utf8_lossy(&out.stdout)
        .split('\0')
        .filter(|entry| !entry.is_empty())
        .map(str::to_string)
        .collect())
}

pub(crate) fn changes(root: &str, from: &str, to: &str) -> Result<Vec<Change>, String> {
    let entries = listed(root, &["diff-tree", "-r", "-z", "--no-renames", from, to])?;
    Ok(entries
        .chunks_exact(2)
        .filter_map(|pair| {
            // ":100644 100755 <sha> <sha> M", then the path.
            let fields: Vec<&str> = pair[0].split(' ').collect();
            Some(Change {
                mode: fields.get(1)?.to_string(),
                path: pair[1].clone(),
                gone: *fields.get(4)? == "D",
            })
        })
        .collect())
}

/// The paths of `tree` whose version is in none of `others`, a deleted file
/// counting as a version of its own.
pub(crate) fn only_in(root: &str, tree: &str, others: &[String]) -> Result<Vec<String>, String> {
    let mut left: Option<HashSet<String>> = None;
    for other in others {
        let differing: HashSet<String> = changes(root, other, tree)?
            .into_iter()
            .map(|c| c.path)
            .collect();
        let both = match left {
            Some(left) => left.intersection(&differing).cloned().collect(),
            None => differing,
        };
        if both.is_empty() {
            return Ok(Vec::new());
        }
        left = Some(both);
    }
    let mut paths: Vec<String> = left.unwrap_or_default().into_iter().collect();
    paths.sort();
    Ok(paths)
}

pub(crate) fn state(root: &str) -> Result<State, String> {
    let head = head_sha(root)?;
    let tree = working_state_tree(root, &head)?;
    Ok(State {
        branch: git_out(root, &["symbolic-ref", "--short", "-q", "HEAD"]).ok(),
        staged: staged_tree(root),
        head,
        tree,
    })
}

fn staged_tree(root: &str) -> Option<String> {
    let dir = crate::gitscratch::git_dir(root).ok()?;
    let index = ScratchIndex::copied(root, &dir, "replaced-staged").ok()?;
    index.git(&["write-tree"]).ok()
}

/// Whether a sync would take more with it than the files show: commits no branch
/// has, or something staged and then undone on disk.
pub(crate) fn holds_more(root: &str, anchor: &str, head: &str, dirty: bool) -> bool {
    if git_out(root, &["symbolic-ref", "-q", "HEAD"]).is_err() && refs_with(root, head).is_empty() {
        return true;
    }
    if !dirty {
        return false;
    }
    let (Some(staged), Ok(anchored), Ok(committed)) = (
        staged_tree(root),
        tree_of(root, anchor),
        tree_of(root, head),
    ) else {
        return true;
    };
    only_in(root, &staged, &[committed, anchored]).map_or(true, |paths| !paths.is_empty())
}

/// The refs a commit can still be reached from.
pub(crate) fn refs_with(root: &str, commit: &str) -> Vec<String> {
    let args = [
        "for-each-ref",
        "--contains",
        commit,
        "--format=%(refname)",
        "refs/heads",
        "refs/remotes",
        "refs/tags",
        "refs/lpm",
    ];
    git_out(root, &args)
        .unwrap_or_default()
        .lines()
        .map(str::to_string)
        .collect()
}

/// Keep the folder's state as it stands. Kept already, it is the same one again.
pub(crate) fn keep(root: &str, slug: &str) -> Result<Kept, String> {
    adopt_old(root, slug);
    let now = state(root)?;
    let kept = all(root, slug);
    if let Some(same) = kept.into_iter().find(|k| k.state == now) {
        return Ok(same);
    }
    let landed = bring_ref(slug);
    let base = tree_of(root, &landed).or_else(|_| tree_of(root, &now.head))?;
    let mine = changes(root, &base, &now.tree)?;
    let raw = raw_tree(root, &mine).ok();
    let head_landed = landed_commits(root, slug).contains(&now.head);

    let mut message = format!("{SUMMARY}\n\n");
    message.push_str(&format!("branch {}\n", now.branch.as_deref().unwrap_or("")));
    message.push_str(&format!("landed {head_landed}\n"));
    message.push_str(&format!("staged {}\n", now.staged.as_deref().unwrap_or("")));
    message.push_str(&format!("raw {}\n", raw.as_deref().unwrap_or("")));
    let files: Vec<String> = mine.into_iter().map(|c| c.path).collect();
    for file in &files {
        message.push_str(&format!("file {}\n", file.replace('\n', " ")));
    }
    let staged = match &now.staged {
        Some(tree) => tree.clone(),
        None => tree_of(root, &now.head)?,
    };
    let staged = commit_tree(root, &staged, &[], "staged")?;
    let mut parents = vec![now.head.as_str(), staged.as_str()];
    let raw_commit = raw
        .as_ref()
        .map(|tree| commit_tree(root, tree, &[], "as on disk"))
        .transpose()?;
    parents.extend(raw_commit.as_deref());
    let commit = commit_with(root, &now.tree, &parents, &message)?;
    let id = claim_ref(root, slug, &commit)?;
    prune(root, slug, &id);
    Ok(Kept {
        id,
        slug: slug.to_string(),
        state: now,
        raw,
        head_landed,
        files,
    })
}

/// The commit the last sync brought, and the one its uncommitted changes sit on.
pub(crate) fn landed_commits(root: &str, slug: &str) -> Vec<String> {
    git_out(root, &["rev-list", "--max-count=2", &bring_ref(slug)])
        .unwrap_or_default()
        .lines()
        .map(str::to_string)
        .collect()
}

/// The message goes in on stdin: naming thousands of files, it is no argument.
fn commit_with(root: &str, tree: &str, parents: &[&str], message: &str) -> Result<String, String> {
    let mut args = vec!["commit-tree", tree];
    for parent in parents {
        args.extend(["-p", parent]);
    }
    fed(root, &args, &crate::gitworkstate::LPM_IDENTITY, message)
}

fn fed(root: &str, args: &[&str], envs: &[(&str, &str)], input: &str) -> Result<String, String> {
    use std::process::Stdio;
    let mut child = git_command(root, args, envs)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;
    if let Some(mut stdin) = child.stdin.take() {
        let _ = stdin.write_all(input.as_bytes());
    }
    let out = child.wait_with_output().map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

/// The changed files with the bytes they have on disk.
fn raw_tree(root: &str, mine: &[Change]) -> Result<String, String> {
    let files: Vec<&Change> = mine
        .iter()
        .filter(|c| !c.gone && c.mode.starts_with("100") && !c.path.contains('\n'))
        .collect();
    let paths: Vec<&str> = files.iter().map(|c| c.path.as_str()).collect();
    let hashes = raw_hashes(root, &paths, true)?;
    let mut listing = String::new();
    for (file, sha) in files.iter().zip(&hashes) {
        listing.push_str(&format!("{} {sha}\t{}\0", file.mode, file.path));
    }
    let index = ScratchIndex::new(root, "replaced-raw")?;
    index.git(&["read-tree", "--empty"])?;
    let env = [("GIT_INDEX_FILE", index.path.as_str())];
    fed(
        root,
        &["update-index", "-z", "--index-info"],
        &env,
        &listing,
    )?;
    index.git(&["write-tree"])
}

/// What each file's bytes hash to, whatever Git would convert them to.
pub(crate) fn raw_hashes(root: &str, paths: &[&str], store: bool) -> Result<Vec<String>, String> {
    let mut hashes = Vec::with_capacity(paths.len());
    let mut rest = paths;
    while !rest.is_empty() {
        let mut taken = 0;
        let mut length = 0;
        while taken < rest.len() && (taken == 0 || length + rest[taken].len() < ARGS_LIMIT) {
            length += rest[taken].len() + 3;
            taken += 1;
        }
        let mut args = vec!["hash-object", "--no-filters"];
        if store {
            args.push("-w");
        }
        args.push("--");
        args.extend(&rest[..taken]);
        hashes.extend(git_out(root, &args)?.lines().map(str::to_string));
        rest = &rest[taken..];
    }
    if hashes.len() != paths.len() {
        return Err("some files couldn't be read".into());
    }
    Ok(hashes)
}

fn claim_ref(root: &str, slug: &str, commit: &str) -> Result<String, String> {
    let start = now_ms();
    for n in 0..20 {
        let id = (start + n).to_string();
        if git_out(root, &["update-ref", &ref_name(slug, &id), commit, ""]).is_ok() {
            return Ok(id);
        }
    }
    Err("couldn't name the saved changes".into())
}

fn ref_name(slug: &str, id: &str) -> String {
    format!("{PREFIX}{slug}/{id}")
}

/// Everything kept from one machine, the latest first.
pub(crate) fn all(root: &str, slug: &str) -> Vec<Kept> {
    let mut kept = read(root, &format!("{PREFIX}{slug}/"));
    kept.sort_by_key(|k| std::cmp::Reverse(k.id.parse::<u64>().unwrap_or(0)));
    kept
}

/// One of them by its id, whichever machine it is from: paired afresh, that
/// machine has another slug than when the id was handed out.
pub(crate) fn find(root: &str, id: &str) -> Option<Kept> {
    if id.is_empty() || !id.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    read(root, &format!("{PREFIX}*/{id}")).pop()
}

fn read(root: &str, pattern: &str) -> Vec<Kept> {
    let format = "--format=%(refname)%1f%(tree)%1f%(parent)%1f%(contents)%1e";
    let out = git_out(root, &["for-each-ref", format, pattern]).unwrap_or_default();
    out.split('\u{1e}')
        .filter_map(|entry| parse(root, entry.trim_start_matches('\n')))
        .collect()
}

fn parse(root: &str, entry: &str) -> Option<Kept> {
    let fields: Vec<&str> = entry.split('\u{1f}').collect();
    let [name, tree, parents, message] = fields[..] else {
        return None;
    };
    let (slug, id) = name.strip_prefix(PREFIX)?.split_once('/')?;
    let field = |key: &str| message.lines().find_map(|l| l.strip_prefix(key));
    let filled = |key: &str| field(key).filter(|v| !v.is_empty()).map(str::to_string);
    let head = parents.split(' ').next()?.to_string();
    Some(Kept {
        id: id.to_string(),
        slug: slug.to_string(),
        state: State {
            branch: filled("branch "),
            tree: tree.to_string(),
            // An earlier lpm didn't note it, and kept no more than the files.
            staged: match field("staged ") {
                Some(_) => filled("staged "),
                None => tree_of(root, &head).ok(),
            },
            head,
        },
        raw: filled("raw "),
        head_landed: field("landed ") == Some("true"),
        files: message
            .lines()
            .filter_map(|l| l.strip_prefix("file "))
            .map(str::to_string)
            .collect(),
    })
}

fn prune(root: &str, slug: &str, newest: &str) {
    let mut alike: HashMap<Vec<String>, usize> = HashMap::new();
    let oldest = now_ms().saturating_sub(KEEP_MS);
    let mut staying = 0;
    for kept in all(root, slug) {
        let seen = alike.entry(kept.files.clone()).or_default();
        *seen += 1;
        let over = *seen > KEEP_ALIKE
            || staying >= KEEP_ALL
            || kept.id.parse::<u64>().unwrap_or(0) < oldest;
        if over && kept.id != newest {
            let _ = git_out(root, &["update-ref", "-d", &ref_name(slug, &kept.id)]);
        } else {
            staying += 1;
        }
    }
}

/// Where an earlier lpm kept the one state it had.
pub(crate) fn old_ref(slug: &str) -> String {
    format!("refs/lpm/discarded/{slug}")
}

fn adopt_old(root: &str, slug: &str) {
    let old = old_ref(slug);
    let args = ["log", "-1", "--format=%H %ct", &old, "--"];
    let Some((commit, seconds)) = git_out(root, &args).ok().and_then(|out| {
        out.split_once(' ')
            .map(|(c, s)| (c.to_string(), s.to_string()))
    }) else {
        return;
    };
    let id = format!("{seconds}000");
    if git_out(root, &["update-ref", &ref_name(slug, &id), &commit]).is_ok() {
        let _ = git_out(root, &["update-ref", "-d", &old, &commit]);
    }
}

/// A machine paired afresh has a new slug, and what was kept from it moves along.
pub(crate) fn rename(root: &str, from: &str, to: &str) {
    adopt_old(root, from);
    let names = git_out(
        root,
        &[
            "for-each-ref",
            "--format=%(objectname) %(refname)",
            &format!("{PREFIX}{from}/"),
        ],
    )
    .unwrap_or_default();
    for (commit, name) in names.lines().filter_map(|l| l.split_once(' ')) {
        let id = name.rsplit('/').next().unwrap_or_default();
        if git_out(root, &["update-ref", &ref_name(to, id), commit, ""]).is_ok() {
            let _ = git_out(root, &["update-ref", "-d", name, commit]);
        }
    }
}

/// The files of a tree with their hashes.
pub(crate) fn hashes_in(root: &str, tree: &str) -> Result<BTreeMap<String, String>, String> {
    Ok(listed(root, &["ls-tree", "-r", "-z", tree])?
        .into_iter()
        .filter_map(|entry| {
            let (meta, path) = entry.split_once('\t')?;
            Some((path.to_string(), meta.split(' ').nth(2)?.to_string()))
        })
        .collect())
}

#[cfg(test)]
#[path = "gitkept_tests.rs"]
mod tests;
