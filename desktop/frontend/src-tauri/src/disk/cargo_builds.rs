//! What Cargo leaves in a `target` folder and never deletes. A new version, flag or
//! feature builds a crate under another name beside the old one, and on a Mac each
//! debug build writes its object files once more. Only the project's own crates are
//! looked at: two versions of a dependency can both be in use. Of each, the newest
//! stays, with what was built around the same time, so the next build goes on from
//! where the last one stopped.
use super::auto::GB;
use super::{is_real_dir, unused_for};
use crate::foldersize::Tally;
use crate::releases::entries;
use crate::{fsperm, rebuildable, releases};
use std::collections::HashMap;
use std::fs::File;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

const HOUR: Duration = Duration::from_secs(60 * 60);
/// Once the project's own crates take this much, an hour is old enough.
const LIMIT: u64 = 5 * GB;
const HASH: usize = 16;
/// Enough of a dependency file for the first source it names.
const FIRST_SOURCE: u64 = 8 * 1024;

pub(super) fn is_target(dir: &Path) -> bool {
    rebuildable::made_by(dir) == Some("Cargo")
}

fn is_profile(dir: &Path) -> bool {
    is_real_dir(&dir.join(".fingerprint")) && is_real_dir(&dir.join("deps"))
}

/// `debug` and `release` in the folder of all builds, or of one platform's.
fn profiles(dir: &Path) -> impl Iterator<Item = PathBuf> {
    entries(dir).into_iter().filter(|dir| is_profile(dir))
}

/// The folders in `target` with the builds for one other platform each.
pub(super) fn platforms(target: &Path) -> Vec<PathBuf> {
    let is_platform = |dir: &PathBuf| !is_profile(dir) && profiles(dir).next().is_some();
    entries(target).into_iter().filter(is_platform).collect()
}

/// Holds Cargo's own locks on the profile `dir`: a build that starts meanwhile waits.
/// None while Cargo builds there, or when it doesn't lock it.
fn lock(dir: &Path) -> Option<Vec<File>> {
    let is_lock = |path: &PathBuf| {
        let name = path.file_name().and_then(|name| name.to_str());
        name.is_some_and(|name| name.starts_with(".cargo") && name.ends_with("lock"))
    };
    let hold = |path: PathBuf| {
        let file = File::options().read(true).write(true).open(path).ok()?;
        fsperm::try_lock_exclusive(&file).ok()?.then_some(file)
    };
    let files = entries(dir).into_iter().filter(is_lock).map(hold);
    let held: Vec<File> = files.collect::<Option<_>>()?;
    (!held.is_empty()).then_some(held)
}

/// Keeps Cargo from building in the platform's folder `dir` while that is deleted.
/// Windows deletes no folder with a file open in it, whoever holds it, so there the
/// locks are only tried.
pub(super) fn lock_platform(dir: &Path) -> Result<Vec<File>, String> {
    let locks: Option<Vec<Vec<File>>> = profiles(dir).map(|dir| lock(&dir)).collect();
    let held = locks.ok_or(BUILDING)?;
    Ok(match cfg!(windows) {
        true => Vec::new(),
        false => held.into_iter().flatten().collect(),
    })
}

/// The same for all of `target`.
pub(super) fn lock_all(target: &Path) -> Result<Vec<File>, String> {
    let mut held = lock_platform(target)?;
    for platform in platforms(target) {
        held.extend(lock_platform(&platform)?);
    }
    Ok(held)
}

const BUILDING: &str = "Cargo is building there now.";

/// What the build of one crate left, or a part of it, that a newer one replaced.
struct Old {
    /// In the order they go.
    paths: Vec<PathBuf>,
    tally: Tally,
    /// When it was built, or put here with a copy of the project.
    at: Option<SystemTime>,
    /// Nothing would read it again, however new it is.
    is_spare: bool,
}

/// A `target` folder, but for some folders in it that are left out.
pub(super) struct Target<'a> {
    dir: &'a Path,
    skip: &'a [PathBuf],
    /// The files of a copied project keep their times.
    put_here: Option<SystemTime>,
}

impl<'a> Target<'a> {
    pub(super) fn at(dir: &'a Path, skip: &'a [PathBuf]) -> Self {
        // The folder's own time changes with every platform and profile in it.
        let written_once = dir.join("CACHEDIR.TAG");
        Target {
            dir,
            skip,
            put_here: rebuildable::put_here(&written_once),
        }
    }

    fn profiles(&self) -> Vec<PathBuf> {
        let is_in = |dir: &PathBuf| !self.skip.contains(dir);
        let platforms = platforms(self.dir).into_iter().filter(is_in);
        std::iter::once(self.dir.to_path_buf())
            .chain(platforms)
            .flat_map(|dir| profiles(&dir))
            .collect()
    }

