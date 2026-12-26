//! Folders the owner added because only they know they're throwaway. Cleaning one
//! empties it and leaves the folder. One that holds work Git hasn't saved is
//! left alone, and so are the places where people and systems keep their own:
//! asked when it's added, when lpm looks and again right before it empties it.
use super::tools::running_programs;
use super::saved::Saved;
use super::{
    caches, is_real_dir, last_size, projects, unix, whole_size, Group, Item, Look, Part, Place,
    SIZES, WORTH_LISTING,
};
use crate::deletable::{self, real};
use crate::project_size::{self, Found, Step};
use crate::{config, foldersize, git, inuse, rebuildable, runfolder};
use sha2::{Digest, Sha256};
use std::cell::RefCell;
use std::cmp::Reverse;
use std::path::{Component, Path, PathBuf};

pub(super) const PREFIX: &str = "folder";
static ADDED: Saved<Vec<PathBuf>> = Saved::new("disk-folders.json", "the folders you added");

/// The owner's own, straight in the home folder.
const PERSONAL: &[&str] = &[
    "AppData",
    "Applications",
    "Desktop",
    "Documents",
    "Downloads",
    "Library",
    "Movies",
    "Music",
    "OneDrive",
    "Pictures",
    "Public",
    "Videos",
];
const SECRETS: &[&str] = &[".aws", ".gnupg", ".kube", ".ssh"];
const SYSTEM: &[&str] = &[
    "/Applications",
    "/Library",
    "/System",
    "/bin",
    "/boot",
    "/dev",
    "/etc",
    "/lib",
    "/lib64",
    "/opt",
    "/private/etc",
    "/proc",
    "/root",
    "/run",
    "/sbin",
    "/sys",
    "/usr",
];

fn id_of(folder: &Path) -> String {
    let key = hex::encode(Sha256::digest(folder.to_string_lossy().as_bytes()));
    format!("{PREFIX}/{}", &key[..12])
}

fn name_of(folder: &Path) -> String {
    config::collapse_home(&folder.to_string_lossy())
}

fn place(folder: &Path) -> Place {
    Place::for_good(id_of(folder), name_of(folder))
}

/// The ones that are there, in the order they were added.
fn here() -> Vec<PathBuf> {
    let mut all = ADDED.load().unwrap_or_default();
    all.retain(|folder| is_real_dir(folder));
    all
}

pub(super) fn places() -> Vec<Place> {
    here().iter().map(|folder| place(folder)).collect()
}

fn find(id: &str) -> Option<PathBuf> {
    here()
        .into_iter()
        .find(|folder| id_of(folder).ends_with(&format!("/{id}")))
}

/// Why `folder` isn't one to empty, whatever is in it.
fn ensure_throwaway(folder: &Path, home: &Path) -> Result<(), String> {
    let no = |why: &str| Err(why.to_string());
    let is_name = |part: &Component| matches!(part, Component::Normal(_));
    if folder.components().filter(is_name).count() < 2 {
        return no("That's too much of the disk. Pick a folder inside it.");
    }
    if home.starts_with(folder) {
        return no("Your home folder is in there. Pick a folder inside it.");
    }
    let is_system = SYSTEM.iter().any(|system| folder.starts_with(system))
        || [
            "SystemRoot",
            "ProgramFiles",
            "ProgramFiles(x86)",
            "ProgramData",
        ]
        .iter()
        .filter_map(std::env::var_os)
        .any(|system| folder.starts_with(system));
    if is_system {
        return no("That belongs to the system or its apps.");
    }
    let lpm = real(&config::lpm_dir());
    if overlap(&lpm, folder) {
        return no("lpm keeps its own files there.");
    }
    if let Ok(own) = folder.strip_prefix(home) {
        let own: Vec<_> = own.iter().map(|name| name.to_string_lossy()).collect();
        let first = own.first().map_or("", |name| name);
        if SECRETS.contains(&first) {
            return no("Your keys and passwords are in there.");
        }
        let is_apps = ["Library", "AppData"].contains(&first) && own.len() < 3;
        if is_apps || own.len() == 1 && (first.starts_with('.') || PERSONAL.contains(&first)) {
            return no("Your own files or settings are in there. Pick a folder inside it.");
        }
    }
    Ok(())
}

