// Whether each global skill lpm didn't make has a newer version at its source, and
// getting it with the source's own tool: `npx skills update` for one skills.sh
// installed, `git pull` in the clone for one linked in from it. Only the asking goes
// over the network, at most once an hour unless the person asks; what it is compared
// with (skills.sh's lock, the clone's HEAD) is read fresh every time, so an update
// shows as soon as it lands. The new files then reach other computers the way any
// shared skill does (skillsync_shared).
use crate::lpm_commands::{current, global_store, LpmCommands};
use crate::lpm_commands_cmds::{dispatch, Reply, Request};
use crate::lpm_skill_sources::{self as sources, Found, Origin, SourceKind};
use crate::rt::AppHandle;
use serde::Serialize;
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const CHECK_EVERY: Duration = Duration::from_secs(60 * 60);
const UPDATE_LIMIT: Duration = Duration::from_secs(5 * 60);
const POLL: Duration = Duration::from_millis(100);
const CLONE_HAS_CHANGES: &str =
    "The clone has changes of its own, so git pull stopped. Nothing was changed.";

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SkillSource {
    pub name: String,
    pub kind: SourceKind,
    /// The repository skills.sh installed it from, or the clone's folder.
    pub label: String,
    pub update_available: bool,
    /// Why its source couldn't be asked.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub problem: Option<String>,
}

#[derive(Serialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SkillUpdates {
    pub sources: Vec<SkillSource>,
    /// When the sources were last asked, in unix millis; None before the first time.
    pub checked_at: Option<u64>,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct UpdateFailure {
    pub name: String,
    pub error: String,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct UpdateResult {
    pub updated: Vec<String>,
    pub failed: Vec<UpdateFailure>,
    pub updates: SkillUpdates,
}

/// A repository and the ref skills.sh installed from.
type RepoKey = (String, Option<String>);
/// A repository, the ref skills.sh installed from, and the skill's folder in it.
type FolderKey = (String, Option<String>, String);

#[derive(Default, Clone)]
struct Checked {
    at: Option<SystemTime>,
    /// Each folder's hash on GitHub, or why it couldn't be read.
    hashes: HashMap<FolderKey, Result<String, String>>,
    /// Clones whose remote couldn't be reached the last time.
    unreachable: HashSet<PathBuf>,
}

fn checked() -> &'static Mutex<Checked> {
    static CHECKED: OnceLock<Mutex<Checked>> = OnceLock::new();
    CHECKED.get_or_init(Mutex::default)
}

fn last_check() -> Checked {
    checked().lock().unwrap_or_else(|e| e.into_inner()).clone()
}

impl Checked {
    fn is_fresh(&self) -> bool {
        self.at
            .is_some_and(|at| at.elapsed().is_ok_and(|age| age < CHECK_EVERY))
    }

    fn checked_at(&self) -> Option<u64> {
        self.at.map(|at| {
            at.duration_since(UNIX_EPOCH)
                .map_or(0, |d| d.as_millis() as u64)
        })
    }
}

fn key_of(entry: &sources::LockEntry) -> FolderKey {
    (entry.source.clone(), entry.git_ref.clone(), entry.folder())
}

fn clones(found: &[Found]) -> Vec<PathBuf> {
    let mut tops: Vec<PathBuf> = found
        .iter()
        .filter_map(|f| match &f.origin {
            Origin::Git { top, .. } => Some(top.clone()),
            Origin::Skills(_) => None,
        })
        .collect();
    tops.sort();
    tops.dedup();
    tops
}