    pub(super) fn replaced(&self) -> Replaced {
        self.replaced_in(&self.profiles())
    }

    fn replaced_in(&self, profiles: &[PathBuf]) -> Replaced {
        let mut found = Replaced::default();
        for profile in profiles {
            found.look_in(profile);
        }
        for old in &mut found.old {
            old.at = old.at.max(self.put_here);
        }
        found
    }

    /// Deletes what newer builds replaced and nothing built for `least`, but for what
    /// `may_go` refuses. Returns what that freed, and why some of it is still there.
    pub(super) fn trim(
        &self,
        least: Duration,
        may_go: &dyn Fn(&[PathBuf]) -> Result<bool, String>,
    ) -> (u64, Option<String>) {
        let all = self.profiles();
        let is_any = !all.is_empty();
        let hold = |dir: PathBuf| lock(&dir).map(|lock| (dir, lock));
        let (free, _locks): (Vec<PathBuf>, Vec<Vec<File>>) =
            all.into_iter().filter_map(hold).unzip();
        if is_any && free.is_empty() {
            return (0, Some(BUILDING.into()));
        }
        let found = self.replaced_in(&free);
        let (mut gone, mut problem) = (Tally::default(), None);
        for old in found.goes(least) {
            match may_go(&old.paths) {
                Ok(true) => {}
                Ok(false) => continue,
                Err(why) => {
                    problem = Some(why);
                    break;
                }
            }
            match old.paths.iter().try_for_each(|path| releases::delete(path)) {
                Ok(()) => gone.add(&old.tally),
                Err(why) => problem = Some(why),
            }
        }
        (gone.sum().bytes, problem)
    }
}

/// All that newer builds replaced, and what the project's own crates take.
#[derive(Default)]
pub(super) struct Replaced {
    old: Vec<Old>,
    own: Tally,
}

impl Replaced {
    fn goes(&self, least: Duration) -> impl Iterator<Item = &Old> {
        let least = least_age(least, self.own.sum().bytes >= LIMIT);
        self.old.iter().filter(move |old| {
            let least = if old.is_spare { HOUR } else { least };
            unused_for(old.at, least)
        })
    }

    /// What goes when nothing built it for `least`.
    pub(super) fn bytes(&self, least: Duration) -> u64 {
        let mut all = Tally::default();
        self.goes(least).for_each(|old| all.add(&old.tally));
        all.sum().bytes
    }

    fn look_in(&mut self, profile: &Path) {
        let marks = by_hash(entries(&profile.join(".fingerprint")));
        for folder in ["deps", "examples"] {
            let mut builds: HashMap<_, Vec<Old>> = HashMap::new();
            for (hash, files) in by_hash(entries(&profile.join(folder))) {
                let Some((name, source)) = own_crate(&hash, &files) else {
                    continue;
                };
                let what = (name, source, shape(&hash, &files));
                let (spare, mut files) = spare_objects(files);
                for old in spare {
                    self.own.add(&old.tally);
                    self.old.push(old);
                }
                // What names the crate goes last: one that is cut short is found again.
                files.sort_by_key(|file| file.extension().is_some_and(|ending| ending == "d"));
                // Without its mark Cargo builds it again, whatever is left of it.
                let mark = marks.get(&hash).cloned().unwrap_or_default();
                let paths = [mark, files].concat();
                builds.entry(what).or_default().push(Old::of(paths));
            }
            builds.into_values().for_each(|same| self.keep_newest(same));
        }
        // Cargo keeps these for the project's own crates only.
        let mut resumed: HashMap<String, Vec<Old>> = HashMap::new();
        for dir in entries(&profile.join("incremental")) {
            let name = dir.file_name().and_then(|name| name.to_str());
            if let Some((name, _)) = name.and_then(|name| name.rsplit_once('-')) {
                let name = name.to_string();
                resumed.entry(name).or_default().push(Old::of(vec![dir]));
            }
        }
        resumed
            .into_values()
            .for_each(|same| self.keep_newest(same));
    }

    /// Of builds of the same, the newest stays, and so do the ones from the hour
    /// before it.
    fn keep_newest(&mut self, builds: Vec<Old>) {
        let newest = builds.iter().filter_map(|one| one.at).max();
        for one in builds {
            self.own.add(&one.tally);
            let older = one.at.and_then(|at| newest?.duration_since(at).ok());
            if older.is_some_and(|by| by > HOUR) {
                self.old.push(one);
            }
        }
    }
}

fn least_age(chosen: Duration, is_full: bool) -> Duration {
    match is_full {
        true => chosen.min(HOUR),
        false => chosen,
    }
}

impl Old {
    fn of(paths: Vec<PathBuf>) -> Self {
        let tally = Tally::of(&paths);
        Old {
            at: tally.sum().newest,
            paths,
            tally,
            is_spare: false,
        }
    }
}

