//! Git worktrees that are no project in lpm, most of them made by an agent for one
//! task: the ones nothing changed in for a week. One with work that is only there
//! is shown, with what that is, and can't be picked. Git itself removes the rest,
//! never forced, so it looks once more and refuses too. The branch and its commits
//! stay in the project.
use super::projects::{on_one_disk, place_id};
use super::{keep, last_size, unix, unused_for, Group, Item, Look, Place, DAY, SIZES};
use crate::agentapprove::capitalized;
use crate::claude_dirs::modified;
use crate::copy_used::last_logged;
use crate::foldersize;
use crate::git::git_out;
use crate::gitautopull::{current_branch, HALFWAY};
use crate::ignored_own::{self, Status};
use crate::rt::AppHandle;
use crate::{config, copy_worktrees, deletable, inuse, project_size};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};
use tauri::Emitter;

pub(super) const PLACE: &str = "worktrees";
pub(super) const PREFIX: &str = "worktree";
const UNUSED: Duration = Duration::from_secs(7 * DAY.as_secs());

/// A repository, and the project here that stands for it.
#[derive(Debug, PartialEq)]
struct Repo {
    git: PathBuf,
    project: String,
    root: PathBuf,
    /// The repository is the project's own; false for a copy that is a worktree.
    is_own: bool,
}

struct Worktree {
    /// Git's name for it.
    name: String,
    folder: PathBuf,
    /// What Git keeps about it: `.git/worktrees/<name>`.
    about: PathBuf,
}

/// The repositories of the projects here, and the folder of every project.
fn repos() -> Result<(Vec<Repo>, Vec<PathBuf>), String> {
    let (mut all, mut folders) = (Vec::new(), Vec::new());
    for project in config::try_project_names()? {
        let root = project_size::local_root(&project).ok().flatten();
        let Some(root) = root.and_then(|root| dunce::canonicalize(root).ok()) else {
            continue;
        };
        folders.push(root.clone());
        add(&mut all, project, root);
    }
    Ok((all, folders))
}

fn add(all: &mut Vec<Repo>, project: String, root: PathBuf) {
    let own = root.join(".git");
    let is_own = own.is_dir();
    let git = match is_own {
        true => dunce::canonicalize(own).ok(),
        false => copy_worktrees::repository(&root),
    };
    let Some(git) = git else { return };
    let repo = Repo {
        git,
        project,
        root,
        is_own,
    };
    match all.iter_mut().find(|known| known.git == repo.git) {
        Some(known) if is_own && !known.is_own => *known = repo,
        Some(_) => {}
        None => all.push(repo),
    }
}

/// The repository `project` stands for, and what was left of it.
fn left_of(project: &str) -> Result<Option<(Repo, Vec<Worktree>)>, String> {
    let (repos, projects) = repos()?;
    let own = repos.into_iter().find(|repo| repo.project == project);
    Ok(own.map(|repo| {
        let left = left_in(&repo, &projects);
        (repo, left)
    }))
}

/// The worktrees of the repository in `git` whose folder is still there.
fn all_in(git: &Path) -> Vec<Worktree> {
    let read = std::fs::read_dir(git.join("worktrees"));
    let names = read.into_iter().flatten().flatten();
    let mut all: Vec<Worktree> = names
        .filter_map(|entry| {
            let about = entry.path();
            let link = std::fs::read_to_string(about.join("gitdir")).ok()?;
            let folder = dunce::canonicalize(about.join(link.trim()).parent()?).ok()?;
            // One made anew in its place belongs to another.
            let is_linked = copy_worktrees::repository(&folder).as_deref() == Some(git);
            is_linked.then_some(Worktree {
                name: entry.file_name().into_string().ok()?,
                folder,
                about,
            })
        })
        .collect();
    all.sort_by(|a, b| a.name.cmp(&b.name));
    all
}

/// The ones that are none of `projects`, and hold none.
fn left_in(repo: &Repo, projects: &[PathBuf]) -> Vec<Worktree> {
    let is_free = |tree: &Worktree| {
        !projects.iter().any(|root| root.starts_with(&tree.folder))
            && deletable::ensure_movable(&repo.project, &tree.folder.to_string_lossy()).is_ok()
            && dirs::home_dir().is_some_and(|home| on_one_disk(&home, &tree.folder))
    };
    let mut all = all_in(&repo.git);
    all.retain(is_free);
    all
}

