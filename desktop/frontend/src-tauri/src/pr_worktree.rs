//! A pull request checked out in a worktree of its own, as a copy of the
//! project. Git's config remembers which pull request a branch is for, so the
//! tab finds the copy again, a fork's included, and whether lpm made the
//! branch, so removing the copy clears it away.
//!
//! A fork's code is anyone's: nothing in it is trusted, installed or run.
use crate::config;
use crate::git::git_out;
use crate::projects_crud::{self, CopyMarks, DuplicatePlan};
use crate::pull_request::{gh_out, GH_QUIET};
use crate::rt::AppHandle;
use serde::Deserialize;
use std::path::Path;
use std::sync::LazyLock;

const PULL_KEY: &str = "lpm-pr";
/// The commit a branch lpm made started at.
const HEAD_KEY: &str = "lpm-pr-head";
/// Whether the pull request is a fork's.
const FORK_KEY: &str = "lpm-pr-fork";

/// Which of a project and its copies is on which branch.
pub(crate) struct Checkouts {
    pub local: bool,
    /// Name, folder and branch; the project asked about comes first.
    on: Vec<(String, String, String)>,
}

impl Checkouts {
    pub(crate) fn of(project: &str, cwd: &str) -> Self {
        let local = crate::sshexec::remote_project_for_path(cwd).is_none();
        let mut folders = vec![(project.to_string(), cwd.to_string())];
        if local {
            let original = config::peek_parent(project).unwrap_or_else(|| project.to_string());
            let copies = config::duplicates_of(&original).unwrap_or_default();
            folders.extend(
                std::iter::once(original)
                    .chain(copies)
                    .filter(|name| name != project)
                    .filter_map(|name| {
                        let (root, _) = config::project_root(&name).ok()?;
                        Path::new(&root).exists().then_some((name, root))
                    }),
            );
        }
        let on = folders
            .into_iter()
            .filter_map(|(name, root)| {
                let branch = crate::gitbringhost::branch_of(&root)?;
                Some((name, root, branch))
            })
            .collect();
        Self { local, on }
    }

    /// The project on pull request `number`. A fork's branch can share its name
    /// with one of ours, so only the link tells a fork's.
    pub(crate) fn holding(&self, number: u64, branch: &str, from_fork: bool) -> Option<String> {
        self.on
            .iter()
            .find(|(_, root, on)| {
                if from_fork {
                    linked(root, on, PULL_KEY) == Some(number.to_string())
                } else {
                    on == branch
                }
            })
            .map(|(name, _, _)| name.clone())
    }
}

fn key_of(branch: &str, key: &str) -> String {
    format!("branch.{branch}.{key}")
}

