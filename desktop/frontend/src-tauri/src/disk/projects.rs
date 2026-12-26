//! What a project's builds and installs left in its folder. A copy or a worktree
//! is a project like any other.
use super::{
    keep, last_size, unix, unused_for, waiting, Cleaned, Group, Item, Look, Part, Place, DAY, SIZES,
};
use crate::rebuildable::{self, Kind, Search};
use crate::rt::AppHandle;
use crate::{config, copy_reinstall, foldersize, inuse, project_size, releases};
use std::cell::Cell;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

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

fn place_id(name: &str) -> String {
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
    if let Some(why) = inuse::look(app, &project.root) {
        return Ok(Look::left_alone(why.short, why.checked));
    }
    let found = rebuildable::find(&project.root, &inside);
    for folder in &found.folders {
        SIZES.keep(project.root.join(&folder.path), folder.bytes);
    }
    Ok(Look::of(items(&project, found)))
}

fn items(project: &Project, found: Search) -> [Item; 2] {
    let item = |kind: Kind| {
        let (group, id) = match kind {
            Kind::Build => (Group::Build, "build"),
            Kind::Packages => (Group::Packages, "packages"),
        };
        let own = found.folders.iter().filter(|folder| folder.kind == kind);
        let parts: Vec<Part> = own
            .map(|folder| Part {
                path: folder.path.to_string_lossy().into_owned(),
                bytes: folder.bytes,
            })
            .collect();
        let id = format!("{id}/{}", project.name);
        let bytes = parts.iter().map(|part| part.bytes).sum();
        Item {
            project: Some(project.name.clone()),
            used_at: found.used_at.and_then(unix),
            tick: is_ticked(kind, found.used_at),
            parts,
            ..Item::new(id, group, project.label.clone(), bytes)
        }
    };
    [item(Kind::Build), item(Kind::Packages)]
}

/// Whether something uses the project `name`. Not one that isn't here any more.
pub(super) fn is_used(app: &AppHandle, name: &str) -> bool {
    project(name).is_some_and(|project| inuse::look(app, &project.root).is_some())
}

/// What would go from the project `name` once nothing uses it.
pub(super) fn size(name: &str) -> Result<u64, String> {
    let Some((project, inside)) = find(name)? else {
        return Ok(0);
    };
    let found = rebuildable::find(&project.root, &inside);
    let items = items(&project, found);
    let going = items.iter().filter(|item| waiting::goes(item));
    Ok(going.map(|item| item.bytes).sum())
}

/// Packages are for the owner to pick: until they are installed again, the
/// project doesn't run.
fn is_ticked(kind: Kind, used_at: Option<SystemTime>) -> bool {
    kind == Kind::Build && unused_for(used_at, DAY)
}

pub(super) fn clean(app: &AppHandle, name: &str, kind: Kind) -> Result<Cleaned, String> {
    let Some((project, inside)) = find(name)? else {
        return Ok(Cleaned::default());
    };
    let done = inuse::while_idle(app, name, &project.root, |still_idle| {
        keep::ensure_allowed(&place_id(name), Some(&project.root))?;
        remove(&project, &inside, kind, still_idle)
    });
    if let Ok(Some(root)) = project_size::local_root(name) {
        crate::copy_space::forget(&root);
    }
    done
}

/// Where packages go, the project's next Start installs them first.
fn remove(
    project: &Project,
    inside: &[PathBuf],
    kind: Kind,
    still_idle: &dyn Fn() -> Result<(), String>,
) -> Result<Cleaned, String> {
    let apps = Cell::new(0);
    let folders: Vec<(PathBuf, u64)> = rebuildable::locate(&project.root, inside)
        .0
        .into_iter()
        .filter(|(_, found)| *found == kind)
        .map(|(path, _)| {
            let dir = project.root.join(&path);
            let measure = || foldersize::measure(&dir, &rebuildable::kept(&dir, kind)).bytes;
            let bytes = last_size(&dir, measure);
            (path, bytes)
        })
        .filter(|(_, bytes)| *bytes > 0)
        .collect();
    copy_reinstall::remember(&project.name, &folders)?;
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
