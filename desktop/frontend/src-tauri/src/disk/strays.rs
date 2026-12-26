//! Build folders that belong to no project here: an agent or a test pointed Cargo or
//! Xcode at a folder of its own and left it there. Only one that carries its tool's
//! mark and that nothing changed in for a day is listed. lpm can't tell whose it is,
//! so it never goes by itself: only when the owner picks it, and after another look.
use super::folders::{self, key_of, name_of, overlap};
use super::{
    caches, cargo_builds, is_real_dir, largest, last_size, projects, unix, unused_for, worktrees,
    Group, Item, Look, Part, Place, DAY, SIZES, WORTH_A_ROW,
};
use crate::copy_prune::copied_whole;
use crate::deletable::real;
use crate::rebuildable::{made_by, measured, put_here, MARKS};
use crate::{config, foldersize, inuse, project_size, sys};
use std::collections::{BTreeSet, HashSet};
use std::fs::DirEntry;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

pub(super) const PLACE: &str = "strays";
pub(super) const PREFIX: &str = "stray";
/// How many folders down from where the search starts.
const DEEPEST: usize = 8;
/// Under the home folder: what is an app's own isn't searched, but for the caches.
const APPS: &[&str] = &["AppData", "Library", ".local/share/Trash"];
const APP_CACHES: &str = "Library/Caches";

/// What the last look found, so that cleaning one doesn't search for it again.
static FOUND: Mutex<BTreeSet<PathBuf>> = Mutex::new(BTreeSet::new());

pub(super) fn place() -> Place {
    Place::for_good(PLACE, "Builds outside your projects")
}

/// What a build folder can't be in, or hold.
struct Taken {
    /// The projects, what the page lists already, and what a Mac keeps private.
    folders: Vec<PathBuf>,
    /// Worktrees that are listed, each with its item.
    trees: Vec<(PathBuf, String)>,
    /// What the commands on the PATH run.
    commands: Vec<PathBuf>,
    /// How long nothing may have changed in a build that goes.
    unused: Duration,
    /// What a build takes at least to be listed: tests leave many small ones.
    worth: u64,
}

impl Taken {
    fn now(home: &Path) -> Result<Self, String> {
        // An error when they aren't all known: a project's own builds would look like
        // nobody's.
        let mut all = projects::roots()?;
        all.extend(largest::counted(home));
        all.extend(caches::folders());
        all.extend(folders::here());
        all.push(config::lpm_dir());
        let mut trees = Vec::new();
        for (folder, item) in worktrees::all_left()? {
            match item {
                Some(item) => trees.push((folder, item)),
                None => all.push(folder),
            }
        }
        Ok(Taken {
            folders: all.iter().map(|at| real(at)).collect(),
            trees,
            commands: commands(),
            unused: DAY,
            worth: WORTH_A_ROW,
        })
    }
}

/// Where each command on the PATH really is, when a link leads there, and the folders
/// of the PATH themselves.
fn commands() -> Vec<PathBuf> {
    let dirs = sys::shell_path_dirs().into_iter().map(PathBuf::from);
    dirs.flat_map(|dir| {
        let read = std::fs::read_dir(&dir).into_iter().flatten().flatten();
        let links = read.filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_symlink()));
        let led_to: Vec<PathBuf> = links.map(|link| real(&link.path())).collect();
        led_to.into_iter().chain([real(&dir)])
    })
    .collect()
}

/// Where the search starts: the home folder, its caches and where temporary files go.
fn starts(home: &Path) -> Vec<PathBuf> {
    let mut all = vec![home.join(APP_CACHES), std::env::temp_dir()];
    if cfg!(unix) {
        all.extend(["/tmp", "/var/tmp"].map(PathBuf::from));
    }
    let on_disk = |at: &PathBuf| is_real_dir(at) && projects::on_one_disk(home, at);
    let mut all: Vec<PathBuf> = all.iter().map(|at| real(at)).filter(on_disk).collect();
    all.push(home.to_path_buf());
    all
}

/// A folder is read once: what is in it says whether a tool builds there.
fn search(starts: &[PathBuf], skip: &[PathBuf]) -> BTreeSet<PathBuf> {
    let left_out: HashSet<&Path> = starts.iter().chain(skip).map(PathBuf::as_path).collect();
    let look = |found: &mut Vec<PathBuf>, (dir, depth): (PathBuf, usize)| {
        let read = std::fs::read_dir(&dir).into_iter().flatten().flatten();
        let entries: Vec<_> = read.map(|entry| (entry.file_name(), entry)).collect();
        let has = |mark: &str| entries.iter().any(|(name, _)| name == mark);
        if depth > 0 && MARKS.iter().any(|mark| has(mark)) && made_by(&dir).is_some() {
            found.push(dir);
            return Vec::new();
        }
        if depth == DEEPEST || has("CACHEDIR.TAG") {
            return Vec::new();
        }
        // A link isn't followed.
        let is_dir = |entry: &DirEntry| entry.file_type().is_ok_and(|kind| kind.is_dir());
        let inside = entries
            .iter()
            .filter(|(name, entry)| is_dir(entry) && !copied_whole(name))
            .map(|(_, entry)| entry.path());
        inside
            .filter(|at| !left_out.contains(at.as_path()))
            .map(|at| (at, depth + 1))
            .collect()
    };
    let starts = starts.iter().map(|at| (at.clone(), 0)).collect();
    let found = foldersize::spread(Vec::new(), starts, look);
    found.into_iter().flatten().collect()
}

