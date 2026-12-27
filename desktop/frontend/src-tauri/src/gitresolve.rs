//! Working through a merge that stopped on conflicts: the files it left, how
//! many conflict blocks each still holds, taking one side of a file, and
//! committing the merge once nothing is left.
use crate::git::{git_command, git_out};
use crate::git_halfway::{self, Halfway};
use crate::gitconflict::name_files;
use crate::gitlines::numstat_entries_z;
use crate::gitpaths::Place;
use crate::gitresolve_run::{self, Resolving};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};

#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ConflictFile {
    pub path: String,
    /// `<<<<<<<` lines left in the working copy.
    pub conflicts: u32,
    /// 1-based line of the first of them, 0 when none is left.
    pub first_line: u32,
    /// Staged with no markers left.
    pub resolved: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub unmarked: Option<Unmarked>,
    /// Lines each side has that the other lacks: what taking the other drops.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ours_only: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub theirs_only: Option<u32>,
}

/// Why a file is still in conflict though git put no markers in it, so it isn't
/// taken for one already worked through.
#[derive(Serialize, Debug, Clone, Copy, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum Unmarked {
    OursDeleted,
    TheirsDeleted,
    BothDeleted,
    Binary,
}

#[derive(Serialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct MergeState {
    /// A merge (or a merging pull) is in progress: MERGE_HEAD exists.
    pub merging: bool,
    /// What is being merged in, as git named it in MERGE_MSG, or what a rebase
    /// goes on top of.
    pub source: String,
    /// A rebase is in progress instead. Its own commits are "theirs".
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub rebasing: bool,
    /// The branch being rebased, as nothing is checked out by name meanwhile.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub branch: String,
    pub files: Vec<ConflictFile>,
    /// The AI at work on them, whoever set it on them.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) resolving: Option<Resolving>,
}

const OPEN_MARKER: &str = "^<{7}( |$)";

fn spec(path: &str) -> String {
    format!(":(literal){path}")
}

/// The one file an action is about; git takes an empty path for the whole repository.
fn one_file(cwd: &str, path: &str) -> Result<String, String> {
    if path.is_empty() {
        return Err("No file was named.".into());
    }
    gitresolve_run::check_idle(cwd)?;
    Ok(spec(path))
}

/// Asked of git, never of the files: a commit that gets this wrong loses the merged
/// branch as a parent.
pub(crate) fn merging(cwd: &str) -> bool {
    git_out(cwd, &["rev-parse", "-q", "--verify", "MERGE_HEAD"]).is_ok()
}

#[tauri::command(async)]
pub fn git_merge_state(cwd: String) -> MergeState {
    let open = git_halfway::of(&cwd);
    let rebasing = open == Some(Halfway::Rebase);
    let merging = open == Some(Halfway::Merge);
    let msg = if merging {
        git_halfway::read(&cwd, "MERGE_MSG").unwrap_or_default()
    } else {
        String::new()
    };
    let unmerged = unmerged_stages(&cwd);
    let place = Place::of(&cwd);
    let mut paths: Vec<String> = conflicts_in_msg(&msg)
        .iter()
        .map(|p| place.from_top(p))
        .collect();
    for (path, _) in &unmerged {
        if !paths.contains(path) {
            paths.push(path.clone());
        }
    }
    let mut markers = marker_lines(&cwd, &paths);
    let mut only = match (merging, rebasing) {
        (true, _) => lines_only(&cwd, "MERGE_HEAD", &paths),
        (_, true) => lines_only(&cwd, "REBASE_HEAD", &paths),
        _ => HashMap::new(),
    };
    let files = paths
        .into_iter()
        .map(|path| {
            let lines = markers.remove(&path).unwrap_or_default();
            let (ours_only, theirs_only) = only.remove(&path).unzip();
            let stages = unmerged.iter().find(|(p, _)| *p == path).map(|(_, s)| s);
            ConflictFile {
                conflicts: lines.len() as u32,
                first_line: lines.first().copied().unwrap_or(0),
                resolved: lines.is_empty() && stages.is_none(),
                unmarked: stages
                    .filter(|_| lines.is_empty())
                    .and_then(|s| unmarked(&cwd, s)),
                ours_only,
                theirs_only,
                path,
            }
        })
        .collect();
    let (branch, onto) = if rebasing {
        git_halfway::rebased(&cwd)
    } else {
        Default::default()
    };
    let source = match source_in_msg(&msg) {
        Some(name) => name,
        None if merging => {
            git_out(&cwd, &["rev-parse", "--short", "MERGE_HEAD"]).unwrap_or_default()
        }
        None => onto,
    };
    MergeState {
        merging,
        source,
        rebasing,
        branch,
        files,
        resolving: gitresolve_run::resolving(&cwd),
    }
}