fn is_kept(repo: &Repo) -> bool {
    keep::is_kept(&place_id(&repo.project), Some(&repo.root))
}

pub(super) fn places() -> Result<Vec<Place>, String> {
    let place = |repo: &Repo| {
        let label = config::project_display_name(&repo.project);
        Place::for_good(
            format!("{PLACE}/{}", repo.project),
            format!("Worktrees of {label}"),
        )
    };
    let (repos, projects) = repos()?;
    let some = repos
        .iter()
        .filter(|repo| !left_in(repo, &projects).is_empty() && !is_kept(repo));
    Ok(some.map(place).collect())
}

/// All that are no project here, each with the item that takes it; none where the
/// owner said never to clean its project.
pub(super) fn all_left() -> Result<Vec<(PathBuf, Option<String>)>, String> {
    let (repos, projects) = repos()?;
    let mut all = Vec::new();
    for repo in &repos {
        let is_kept = is_kept(repo);
        for tree in left_in(repo, &projects) {
            let item = (!is_kept).then(|| item_id(&repo.project, &tree.name));
            all.push((tree.folder, item));
        }
    }
    Ok(all)
}

fn item_id(project: &str, name: &str) -> String {
    format!("{PREFIX}/{project}/{name}")
}

/// The worktrees in the folder of `project`, which its own search goes through as
/// well, each with the item that takes it.
pub(super) fn inside(project: &str, root: &Path) -> Vec<(PathBuf, String)> {
    let git = root.join(".git");
    if !git.is_dir() {
        return Vec::new();
    }
    all_in(&git)
        .into_iter()
        .filter_map(|tree| {
            let rel = tree.folder.strip_prefix(root).ok()?.to_path_buf();
            Some((rel, item_id(project, &tree.name)))
        })
        .collect()
}

pub(super) fn look(project: &str) -> Result<Look, String> {
    let Some((repo, left)) = left_of(project)? else {
        return Ok(Look::default());
    };
    let label = config::project_display_name(project);
    let mut items = Vec::new();
    for tree in left {
        // Git's own files tell most of the ones in use, without going through all of it.
        let by_git = tree.used_by_git();
        if !unused_for(by_git, UNUSED) {
            continue;
        }
        let size = foldersize::measure(&tree.folder, &[]);
        let used = by_git.max(size.newest);
        if !unused_for(used, UNUSED) {
            continue;
        }
        SIZES.keep(tree.folder.clone(), size.bytes);
        let status = tree.status();
        items.push(Item {
            folder: Some(tree.title(&repo.root)),
            project: Some(project.into()),
            used_at: used.and_then(unix),
            busy: tree.held(&status),
            note: status
                .ok()
                .and_then(|own| tree.only_there(&own, &repo.root)),
            root: Some(tree.folder.to_string_lossy().into_owned()),
            ..Item::new(
                item_id(project, &tree.name),
                Group::Worktrees,
                label.clone(),
                size.bytes,
            )
        });
    }
    Ok(Look::of(items))
}

impl Worktree {
    /// Its folder's name, with the one around it where it's called like the project.
    fn title(&self, root: &Path) -> String {
        let name = |path: &Path| Some(path.file_name()?.to_string_lossy().into_owned());
        let own = name(&self.folder).unwrap_or_else(|| self.name.clone());
        let around = self.folder.parent().and_then(name);
        match around.filter(|_| Some(&own) == name(root).as_ref()) {
            Some(around) => format!("{around}/{own}"),
            None => own,
        }
    }

    /// When Git did something there last.
    fn used_by_git(&self) -> Option<SystemTime> {
        let written = ["HEAD", "ORIG_HEAD"].map(|file| modified(&self.about.join(file)));
        written
            .into_iter()
            .fold(last_logged(&self.about), Option::max)
    }

    fn status(&self) -> Result<Status, String> {
        Status::read(&self.folder)
    }

    /// Why it can't go: what is only there, or who is.
    fn held(&self, status: &Result<Status, String>) -> Option<String> {
        if inuse::has_program_in(&self.folder) {
            return Some("In use now".into());
        }
        status
            .as_ref()
            .map_err(String::clone)
            .and_then(|status| self.unsaved(status))
            .unwrap_or_else(|_| Some("Git couldn't say what is in it".into()))
    }