fn linked(cwd: &str, branch: &str, key: &str) -> Option<String> {
    git_out(cwd, &["config", "--get", &key_of(branch, key)])
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

fn link(cwd: &str, branch: &str, key: &str, value: &str) -> Result<(), String> {
    git_out(cwd, &["config", &key_of(branch, key), value]).map(|_| ())
}

/// Whether `branch` can go with the worktree on it: lpm made it, and no commit
/// on it is only here.
pub(crate) fn can_drop_branch(cwd: &str, branch: &str) -> bool {
    let Some(head) = linked(cwd, branch, HEAD_KEY) else {
        return false;
    };
    let Ok(tip) = git_out(
        cwd,
        &["rev-parse", "--verify", &format!("refs/heads/{branch}")],
    ) else {
        return false;
    };
    let tip = tip.trim();
    tip == head
        || git_out(cwd, &["branch", "--remotes", "--contains", tip])
            .is_ok_and(|branches| !branches.trim().is_empty())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Pull {
    title: String,
    url: String,
    is_cross_repository: bool,
}

impl Pull {
    pub(crate) fn about(&self) -> String {
        format!("{} {}", self.title, self.url)
    }

    /// False for a fork's, whose code is anyone's.
    pub(crate) fn ours(&self) -> bool {
        !self.is_cross_repository
    }
}

pub(crate) fn read(cwd: &str, number: u64) -> Result<Pull, String> {
    let json = gh_out(
        cwd,
        &[
            "pr",
            "view",
            &number.to_string(),
            "--json",
            "title,url,isCrossRepository",
        ],
    )?;
    serde_json::from_str(&json).map_err(|e| format!("Couldn't read GitHub's answer: {e}"))
}

/// Whether `branch` was checked out from a fork's pull request. One from before
/// that was noted is told by where gh set it to pull from: one of ours follows a
/// branch on `origin`, and anything else is taken for a fork's.
pub(crate) fn is_forks(cwd: &str, branch: &str) -> bool {
    if linked(cwd, branch, PULL_KEY).is_none() {
        return false;
    }
    match linked(cwd, branch, FORK_KEY) {
        Some(noted) => noted == "true",
        None => {
            !(linked(cwd, branch, "remote").as_deref() == Some("origin")
                && linked(cwd, branch, "merge").is_some_and(|r| r.starts_with("refs/heads/")))
        }
    }
}

fn local_branches(cwd: &str) -> Vec<String> {
    git_out(
        cwd,
        &["for-each-ref", "--format=%(refname:lstrip=2)", "refs/heads"],
    )
    .unwrap_or_default()
    .lines()
    .map(str::to_string)
    .collect()
}

/// Puts the checkout at `root` on the pull request's branch, and names it.
pub(crate) fn switch_to(root: &str, number: u64, from_fork: bool) -> Result<String, String> {
    let number = number.to_string();
    let mut envs = GH_QUIET.to_vec();
    if from_fork {
        // Git runs hooks kept in the repository's own folders, which here are
        // the fork's.
        envs.extend([
            ("GIT_CONFIG_COUNT", "1"),
            ("GIT_CONFIG_KEY_0", "core.hooksPath"),
            ("GIT_CONFIG_VALUE_0", "/dev/null"),
        ]);
    }
    let command = crate::git::tool_command(root, "gh", &["pr", "checkout", &number], &envs);
    crate::git::command_out(command, "gh").map_err(|e| in_plain_words(&e))?;
    crate::gitbringhost::branch_of(root)
        .ok_or_else(|| "The pull request's branch couldn't be checked out".to_string())
}

fn in_plain_words(error: &str) -> String {
    static TAKEN: LazyLock<regex::Regex> = LazyLock::new(|| {
        regex::Regex::new(r"'([^']+)' is already (?:used by worktree|checked out) at '([^']+)'")
            .unwrap()
    });
    if let Some(taken) = TAKEN.captures(error) {
        return format!(
            "{} is already checked out in {}",
            &taken[1],
            config::collapse_home(&taken[2])
        );
    }
    if error.contains("Not possible to fast-forward") {
        return "You already have this branch, and it differs from the pull request. \
                Push, rename or delete yours, then try again."
            .into();
    }
    error.to_string()
}

fn prepare(name: &str, number: u64) -> Result<DuplicatePlan, String> {
    projects_crud::prepare_named_worktree(name, &format!("pr{number}"))
}

fn run(
    app: &AppHandle,
    plan: &DuplicatePlan,
    number: u64,
    reinstall_deps: bool,
) -> Result<(), String> {
    let source = plan.source_root();
    let root = plan.new_root.to_string_lossy();
    let pull = read(&source.to_string_lossy(), number)?;
    let had = local_branches(&source.to_string_lossy());
    projects_crud::add_detached_worktree(source, &plan.new_root)?;
    let undo = |error: String, made: Option<&str>| match projects_crud::remove_linked_worktree(
        source,
        &plan.new_root,
        made,
    ) {
        Ok(()) => error,
        Err(cleanup) => format!("{error}; cleanup failed: {cleanup}"),
    };

    let ours = pull.ours();
    let branch = switch_to(&root, number, !ours).map_err(|e| undo(e, None))?;
    let made = (!had.contains(&branch)).then_some(branch.as_str());
    let about = pull.about();
    let marks = CopyMarks {
        label: None,
        about: Some(&about),
    };
    remember(&root, &branch, number, !ours, made.is_some())
        .and_then(|()| projects_crud::write_worktree_config(plan, marks, Some(&branch)))
        .map_err(|e| undo(e, made))?;
    projects_crud::settle_worktree(app, plan, ours, ours && reinstall_deps)
}

pub(crate) fn remember(
    root: &str,
    branch: &str,
    number: u64,
    from_fork: bool,
    made: bool,
) -> Result<(), String> {
    link(root, branch, PULL_KEY, &number.to_string())?;
    link(root, branch, FORK_KEY, &from_fork.to_string())?;
    if made {
        let head = git_out(root, &["rev-parse", "HEAD"])?;
        link(root, branch, HEAD_KEY, head.trim())?;
    }
    Ok(())
}

/// Checks pull request `number` out in a new worktree of `name`, and answers
/// with the copy's name.
#[tauri::command(async)]
pub fn check_out_pull_request(
    app: AppHandle,
    name: String,
    number: u64,
    reinstall_deps: bool,
) -> Result<String, String> {
    let plan = prepare(&name, number)?;
    run(&app, &plan, number, reinstall_deps)?;
    Ok(plan.new_name)
}

/// `check_out_pull_request` for a paired computer, as
/// `start_duplicate_worktree_project` is for a worktree.
#[tauri::command(async)]
pub fn start_check_out_pull_request(
    app: AppHandle,
    name: String,
    number: u64,
    reinstall_deps: bool,
) -> Result<String, String> {
    let plan = prepare(&name, number)?;
    Ok(projects_crud::duplicate_in_background(
        app,
        plan,
        move |app, plan| run(app, plan, number, reinstall_deps),
    ))
}

#[cfg(test)]
#[path = "pr_worktree_tests.rs"]
mod tests;