/// Resolve `path` with one side's version: checked out and staged, or removed
/// when that side deleted it.
#[tauri::command(async)]
pub fn git_take_conflict_side(cwd: String, path: String, side: String) -> Result<(), String> {
    let (flag, stage) = match side.as_str() {
        "ours" => ("--ours", "2"),
        "theirs" => ("--theirs", "3"),
        _ => return Err(format!("unknown side {side:?}")),
    };
    let spec = one_file(&cwd, &path)?;
    let stages = git_out(&cwd, &["ls-files", "-u", "--", &spec])?;
    if stages.is_empty() {
        return Err(format!("{path} has no conflict to resolve"));
    }
    if stages
        .lines()
        .any(|l| l.split_whitespace().nth(2) == Some(stage))
    {
        git_out(&cwd, &["checkout", flag, "--", &spec])?;
        git_out(&cwd, &["add", "--", &spec]).map(|_| ())
    } else {
        git_out(&cwd, &["rm", "-q", "--", &spec]).map(|_| ())
    }
}

/// Stage a file whose conflicts were resolved by hand.
#[tauri::command(async)]
pub fn git_mark_conflict_resolved(cwd: String, path: String) -> Result<(), String> {
    let spec = one_file(&cwd, &path)?;
    if marker_lines(&cwd, std::slice::from_ref(&path)).contains_key(&path) {
        return Err(format!(
            "{path} still has conflict markers (<<<<<<< … >>>>>>>). Resolve them first."
        ));
    }
    git_out(&cwd, &["add", "-A", "--", &spec]).map(|_| ())
}

/// Commit the merge with git's own message, once every file is resolved.
#[tauri::command(async)]
pub fn git_continue_merge(cwd: String) -> Result<(), String> {
    gitresolve_run::check_idle(&cwd)?;
    let state = git_merge_state(cwd.clone());
    if !state.merging && !state.rebasing {
        return Err("No merge is in progress.".into());
    }
    let left: Vec<String> = state
        .files
        .into_iter()
        .filter(|f| !f.resolved)
        .map(|f| f.path)
        .collect();
    if !left.is_empty() {
        return Err(format!(
            "{} still {} conflicts. Resolve {} before you continue.",
            name_files(&left),
            if left.len() == 1 { "has" } else { "have" },
            if left.len() == 1 { "it" } else { "them" },
        ));
    }
    let finished = if state.rebasing {
        git_halfway::continue_rebase(&cwd)
    } else {
        git_out(&cwd, &["commit", "--no-edit", "--cleanup=strip"]).map(|_| ())
    };
    finished.map(|_| crate::gitmoved::announce(&cwd))
}

/// The files under MERGE_MSG's `Conflicts:` heading, which git keeps listing
/// after each one is staged. Newer git comments the section out.
pub(crate) fn conflicts_in_msg(msg: &str) -> Vec<String> {
    let uncomment = |l: &str| -> String {
        let mut chars = l.chars();
        match chars.next() {
            Some(c) if c != '\t' && !c.is_alphanumeric() => chars.as_str().to_string(),
            _ => l.to_string(),
        }
    };
    let mut lines = msg
        .lines()
        .skip_while(|l| uncomment(l).trim() != "Conflicts:");
    if lines.next().is_none() {
        return Vec::new();
    }
    lines
        .map(uncomment)
        .map_while(|l| l.strip_prefix('\t').map(String::from))
        .filter(|l| !l.is_empty())
        .collect()
}

/// The branch named on MERGE_MSG's first line: `Merge branch 'feature'`,
/// `Merge remote-tracking branch 'origin/x'`.
pub(crate) fn source_in_msg(msg: &str) -> Option<String> {
    let first = msg.lines().next()?;
    let start = first.find('\'')? + 1;
    let len = first[start..].find('\'')?;
    let name = &first[start..start + len];
    (!name.is_empty()).then(|| name.to_string())
}

/// The line of every `<<<<<<<` marker in each of `paths`.
fn marker_lines(cwd: &str, paths: &[String]) -> HashMap<String, Vec<u32>> {
    if paths.is_empty() {
        return HashMap::new();
    }
    let specs: Vec<String> = paths.iter().map(|p| spec(p)).collect();
    let mut args = vec!["grep", "-n", "-z", "-I", "-E", "-e", OPEN_MARKER, "--"];
    args.extend(specs.iter().map(String::as_str));
    let out = match git_command(cwd, &args, &[]).output() {
        Ok(o) if o.status.success() => String::from_utf8_lossy(&o.stdout).into_owned(),
        _ => return HashMap::new(),
    };
    parse_marker_lines(&out)
}