/// Why it can't be one of its own: a project, or what the page lists already.
fn ensure_unlisted(folder: &Path) -> Result<(), String> {
    if let Some((name, _)) = deletable::projects_in(folder)?.first() {
        let label = config::project_display_name(name);
        return Err(format!("The project {label} is in there."));
    }
    let mut listed = caches::folders().into_iter().chain(runfolder::base());
    match listed.any(|at| overlap(&real(&at), folder)) {
        true => Err("It's on this page already.".into()),
        false => Ok(()),
    }
}

fn overlap(a: &Path, b: &Path) -> bool {
    a.starts_with(b) || b.starts_with(a)
}

/// Refuses a folder that mustn't be emptied, else returns the repositories in it.
fn ensure_may_go(folder: &Path) -> Result<Vec<PathBuf>, String> {
    let home = real(&dirs::home_dir().ok_or("There's no home folder.")?);
    if dunce::canonicalize(folder).ok().as_deref() != Some(folder) {
        return Err("It's a link to another place by now.".into());
    }
    ensure_throwaway(folder, &home)?;
    if !projects::on_one_disk(&home, folder) {
        return Err("It's on another disk.".into());
    }
    ensure_unlisted(folder)?;
    ensure_saved(folder)
}

/// The repositories in `folder`, itself included.
fn repositories(folder: &Path) -> Vec<PathBuf> {
    let found = RefCell::new(Vec::new());
    let note = |git: &Path| {
        found
            .borrow_mut()
            .extend(git.parent().map(Path::to_path_buf))
    };
    let pick = |dir: &Path, name: &str| match name {
        ".git" => {
            note(dir);
            Step::<()>::Skip
        }
        _ => Step::Enter,
    };
    project_size::search(folder, pick, |seen| {
        if let Found::File { path, .. } = seen {
            // A worktree or a submodule has a file by that name.
            if path.file_name().is_some_and(|name| name == ".git") {
                note(path);
            }
        }
    });
    found.into_inner()
}

/// Refuses a folder with work in it that Git hasn't saved, else returns the
/// repositories in it.
fn ensure_saved(folder: &Path) -> Result<Vec<PathBuf>, String> {
    let ask = |at: &Path, args: &[&str]| {
        git::git_out(&at.to_string_lossy(), args)
            .map_err(|_| format!("lpm couldn't check the Git changes in {}.", name_of(at)))
    };
    let above = folder.ancestors().skip(1);
    if let Some(repo) = above.into_iter().find(|up| up.join(".git").exists()) {
        let here = folder.to_string_lossy();
        if !ask(repo, &["ls-files", "--", &here])?.is_empty() {
            return Err(format!(
                "Files in it belong to the Git repository {}.",
                name_of(repo)
            ));
        }
        let new = ["ls-files", "--others", "--exclude-standard", "--", &here];
        if !ask(repo, &new)?.is_empty() {
            return Err("It has uncommitted Git changes.".into());
        }
    }
    let repos = repositories(folder);
    for repo in &repos {
        let said = |what: &str| {
            Err(match repo == folder {
                true => format!("It has {what}."),
                false => format!("{} has {what}.", name_of(repo)),
            })
        };
        if !ask(repo, &["status", "--porcelain"])?.is_empty() {
            return said("uncommitted Git changes");
        }
        if !ask(repo, &["stash", "list"])?.is_empty() {
            return said("stashed Git changes");
        }
    }
    Ok(repos)
}

/// Whether one of `repos` has commits that are nowhere else.
fn has_unpushed(repos: &[PathBuf]) -> bool {
    let only_here = ["rev-list", "-1", "--branches", "--not", "--remotes"];
    repos.iter().any(|repo| {
        git::git_out(&repo.to_string_lossy(), &only_here).is_ok_and(|said| !said.is_empty())
    })
}

/// What made everything in it, when that's a build tool.
fn made_by(folder: &Path, inside: &[PathBuf]) -> Option<&'static str> {
    if let Some(tool) = rebuildable::made_by(folder) {
        return Some(tool);
    }
    let first = rebuildable::made_by(inside.first()?)?;
    let is_all = inside
        .iter()
        .all(|dir| rebuildable::made_by(dir) == Some(first));
    is_all.then_some(first)
}

