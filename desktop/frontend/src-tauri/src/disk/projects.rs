//! What a project's builds and installs left in its folder. A copy or a worktree
//! is a project like any other.
use super::builds::{self, Build};
use super::{
    bytes_of, cargo_builds, keep, last_size, unix, unused_for, waiting, worktrees, Cleaned, Group,
    Item, Look, Part, Place, DAY, SIZES, WORTH_LISTING,
};
use crate::rebuildable::{self, Folder, Kind, Search};
use crate::rt::AppHandle;
use crate::ttl_cache::TtlCache;
use crate::{config, copy_reinstall, foldersize, inuse, project_size, releases};
use std::cell::Cell;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

pub(super) mod cargo_parts;

/// What keeps an item from going while its project is in use.
enum Needed {
    /// What works where this is made, or runs from it.
    By(Build),
    /// Nothing reads it any more.
    ByNothing,
    ByAll,
}

/// What the last look left alone in each project in use, so the page can say it
/// without going through all of it again.
static HELD: TtlCache<String, u64> = TtlCache::new(Duration::from_secs(10 * 60));

struct Project {
    name: String,
    label: String,
    root: PathBuf,
}

/// The project `name`, when its folder is on this computer and may be cleaned.
fn project(name: &str) -> Option<Project> {
    let root = project_size::local_root(name).ok()??;
    crate::deletable::ensure_movable(name, &root.to_string_lossy()).ok()?;
    Some(Project {
        name: name.into(),
        label: config::project_display_name(name),
        root: dunce::canonicalize(&root).ok()?,
    })
}

pub(super) fn place_id(name: &str) -> String {
    format!("project/{name}")
}

/// Of two projects in the same folder, the first stands for both.
pub(super) fn places() -> Result<Vec<Place>, String> {
    let mut seen = HashSet::new();
    Ok(config::try_project_names()?
        .iter()
        .filter_map(|name| project(name))
        .filter(|project| seen.insert(project.root.clone()))
        .map(|project| Place {
            kept: keep::is_kept(&place_id(&project.name), Some(&project.root)),
            ..Place::new(place_id(&project.name), project.label)
        })
        .collect())
}

/// The project, and the folders of the ones inside it.
fn find(name: &str) -> Result<Option<(Project, Vec<PathBuf>)>, String> {
    let Some(project) = project(name) else {
        return Ok(None);
    };
    let inside = crate::deletable::folders_inside(&project.root)?;
    Ok(Some((project, inside)))
}

/// While the project is in use, only the old builds that nothing works in are
/// offered. The rest is left alone until it isn't.
pub(super) fn look(app: &AppHandle, name: &str) -> Result<Look, String> {
    let Some((project, inside)) = find(name)? else {
        return Ok(Look::default());
    };
    if !dirs::home_dir().is_some_and(|home| on_one_disk(&home, &project.root)) {
        return Ok(Look::left_alone("On another disk", false));
    }
    if keep::has(&place_id(name), Some(&project.root))? {
        return Ok(Look::kept());
    }
    let in_use = inuse::look(app, &project.root);
    let found = rebuildable::find(&project.root, &inside);
    for folder in &found.folders {
        SIZES.keep(project.root.join(&folder.path), folder.bytes);
    }
    let items = items(&project, found);
    let Some(why) = in_use else {
        return Ok(Look::of(items.into_iter().map(|(item, _)| item)));
    };
    let around = inuse::around(app, &project.root)
        .ok()
        .filter(|_| why.checked);
    let is_apart = |needed: &Needed| {
        around.as_ref().is_some_and(|around| match needed {
            Needed::By(build) => !around.need(&build.in_project(&project.root)),
            Needed::ByNothing => inuse::TELLS_PROGRAMS,
            Needed::ByAll => false,
        })
    };
    let (free, held) = apart(items, is_apart);
    HELD.keep(project.name.clone(), going(&held));
    let mut left = Look::left_alone(why.short, why.checked).left_alone;
    if let Some(left) = &mut left {
        left.services = why.services;
    }
    let mut look = Look::of(free);
    look.left_alone = left.filter(|_| held.iter().any(|item| item.bytes >= WORTH_LISTING));
    Ok(look)
}

/// The builds that can go though the project is in use, and all that can't.
fn apart(items: Vec<(Item, Needed)>, is_apart: impl Fn(&Needed) -> bool) -> (Vec<Item>, Vec<Item>) {
    let (free, held): (Vec<_>, Vec<_>) = items
        .into_iter()
        .partition(|(item, needed)| item.tick && item.bytes >= WORTH_LISTING && is_apart(needed));
    let items = |rows: Vec<(Item, Needed)>| rows.into_iter().map(|(item, _)| item).collect();
    (items(free), items(held))
}