    fn unsaved(&self, status: &Status) -> Result<Option<String>, String> {
        if self.about.join("locked").exists() {
            return Ok(Some("Locked in Git".into()));
        }
        let at = self.folder.to_string_lossy();
        let mut said = Vec::new();
        let is_there = |(file, _): &&(&str, &str)| self.about.join(file).exists();
        if let Some((_, what)) = HALFWAY.iter().find(is_there) {
            said.push(format!("{what} isn't finished"));
        }
        match status.not_committed {
            0 => {}
            1 => said.push("1 file not committed".into()),
            many => said.push(format!("{many} files not committed")),
        }
        // On a branch they stay with it.
        if current_branch(&at).is_none() {
            let args = [
                "rev-list",
                "--count",
                "HEAD",
                "--not",
                "--branches",
                "--tags",
                "--remotes",
            ];
            let count = git_out(&at, &args)?;
            match count.trim().parse::<u64>().map_err(|e| e.to_string())? {
                0 => {}
                1 => said.push("1 commit on no branch".into()),
                many => said.push(format!("{many} commits on no branch")),
            }
        }
        Ok(Some(capitalized(&said.join(", "))).filter(|said| !said.is_empty()))
    }

    /// The files Git ignores in it, such as a `.env`, that the project in `root`
    /// doesn't have the same.
    fn only_there(&self, status: &Status, root: &Path) -> Option<String> {
        let files = ignored_own::own(&status.ignored, &self.folder, root)?;
        let (first, more) = files.split_first()?;
        Some(match more.len() {
            0 => format!("Has a {first} of its own"),
            1 => format!("Has a {first} of its own, and 1 more file Git ignores"),
            n => format!("Has a {first} of its own, and {n} more files Git ignores"),
        })
    }
}

/// Lists a leftover worktree under its project, as it is, and returns the name it has
/// from now on.
#[tauri::command]
pub async fn disk_open_worktree(app: AppHandle, item: String) -> Result<String, String> {
    super::in_background(move || {
        let which = item.strip_prefix(PREFIX).and_then(|s| s.strip_prefix('/'));
        let name = open(which.unwrap_or_default())?;
        let _ = app.emit("projects-changed", ());
        Ok(name)
    })
    .await
}

fn open(which: &str) -> Result<String, String> {
    let gone = || "That worktree isn't there any more, or is in the sidebar already.".to_string();
    let (project, name) = which.rsplit_once('/').ok_or_else(gone)?;
    let (repo, left) = left_of(project)?.ok_or_else(gone)?;
    let tree = left.into_iter().find(|tree| tree.name == name);
    let tree = tree.ok_or_else(gone)?;
    // A copy may stand for the repository it was made from.
    let original = config::peek_parent(project).unwrap_or_else(|| project.into());
    let title = tree.title(&repo.root);
    crate::projects_crud::list_worktree(&original, &title, tree.folder)
}

/// `which` is a project and the worktree's name: "web/agent-a1b2".
pub(super) fn clean(which: &str) -> Result<u64, String> {
    let unknown = || format!("lpm doesn't know the worktree {which:?}");
    let (project, name) = which.rsplit_once('/').ok_or_else(unknown)?;
    let Some((repo, left)) = left_of(project)? else {
        return Ok(0);
    };
    let Some(tree) = left.into_iter().find(|tree| tree.name == name) else {
        return Ok(0);
    };
    keep::ensure_allowed(&place_id(project), Some(&repo.root))?;
    let freed = remove(&repo.git, &tree)?;
    if tree.folder.starts_with(&repo.root) {
        crate::copy_space::forget(&repo.root);
    }
    Ok(freed)
}

fn remove(git: &Path, tree: &Worktree) -> Result<u64, String> {
    let size = foldersize::measure(&tree.folder, &[]);
    let bytes = last_size(&tree.folder, || size.bytes);
    if !unused_for(tree.used_by_git().max(size.newest), UNUSED) {
        return Err("Something changed in it since, so it stays.".into());
    }
    if let Some(why) = tree.held(&tree.status()) {
        return Err(format!("It stays: {why}."));
    }
    let folder = tree.folder.to_string_lossy();
    // Git would empty the folder, and then stop at one that is open.
    #[cfg(windows)]
    crate::dirdelete::ensure_unused(&tree.folder)?;
    // Named, as an older Git takes a folder it's only started in for a bare one.
    let named = format!("--git-dir={}", git.display());
    let at = git.to_string_lossy();
    git_out(&at, &[&named, "worktree", "remove", &folder])?;
    Ok(bytes)
}

#[cfg(test)]
#[path = "worktrees_tests.rs"]
mod tests;