/// Everything in a folder with a build's hash in its name, by that:
/// "libweb-0123456789abcdef.rlib", or "web-0123456789abcdef".
fn by_hash(paths: Vec<PathBuf>) -> HashMap<String, Vec<PathBuf>> {
    let mut all: HashMap<String, Vec<PathBuf>> = HashMap::new();
    for path in paths {
        let name = path.file_name().and_then(|name| name.to_str());
        let stem = name.and_then(|name| name.split('.').next());
        let hash = stem.and_then(|stem| Some(stem.rsplit_once('-')?.1));
        let is_hash = |hash: &&str| {
            hash.len() == HASH
                && hash
                    .bytes()
                    .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
        };
        if let Some(hash) = hash.filter(is_hash).map(str::to_string) {
            all.entry(hash).or_default().push(path);
        }
    }
    all
}

/// The crate a build is of and its main file, when that is the project's own: Cargo
/// names that file from the project's folder on, and those of dependencies in full.
fn own_crate(hash: &str, files: &[PathBuf]) -> Option<(String, String)> {
    let ending = format!("-{hash}.d");
    let (file, name) = files.iter().find_map(|file| {
        let name = file.file_name()?.to_str()?;
        Some((file, name.strip_suffix(&ending)?))
    })?;
    let mut said = Vec::new();
    let file = File::open(file).ok()?;
    file.take(FIRST_SOURCE).read_to_end(&mut said).ok()?;
    let source = first_source(&String::from_utf8_lossy(&said))?;
    let is_own = !source.starts_with(['/', '\\']) && source.as_bytes().get(1) != Some(&b':');
    is_own.then(|| (name.to_string(), source))
}

/// From "/web/target/debug/deps/web-01.d: src/main.rs src/a.rs", where a space in a
/// path is written as `\ `.
fn first_source(said: &str) -> Option<String> {
    let line = said.lines().next()?;
    let (_, sources) = line.split_once(": ")?;
    let mut end = 0;
    for part in sources.split_inclusive(' ') {
        end += part.len();
        if !part.ends_with("\\ ") {
            break;
        }
    }
    let first = sources[..end].trim_end();
    (!first.is_empty()).then(|| first.to_string())
}

#[derive(Clone, Copy, Debug, Eq, Hash, PartialEq)]
enum Shape {
    Program,
    Library,
    Checked,
}

/// What a build was for: `cargo check` leaves no program and no library.
fn shape(hash: &str, files: &[PathBuf]) -> Shape {
    let ending = |file: &PathBuf| -> Option<String> {
        let name = file.file_name()?.to_str()?;
        Some(name.rsplit_once(hash)?.1.to_string())
    };
    let endings: Vec<String> = files.iter().filter_map(ending).collect();
    let has = |some: &[&str]| endings.iter().any(|one| some.contains(&one.as_str()));
    if has(&["", ".exe", ".wasm"]) {
        Shape::Program
    } else if has(&[".rlib", ".a", ".lib", ".so", ".dylib", ".dll"]) {
        Shape::Library
    } else {
        Shape::Checked
    }
}

/// The object files among `files` that a later build of the same wrote once more, and
/// the rest. Each time has a name: "web-0123456789abcdef.<part>.<time>.rcgu.o".
fn spare_objects(files: Vec<PathBuf>) -> (Vec<Old>, Vec<PathBuf>) {
    let mut times: HashMap<String, Vec<PathBuf>> = HashMap::new();
    let mut rest = Vec::new();
    for file in files {
        match time_of(&file) {
            Some(time) => times.entry(time).or_default().push(file),
            None => rest.push(file),
        }
    }
    if times.len() < 2 {
        rest.extend(times.into_values().flatten());
        return (Vec::new(), rest);
    }
    let times: Vec<Old> = times.into_values().map(Old::of).collect();
    let newest = times.iter().filter_map(|time| time.at).max();
    let mut spare = Vec::new();
    for time in times {
        // Two that changed nothing between them can't be told apart.
        match time.at < newest {
            true => spare.push(Old {
                is_spare: true,
                ..time
            }),
            false => rest.extend(time.paths),
        }
    }
    (spare, rest)
}

/// None for an object file that the next build writes over.
fn time_of(file: &Path) -> Option<String> {
    let name = file.file_name()?.to_str()?;
    let name = [".rcgu.o", ".rcgu.dwo"]
        .iter()
        .find_map(|ending| name.strip_suffix(ending))?;
    match name.split('.').collect::<Vec<_>>()[..] {
        [_, _, time] => Some(time.to_string()),
        _ => None,
    }
}

#[cfg(test)]
#[path = "cargo_builds_tests.rs"]
mod tests;