/// Each build with what it's made of, and the packages, which go together.
fn items(project: &Project, found: Search) -> Vec<(Item, Needed)> {
    let used_at = found.used_at;
    let (built, packages): (Vec<Folder>, Vec<Folder>) = found
        .folders
        .into_iter()
        .partition(|folder| folder.kind == Kind::Build);
    let builds = builds::of(
        &project.root,
        built.iter().map(|folder| folder.path.clone()),
    );
    let own = |build: &Build| -> Vec<&Folder> {
        let is_own = |folder: &&Folder| build.folders.contains(&folder.path);
        built.iter().filter(is_own).collect()
    };
    let big = |build: &&Build| own(build).iter().map(|f| f.bytes).sum::<u64>() >= WORTH_LISTING;
    let is_one_of_many = builds.iter().filter(big).count() > 1;
    let trees = worktrees::inside(&project.name, &project.root);
    // A worktree inside the project takes what was built there with it.
    let within = |build: &Build| {
        let holds =
            |(tree, _): &&(PathBuf, String)| build.folders.iter().all(|f| f.starts_with(tree));
        trees.iter().find(holds).map(|(_, item)| item.clone())
    };
    let mut items: Vec<(Item, Needed)> = Vec::new();
    for build in builds {
        let folders = own(&build);
        let used_at = folders.iter().filter_map(|folder| folder.used_at).max();
        let item = Item {
            tick: unused_for(used_at, DAY) && !build.is_slow(),
            note: build
                .is_slow()
                .then(|| "Unity can take hours to make it again".into()),
            folder: is_one_of_many.then(|| build.key.clone()),
            within: within(&build),
            ..item(
                project,
                format!("build/{}/{}", project.name, build.key),
                Group::Build,
                &folders,
                used_at,
            )
        };
        let parts = cargo_parts::items(project, &build, &item);
        items.push((item, Needed::By(build)));
        items.extend(parts);
    }
    // For the owner to pick: until they are installed again, the project doesn't run.
    let folders: Vec<&Folder> = packages.iter().collect();
    let id = format!("packages/{}", project.name);
    let packages = item(project, id, Group::Packages, &folders, used_at);
    items.push((packages, Needed::ByAll));
    items
}

fn item(
    project: &Project,
    id: String,
    group: Group,
    folders: &[&Folder],
    used_at: Option<SystemTime>,
) -> Item {
    let parts: Vec<Part> = folders
        .iter()
        .map(|folder| Part {
            path: folder.path.to_string_lossy().into_owned(),
            bytes: folder.bytes,
        })
        .collect();
    let bytes = parts.iter().map(|part| part.bytes).sum();
    Item {
        project: Some(project.name.clone()),
        used_at: used_at.and_then(unix),
        parts,
        ..Item::new(id, group, project.label.clone(), bytes)
    }
}

/// The folders of the projects on this computer.
pub(super) fn roots() -> Result<Vec<PathBuf>, String> {
    let names = config::try_project_names()?;
    let roots = names.iter().map(|name| project_size::local_root(name));
    let mut roots: Vec<PathBuf> = roots
        .collect::<Result<Vec<_>, _>>()?
        .into_iter()
        .flatten()
        .collect();
    roots.sort_unstable();
    roots.dedup();
    Ok(roots)
}

/// Whether something uses the project `name`. Not one that isn't here any more.
pub(super) fn is_used(app: &AppHandle, name: &str) -> bool {
    project(name).is_some_and(|project| inuse::look(app, &project.root).is_some())
}

/// What would go from the project `name` once nothing uses it.
pub(super) fn size(name: &str) -> Result<u64, String> {
    HELD.try_get_or(name.to_string(), || {
        let Some((project, inside)) = find(name)? else {
            return Ok(0);
        };
        let items = items(&project, rebuildable::find(&project.root, &inside));
        Ok(going(items.iter().map(|(item, _)| item)))
    })
}

fn going<'a>(items: impl IntoIterator<Item = &'a Item>) -> u64 {
    let going: Vec<&Item> = items.into_iter().filter(|i| waiting::goes(i)).collect();
    bytes_of(&going)
}