fn home() -> Result<PathBuf, String> {
    Ok(real(&dirs::home_dir().ok_or("There's no home folder.")?))
}

fn found_now(home: &Path, taken: &Taken) -> BTreeSet<PathBuf> {
    let is_free = |at: &PathBuf| !taken.folders.iter().any(|own| at.starts_with(own));
    let starts: Vec<PathBuf> = starts(home).into_iter().filter(is_free).collect();
    let apps = APPS.iter().map(|rel| home.join(rel));
    let skip: Vec<PathBuf> = taken.folders.iter().cloned().chain(apps).collect();
    let found = search(&starts, &skip);
    *FOUND.lock().unwrap() = found.clone();
    found
}

pub(super) fn look() -> Result<Look, String> {
    let home = home()?;
    let taken = Taken::now(&home)?;
    let found = found_now(&home, &taken);
    Ok(Look::of(found.iter().filter_map(|at| item(at, &taken))))
}

fn item(at: &Path, taken: &Taken) -> Option<Item> {
    // Most of the ones in use, without going through all of it.
    if !unused_for(put_here(at), taken.unused) {
        return None;
    }
    let size = measured(at);
    let is_listed = size.bytes >= taken.worth && unused_for(size.newest, taken.unused);
    if !is_listed || ensure_nobodys(at, &taken.folders).is_err() {
        return None;
    }
    SIZES.keep(at.to_path_buf(), size.bytes);
    let tree = taken.trees.iter().find(|(tree, _)| at.starts_with(tree));
    let part = Part {
        path: at.file_name()?.to_string_lossy().into_owned(),
        bytes: size.bytes,
    };
    Some(Item {
        used_at: size.newest.and_then(unix),
        parts: vec![part],
        within: tree.map(|(_, item)| item.clone()),
        busy: held(at, &taken.commands).map(str::to_string),
        root: Some(at.parent()?.to_string_lossy().into_owned()),
        ..Item::new(
            format!("{PREFIX}/{}", key_of(at)),
            Group::Strays,
            name_of(at),
            size.bytes,
        )
    })
}

/// Refuses all but a folder of the owner's that a build tool marked as its own, is
/// part of nothing lpm knows, and holds no file Git has or would add.
fn ensure_nobodys(at: &Path, taken: &[PathBuf]) -> Result<(), String> {
    if !is_real_dir(at) || real(at) != at || !is_own(at) {
        return Err("It's another folder by now.".into());
    }
    if made_by(at).is_none() {
        return Err("It holds more than a build by now.".into());
    }
    if taken.iter().any(|own| overlap(own, at)) {
        return Err("It belongs to something else in lpm by now.".into());
    }
    let (Some(around), Some(name)) = (at.parent(), at.file_name()) else {
        return Err("That's too much of the disk.".into());
    };
    match project_size::known_to_git(around, &[name.into()]).is_empty() {
        true => Ok(()),
        false => Err("Git keeps files in it, so it stays.".into()),
    }
}

#[cfg(unix)]
fn is_own(at: &Path) -> bool {
    use std::os::unix::fs::MetadataExt;
    std::fs::symlink_metadata(at).is_ok_and(|meta| meta.uid() == unsafe { libc::getuid() })
}

#[cfg(windows)]
fn is_own(_: &Path) -> bool {
    true
}

/// Why it can't go now.
fn held(at: &Path, commands: &[PathBuf]) -> Option<&'static str> {
    if folders::is_open(at).unwrap_or(true) || inuse::runs_from(at) {
        return Some("In use now");
    }
    let is_command = commands.iter().any(|command| command.starts_with(at));
    is_command.then_some("One of your commands runs from it")
}

pub(super) fn clean(key: &str) -> Result<u64, String> {
    let home = home()?;
    let taken = Taken::now(&home)?;
    let is_it = |at: &&PathBuf| key_of(at) == key;
    let known = FOUND.lock().unwrap().iter().find(is_it).cloned();
    let at = known.or_else(|| found_now(&home, &taken).iter().find(is_it).cloned());
    match at.filter(|at| at.exists()) {
        Some(at) => remove(&at, &taken),
        None => Ok(0),
    }
}

fn remove(at: &Path, taken: &Taken) -> Result<u64, String> {
    ensure_nobodys(at, &taken.folders)?;
    let size = measured(at);
    if !unused_for(size.newest, taken.unused) {
        return Err("Something changed in it since, so it stays.".into());
    }
    if let Some(why) = held(at, &taken.commands) {
        return Err(format!("It stays: {why}."));
    }
    let bytes = last_size(at, || size.bytes);
    let _locks = cargo_builds::lock_all(at)?;
    config::remove_folder(at)?;
    Ok(bytes)
}

#[cfg(test)]
#[path = "strays_tests.rs"]
mod tests;