/// Asks every source at once, unless one was asked within the hour: each
/// repository's tree once, however many skills came from it, and each clone's remote.
fn ask(found: &[Found], force: bool) {
    static ASKING: Mutex<()> = Mutex::new(());
    let _one = ASKING.lock().unwrap_or_else(|e| e.into_inner());
    if !force && last_check().is_fresh() {
        return;
    }
    let entries: Vec<&sources::LockEntry> = found
        .iter()
        .filter_map(|f| match &f.origin {
            Origin::Skills(entry) if entry.on_github() => Some(entry),
            _ => None,
        })
        .collect();
    let repos: BTreeSet<RepoKey> = entries
        .iter()
        .map(|e| (e.source.clone(), e.git_ref.clone()))
        .collect();
    let tops = clones(found);
    let (trees, unreachable) = std::thread::scope(|s| {
        let trees: Vec<_> = repos
            .iter()
            .map(|(source, git_ref)| {
                s.spawn(move || sources::github_tree(source, git_ref.as_deref()))
            })
            .collect();
        let fetches: Vec<_> = tops
            .iter()
            .map(|top| s.spawn(move || crate::gitorigin::quiet_fetch(&top.to_string_lossy())))
            .collect();
        let trees: HashMap<&RepoKey, Result<serde_json::Value, String>> = repos
            .iter()
            .zip(trees)
            .map(|(repo, tree)| {
                (
                    repo,
                    tree.join()
                        .unwrap_or_else(|_| Err("GitHub couldn't be reached.".into())),
                )
            })
            .collect();
        let unreachable: HashSet<PathBuf> = tops
            .iter()
            .zip(fetches)
            .filter_map(|(top, fetched)| (!matches!(fetched.join(), Ok(true))).then(|| top.clone()))
            .collect();
        (trees, unreachable)
    });
    let hashes = entries
        .into_iter()
        .map(|entry| {
            let (source, git_ref, folder) = key_of(entry);
            let hash = match &trees[&(source.clone(), git_ref.clone())] {
                Ok(tree) => sources::folder_hash(tree, &folder).ok_or_else(|| {
                    if tree.get("truncated").and_then(|t| t.as_bool()) == Some(true) {
                        "Its repository is too large for lpm to check.".to_string()
                    } else {
                        "Its repository no longer has this skill.".to_string()
                    }
                }),
                Err(why) => Err(why.clone()),
            };
            ((source, git_ref, folder), hash)
        })
        .collect();
    let mut state = checked().lock().unwrap_or_else(|e| e.into_inner());
    *state = Checked {
        at: Some(SystemTime::now()),
        hashes,
        unreachable,
    };
}

fn source_of(found: &Found, state: &Checked) -> SkillSource {
    let (update_available, problem) = match &found.origin {
        Origin::Skills(entry) if !entry.on_github() => (
            false,
            Some("Only skills installed from GitHub can be checked.".to_string()),
        ),
        Origin::Skills(entry) => match state.hashes.get(&key_of(entry)) {
            Some(Ok(hash)) => (*hash != entry.skill_folder_hash, None),
            Some(Err(why)) => (false, Some(why.clone())),
            None => (false, None),
        },
        Origin::Git { top, rel } => {
            let unreachable = state.unreachable.contains(top);
            match sources::commits_behind(top, rel) {
                Ok(behind) => (
                    behind > 0,
                    unreachable.then(|| "The clone's remote couldn't be reached.".to_string()),
                ),
                Err(why) => (false, Some(why)),
            }
        }
    };
    SkillSource {
        name: found.name.clone(),
        kind: found.kind(),
        label: found.label(),
        update_available,
        problem,
    }
}

fn listed(found: &[Found]) -> SkillUpdates {
    let state = last_check();
    SkillUpdates {
        sources: found.iter().map(|f| source_of(f, &state)).collect(),
        checked_at: state.checked_at(),
    }
}

fn found_here() -> Result<Vec<Found>, String> {
    let fs = global_store();
    let snap = current(&fs)?;
    Ok(sources::found(&fs, &snap))
}

/// Every source this computer's global skills have, and which have a newer version.
pub(crate) fn updates(force: bool) -> Result<SkillUpdates, String> {
    let found = found_here()?;
    if !found.is_empty() {
        ask(&found, force);
    }
    Ok(listed(&found))
}

/// Names stay out of the way of the tools' own options.
fn is_plain_name(name: &str) -> bool {
    !name.starts_with('-')
        && !name.is_empty()
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | ':'))
}

/// Runs each named skill's update, one `npx skills` for all of skills.sh's and one
/// `git pull` per clone.
pub(crate) fn update(names: &[String]) -> Result<UpdateResult, String> {
    let found = found_here()?;
    let mut updated = Vec::new();
    let mut failed = Vec::new();
    let mut from_skills = Vec::new();
    let mut from_clones: BTreeMap<PathBuf, Vec<String>> = BTreeMap::new();
    let mut fail = |name: &str, error: String| {
        failed.push(UpdateFailure {
            name: name.to_string(),
            error,
        })
    };
    for name in names {
        match found.iter().find(|f| &f.name == name).map(|f| &f.origin) {
            Some(Origin::Skills(_)) if is_plain_name(name) => from_skills.push(name.clone()),
            Some(Origin::Git { top, .. }) => from_clones
                .entry(top.clone())
                .or_default()
                .push(name.clone()),
            _ => fail(
                name,
                format!("/{name} has no source lpm can update it from."),
            ),
        }
    }
    if !from_skills.is_empty() {
        match run_skills_update(&from_skills) {
            Ok(()) => updated.extend(from_skills),
            Err(why) => from_skills.iter().for_each(|name| fail(name, why.clone())),
        }
    }
    for (top, names) in from_clones {
        match pull(&top) {
            Ok(()) => updated.extend(names),
            Err(why) => names.iter().for_each(|name| fail(name, why.clone())),
        }
    }
    let updates = listed(&found_here()?);
    let still_behind = |name: &String| {
        updates
            .sources
            .iter()
            .any(|s| &s.name == name && s.update_available)
    };
    let (done, behind): (Vec<String>, Vec<String>) =
        updated.into_iter().partition(|n| !still_behind(n));
    for name in behind {
        fail(
            &name,
            format!("The update ran, but /{name} is still behind its source."),
        );
    }
    Ok(UpdateResult {
        updated: done,
        failed,
        updates,
    })
}