/// Deletes the build `which` names, by its project and its key: "web/core/target",
/// or with a platform after it. With only a project it's all of them.
pub(super) fn clean_build(app: &AppHandle, which: &str) -> Result<Cleaned, String> {
    let Some((name, key)) = which.split_once('/') else {
        return clean(app, which, Kind::Build);
    };
    let Some((project, inside)) = find(name)? else {
        return Ok(Cleaned::default());
    };
    let root = &project.root;
    let all = builds::of(root, folders(&project, &inside, Kind::Build));
    let platform = all
        .iter()
        .find_map(|b| cargo_parts::platform_named(root, b, key));
    let platform_dir = platform.as_ref().map(|build| root.join(&build.folders[0]));
    let whole = all.into_iter().find(|build| build.key == key);
    let Some(build) = whole.or(platform) else {
        return Ok(Cleaned::default());
    };
    let act = |still_idle: &dyn Fn() -> Result<(), String>| {
        keep::ensure_allowed(&place_id(name), Some(root))?;
        let locks = platform_dir.as_deref().map(cargo_builds::lock_platform);
        let _locks = locks.transpose()?;
        remove(&project, build.folders.clone(), Kind::Build, still_idle)
    };
    // Someone may have built since the page looked.
    let is_old = || {
        let changed = build
            .folders
            .iter()
            .map(|f| rebuildable::last_change(&root.join(f)));
        unused_for(changed.max().flatten(), DAY)
    };
    let done = match inuse::look(app, root) {
        Some(why) if why.checked && is_old() => {
            inuse::while_apart(app, name, root, &build.in_project(root), act)
        }
        Some(why) => Err(why.said),
        None => inuse::while_idle(app, name, root, act),
    };
    // The whole folder is smaller by now.
    if let Some(target) = platform_dir.as_ref().and_then(|dir| dir.parent()) {
        SIZES.forget(&target.to_path_buf());
    }
    forget(name);
    done
}

pub(super) fn clean(app: &AppHandle, name: &str, kind: Kind) -> Result<Cleaned, String> {
    let Some((project, inside)) = find(name)? else {
        return Ok(Cleaned::default());
    };
    let done = inuse::while_idle(app, name, &project.root, |still_idle| {
        keep::ensure_allowed(&place_id(name), Some(&project.root))?;
        remove(&project, folders(&project, &inside, kind), kind, still_idle)
    });
    forget(name);
    done
}

/// What is known of its sizes isn't true any more.
fn forget(name: &str) {
    HELD.forget(&name.to_string());
    if let Ok(Some(root)) = project_size::local_root(name) {
        crate::copy_space::forget(&root);
    }
}

fn folders(project: &Project, inside: &[PathBuf], kind: Kind) -> Vec<PathBuf> {
    let (found, _) = rebuildable::locate(&project.root, inside);
    let own = found.into_iter().filter(|(_, found)| *found == kind);
    own.map(|(path, _)| path).collect()
}

/// Where packages go, the project's next Start installs them first.
fn remove(
    project: &Project,
    folders: Vec<PathBuf>,
    kind: Kind,
    still_idle: &dyn Fn() -> Result<(), String>,
) -> Result<Cleaned, String> {
    let apps = Cell::new(0);
    let folders: Vec<(PathBuf, u64)> = folders
        .into_iter()
        .map(|path| {
            let dir = project.root.join(&path);
            let measure = || foldersize::measure(&dir, &rebuildable::kept(&dir, kind)).bytes;
            let bytes = last_size(&dir, measure);
            (path, bytes)
        })
        .filter(|(_, bytes)| *bytes > 0)
        .collect();
    copy_reinstall::remember(&project.name, &project.root, &folders)?;
    let (freed, problem) = project_size::remove_each(folders, still_idle, |path| {
        let dir = project.root.join(path);
        let kept = rebuildable::kept(&dir, kind);
        releases::remove_around(&dir, &kept, &releases::delete)?;
        apps.set(apps.get() + releases::apps_in(&kept));
        Ok(())
    });
    Ok(Cleaned {
        freed,
        problem,
        kept: apps.get(),
    })
}

#[cfg(unix)]
pub(super) fn on_one_disk(a: &Path, b: &Path) -> bool {
    use std::os::unix::fs::MetadataExt;
    match (std::fs::metadata(a), std::fs::metadata(b)) {
        (Ok(a), Ok(b)) => a.dev() == b.dev(),
        _ => false,
    }
}

#[cfg(windows)]
pub(super) fn on_one_disk(a: &Path, b: &Path) -> bool {
    use std::path::{Component, Prefix};
    let drive = |path: &Path| match path.components().next()? {
        Component::Prefix(p) => match p.kind() {
            Prefix::Disk(d) | Prefix::VerbatimDisk(d) => Some(d.to_ascii_uppercase()),
            _ => None,
        },
        _ => None,
    };
    drive(a).is_some() && drive(a) == drive(b)
}

#[cfg(test)]
#[path = "projects_tests.rs"]
mod tests;
