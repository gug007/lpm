//! What can go of a Rust project's `target` folder while the rest of it is used every
//! day: builds that newer ones replaced, and those for a platform nobody builds for
//! any more. Each is an item of its own, and goes with the whole folder, too.
use super::{builds, folders, forget, keep, place_id, Build, Needed, Project};
use crate::disk::auto::UNUSED_DAYS;
use crate::disk::cargo_builds::{is_target, platforms, Target};
use crate::disk::{unused_for, Aged, Cleaned, Item, DAY, SIZES, WORTH_A_ROW};
use crate::foldersize::Measured;
use crate::inuse;
use crate::rebuildable::{self, Folder, Kind};
use crate::rt::AppHandle;
use std::path::{Path, PathBuf};
use std::time::Duration;

/// In place of a platform in the id: "build/web/core/target/old-builds".
const OLD: &str = "old-builds";
/// Smaller ones aren't worth going through.
const WORTH_A_LOOK: u64 = 500_000_000;

/// A build for one platform, as if it were one of the project's own.
fn platform(build: &Build, dir: &Path) -> Option<Build> {
    let name = dir.file_name()?;
    Some(Build {
        key: format!("{}/{}", build.key, name.to_str()?),
        home: build.home.clone(),
        folders: vec![build.folders.first()?.join(name)],
    })
}

/// The `target` folder that `build` is.
fn target_of(root: &Path, build: &Build) -> Option<PathBuf> {
    let [folder] = &build.folders[..] else {
        return None;
    };
    Some(root.join(folder)).filter(|dir| is_target(dir))
}

/// The build for one platform in `build` that `key` names.
pub(super) fn platform_named(root: &Path, build: &Build, key: &str) -> Option<Build> {
    key.strip_prefix(&build.key)?.strip_prefix('/')?;
    let all = platforms(&target_of(root, build)?);
    let mut builds = all.iter().filter_map(|dir| platform(build, dir));
    builds.find(|one| one.key == key)
}

/// The folder of `build` when `key` names what newer builds in it replaced.
fn target_named(root: &Path, build: &Build, key: &str) -> Option<PathBuf> {
    let part = key.strip_prefix(&build.key)?.strip_prefix('/')?;
    target_of(root, build).filter(|_| part == OLD)
}

/// The platforms in `target` that nothing was built for in the last day, and what each
/// takes.
fn unused_platforms(target: &Path) -> (Vec<PathBuf>, Vec<Measured>) {
    let all = platforms(target).into_iter();
    all.map(|dir| (rebuildable::measured(&dir), dir))
        .filter(|(size, _)| unused_for(size.newest, DAY))
        .map(|(size, dir)| (dir, size))
        .unzip()
}

/// The items for parts of `build`, whose own item is `whole`.
pub(super) fn items(project: &Project, build: &Build, whole: &Item) -> Vec<(Item, Needed)> {
    let target = (whole.bytes >= WORTH_A_LOOK).then(|| target_of(&project.root, build));
    let Some(target) = target.flatten() else {
        return Vec::new();
    };
    let part = |key: &str, folders: &[&Folder], used_at| Item {
        tick: true,
        within: Some(whole.id.clone()),
        ..super::item(
            project,
            format!("build/{}/{key}", project.name),
            whole.group,
            folders,
            used_at,
        )
    };
    let (unused, sizes) = unused_platforms(&target);
    let replaced = Target::at(&target, &unused).replaced();
    let aged = |days: &u64| Aged {
        days: *days,
        bytes: replaced.bytes(DAY * *days as u32),
    };
    let before = whole.folder.as_ref().map(|at| format!("{at} · "));
    let old = Item {
        folder: Some(before.unwrap_or_default() + "old builds"),
        bytes: replaced.bytes(DAY),
        aged: UNUSED_DAYS.iter().map(aged).collect(),
        note: Some("Newer builds replaced them".into()),
        ..part(&format!("{}/{OLD}", build.key), &[], None)
    };
    let mut items = vec![(old, Needed::ByNothing)];
    for (dir, size) in unused.iter().zip(sizes) {
        let Some(own) = platform(build, dir) else {
            continue;
        };
        SIZES.keep(dir.clone(), size.bytes);
        let folder = Folder {
            path: own.folders[0].clone(),
            kind: Kind::Build,
            bytes: size.bytes,
            used_at: size.newest,
        };
        let item = Item {
            folder: Some(own.key.clone()),
            ..part(&own.key, &[&folder], size.newest)
        };
        items.push((item, Needed::By(own)));
    }
    items.retain(|(item, _)| item.bytes >= WORTH_A_ROW);
    items
}

/// Whether `which` names what newer builds replaced: "web/core/target/old-builds".
pub(in crate::disk) fn is_old(which: &str) -> bool {
    which.rsplit_once('/').is_some_and(|(_, last)| last == OLD)
}

/// Deletes what newer builds replaced, as far as nothing built it for `days`.
pub(in crate::disk) fn clean_old(
    app: &AppHandle,
    which: &str,
    days: u64,
) -> Result<Cleaned, String> {
    let (name, key) = which.split_once('/').unwrap_or((which, ""));
    let Some((project, inside)) = super::find(name)? else {
        return Ok(Cleaned::default());
    };
    let root = &project.root;
    let all = builds::of(root, folders(&project, &inside, Kind::Build));
    let Some(target) = all.iter().find_map(|build| target_named(root, build, key)) else {
        return Ok(Cleaned::default());
    };
    let least = Duration::from_secs(days * DAY.as_secs());
    let done = inuse::while_known(app, name, root, |still_idle| {
        keep::ensure_allowed(&place_id(name), Some(root))?;
        let around = inuse::around(app, root)?;
        let may_go = |paths: &[PathBuf]| {
            still_idle()?;
            Ok(!around.runs_from(paths))
        };
        let (unused, _) = unused_platforms(&target);
        let (freed, problem) = Target::at(&target, &unused).trim(least, &may_go);
        Ok(Cleaned {
            freed,
            problem,
            kept: 0,
        })
    });
    SIZES.forget(&target);
    forget(name);
    done
}

#[cfg(test)]
#[path = "cargo_parts_tests.rs"]
mod tests;