fn is_open(folder: &Path) -> Result<bool, String> {
    let at = folder.to_string_lossy();
    let is_named = running_programs()?.iter().any(|line| line.contains(&*at));
    Ok(is_named || inuse::has_program_in(folder))
}

pub(super) fn is_used(id: &str) -> bool {
    find(id).is_some_and(|folder| is_open(&folder).unwrap_or(true))
}

pub(super) fn look(id: &str) -> Result<Look, String> {
    let Some(folder) = find(id) else {
        return Ok(Look::default());
    };
    let repos = match ensure_may_go(&folder) {
        Ok(repos) => repos,
        Err(why) => return Ok(Look::left_alone(why.trim_end_matches('.'), false)),
    };
    if is_open(&folder)? {
        return Ok(Look::left_alone("A program is using it", true));
    }
    let inside = caches::parts(&folder, None);
    let mut newest = None;
    let mut parts: Vec<Part> = inside
        .iter()
        .map(|at| {
            let found = match is_real_dir(at) {
                true => foldersize::measure(at, &[]),
                false => file_size(at),
            };
            newest = newest.max(found.newest);
            Part {
                path: at.file_name().unwrap_or_default().to_string_lossy().into(),
                bytes: found.bytes,
            }
        })
        .collect();
    let bytes = parts.iter().map(|part| part.bytes).sum();
    parts.retain(|part| part.bytes >= WORTH_LISTING);
    parts.sort_by_key(|part| Reverse(part.bytes));
    SIZES.keep(folder.clone(), bytes);
    let note = match made_by(&folder, &inside) {
        _ if has_unpushed(&repos) => Some("Has commits that aren't pushed".into()),
        Some(tool) => Some(format!("{tool} makes all of it again")),
        None => None,
    };
    let item = Item {
        used_at: newest.and_then(unix),
        parts,
        note,
        busy: (bytes < WORTH_LISTING).then(|| "Nothing much in it now".into()),
        root: Some(folder.to_string_lossy().into_owned()),
        ..Item::new(id_of(&folder), Group::Folders, name_of(&folder), bytes)
    };
    // Also an empty one: it can be taken off the list from there.
    Ok(Look {
        items: vec![item],
        left_alone: None,
    })
}

fn file_size(file: &Path) -> foldersize::Measured {
    let Ok(meta) = std::fs::symlink_metadata(file) else {
        return foldersize::Measured::default();
    };
    foldersize::Measured {
        bytes: if meta.is_file() { meta.len() } else { 0 },
        newest: meta.modified().ok(),
    }
}

pub(super) fn clean(id: &str) -> Result<u64, String> {
    let Some(folder) = find(id) else {
        return Ok(0);
    };
    let bytes = last_size(&folder, || whole_size(&folder));
    ensure_may_go(&folder)?;
    if is_open(&folder)? {
        return Err("A program is using it.".into());
    }
    caches::empty(&folder, None)?;
    Ok(bytes)
}

fn add(path: &str) -> Result<Place, String> {
    let folder = config::expand_home(path.trim());
    let folder = dunce::canonicalize(&folder)
        .ok()
        .filter(|folder| folder.is_dir())
        .ok_or("There's no folder there.")?;
    ensure_may_go(&folder)?;
    let place = place(&folder);
    ADDED.change(|all| {
        let mut all = all?;
        if let Some(other) = all.iter().find(|other| overlap(other, &folder)) {
            return Err(match *other == folder {
                true => "It's on the list already.".into(),
                false => format!(
                    "{} is on the list, and one is in the other.",
                    name_of(other)
                ),
            });
        }
        all.push(folder);
        Ok(all)
    })?;
    Ok(place)
}

/// List a folder on the page from now on.
#[tauri::command]
pub async fn disk_add_folder(path: String) -> Result<Place, String> {
    super::in_background(move || add(&path)).await
}

/// Take a folder off the page again. What's in it stays.
#[tauri::command(async)]
pub fn disk_forget_folder(place: String) -> Result<(), String> {
    ADDED.change(|all| {
        let mut all = all?;
        all.retain(|folder| id_of(folder) != place);
        Ok(all)
    })
}

#[cfg(test)]
#[path = "folders_tests.rs"]
mod tests;