/// How many lines only this side and only `other` has, for each of `paths`.
fn lines_only(cwd: &str, other: &str, paths: &[String]) -> HashMap<String, (u32, u32)> {
    if paths.is_empty() {
        return HashMap::new();
    }
    let specs: Vec<String> = paths.iter().map(|p| spec(p)).collect();
    let mut args = vec![
        "diff",
        "--numstat",
        "-z",
        "--no-renames",
        "HEAD",
        other,
        "--",
    ];
    args.extend(specs.iter().map(String::as_str));
    let out = git_out(cwd, &args).unwrap_or_default();
    let place = Place::of(cwd);
    numstat_entries_z(&out)
        .into_iter()
        .filter_map(|(theirs, ours, path)| {
            Some((place.from_top(path), (ours? as u32, theirs? as u32)))
        })
        .collect()
}

/// A conflicted path's base, ours and theirs objects, those git holds.
type Stages = [Option<String>; 3];

/// Every path git still holds as unmerged, with its stages.
fn unmerged_stages(cwd: &str) -> Vec<(String, Stages)> {
    let args = ["ls-files", "-u", "-z", "--", ":/"];
    parse_stages(&git_out(cwd, &args).unwrap_or_default())
}

/// `ls-files -u -z` output: `mode object stage\tpath\0`, a path's rows together.
fn parse_stages(out: &str) -> Vec<(String, Stages)> {
    let mut found: Vec<(String, Stages)> = Vec::new();
    for row in out.split('\0') {
        let Some((meta, path)) = row.split_once('\t') else {
            continue;
        };
        let mut cols = meta.split(' ').skip(1);
        let (Some(object), Some(Ok(stage @ 1..=3))) =
            (cols.next(), cols.next().map(str::parse::<usize>))
        else {
            continue;
        };
        if found.last().is_none_or(|(p, _)| p != path) {
            found.push((path.to_string(), Stages::default()));
        }
        if let Some((_, stages)) = found.last_mut() {
            stages[stage - 1] = Some(object.to_string());
        }
    }
    found
}

/// Why a file with no markers is in conflict. One edited clean by hand has no
/// reason left.
fn unmarked(cwd: &str, stages: &Stages) -> Option<Unmarked> {
    match stages {
        [_, Some(ours), Some(theirs)] => binary(cwd, ours, theirs).then_some(Unmarked::Binary),
        [Some(_), Some(_), None] => Some(Unmarked::TheirsDeleted),
        [Some(_), None, Some(_)] => Some(Unmarked::OursDeleted),
        [Some(_), None, None] => Some(Unmarked::BothDeleted),
        _ => None,
    }
}

/// Whether git has no text to merge between two objects. Remembered, as an object
/// never changes and the merge is read every couple of seconds while the AI works.
fn binary(cwd: &str, ours: &str, theirs: &str) -> bool {
    static KNOWN: LazyLock<Mutex<HashMap<(String, String), bool>>> =
        LazyLock::new(Default::default);
    let pair = (ours.to_string(), theirs.to_string());
    if let Some(&known) = KNOWN.lock().unwrap().get(&pair) {
        return known;
    }
    let Ok(stat) = git_out(cwd, &["diff", "--numstat", ours, theirs]) else {
        return false;
    };
    let binary = stat.starts_with("-\t-\t");
    KNOWN.lock().unwrap().insert(pair, binary);
    binary
}

/// `grep -n -z` output: `path\0line\0text\n` for each match.
pub(crate) fn parse_marker_lines(out: &str) -> HashMap<String, Vec<u32>> {
    let mut found: HashMap<String, Vec<u32>> = HashMap::new();
    let mut rest = out;
    while let Some((path, after)) = rest.split_once('\0') {
        let Some((n, text)) = after.split_once('\0') else {
            break;
        };
        rest = text.split_once('\n').map_or("", |(_, next)| next);
        if let Ok(n) = n.parse::<u32>() {
            found.entry(path.to_string()).or_default().push(n);
        }
    }
    for lines in found.values_mut() {
        lines.sort_unstable();
    }
    found
}

#[cfg(test)]
#[path = "gitresolve_tests.rs"]
mod tests;