fn run_skills_update(names: &[String]) -> Result<(), String> {
    if !crate::sys::which("npx") {
        return Err(
            "Node isn't installed on this computer, so skills.sh can't update it. Install Node 22 or later, then try again."
                .into(),
        );
    }
    let args: Vec<String> = ["--yes", "skills", "update"]
        .into_iter()
        .map(String::from)
        .chain(names.iter().cloned())
        .chain(["--global", "--yes"].map(String::from))
        .collect();
    let mut cmd = crate::shellpath::cli_command("npx", &args);
    cmd.env("NO_COLOR", "1").env("FORCE_COLOR", "0");
    // Started outside any project, so it never takes a project's skills for the ones meant.
    if let Some(home) = dirs::home_dir() {
        cmd.current_dir(home);
    }
    run_within(cmd, UPDATE_LIMIT).map_err(|why| format!("skills.sh couldn't update it: {why}"))
}

fn pull(top: &Path) -> Result<(), String> {
    let cmd = crate::gitorigin::quiet_git_command(
        &top.to_string_lossy(),
        &["pull", "--ff-only", "--quiet"],
    );
    run_within(cmd, UPDATE_LIMIT).map_err(|why| pull_problem(&why))
}

fn pull_problem(why: &str) -> String {
    let lower = why.to_lowercase();
    if [
        "would be overwritten",
        "fast-forward",
        "diverg",
        "unmerged",
        "uncommitted",
    ]
    .iter()
    .any(|w| lower.contains(w))
    {
        CLONE_HAS_CHANGES.to_string()
    } else if lower.contains("no tracking information") || lower.contains("no upstream") {
        "The clone's branch has no upstream to pull from.".to_string()
    } else {
        format!("git pull stopped: {why}")
    }
}

fn last_line(text: &str) -> Option<String> {
    text.lines()
        .map(str::trim)
        .rfind(|l| !l.is_empty())
        .map(str::to_string)
}

fn drain(pipe: Option<impl Read + Send + 'static>) -> std::thread::JoinHandle<String> {
    std::thread::spawn(move || {
        let mut text = String::new();
        if let Some(mut pipe) = pipe {
            let _ = pipe.read_to_string(&mut text);
        }
        text
    })
}

/// Runs `cmd` to its end or `limit`, whichever comes first. A failure says the last
/// thing it printed, on stderr if it said anything there.
fn run_within(mut cmd: Command, limit: Duration) -> Result<(), String> {
    cmd.stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let mut child = cmd.spawn().map_err(|e| format!("couldn't start: {e}"))?;
    let out = drain(child.stdout.take());
    let err = drain(child.stderr.take());
    let deadline = Instant::now() + limit;
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if Instant::now() < deadline => std::thread::sleep(POLL),
            _ => {
                crate::proctree::kill_tree_async(child.id() as i32);
                let _ = child.kill();
                let _ = child.wait();
                return Err(format!(
                    "it took longer than {} minutes",
                    limit.as_secs() / 60
                ));
            }
        }
    };
    let (out, err) = (
        out.join().unwrap_or_default(),
        err.join().unwrap_or_default(),
    );
    if status.success() {
        return Ok(());
    }
    let said = last_line(&err).or_else(|| last_line(&out));
    Err(said.unwrap_or_else(|| format!("it exited with {}", status.code().unwrap_or(-1))))
}

#[tauri::command(async)]
pub fn share_other_skill(
    app: AppHandle,
    project: String,
    name: String,
    shared: bool,
) -> Result<LpmCommands, String> {
    dispatch(&app, &project, Request::Share { name, shared })?.lists()
}

#[tauri::command(async)]
pub fn skill_updates(
    app: AppHandle,
    project: String,
    force: Option<bool>,
) -> Result<SkillUpdates, String> {
    match dispatch(
        &app,
        &project,
        Request::Updates {
            force: force.unwrap_or(false),
        },
    )? {
        Reply::Updates(updates) => Ok(updates),
        _ => Err("unexpected reply".into()),
    }
}

#[tauri::command(async)]
pub fn update_skills(
    app: AppHandle,
    project: String,
    names: Vec<String>,
) -> Result<UpdateResult, String> {
    match dispatch(&app, &project, Request::Update { names })? {
        Reply::Updated(result) => Ok(result),
        _ => Err("unexpected reply".into()),
    }
}

#[cfg(test)]
#[path = "lpm_skill_updates_tests.rs"]
mod tests;
