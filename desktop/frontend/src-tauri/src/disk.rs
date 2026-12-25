//! The Disk space page: what on this computer comes back by itself once it's
//! deleted, or hasn't been used for long, and deleting it. The page asks for the
//! places to look in, looks in each, then names the items to delete. It never
//! sends a path: each item is found again here, and checked again for use, right
//! before it goes.
use crate::rebuildable::Kind;
use crate::rt::AppHandle;
use crate::ttl_cache::TtlCache;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

pub(crate) mod auto;
mod caches;
pub(crate) mod cli;
mod docker;
mod emulators;
pub(crate) mod keep;
pub(crate) mod others;
mod previews;
mod projects;
mod runs;
mod runtimes;
mod simulators;
mod tools;

/// Less than this isn't worth a line.
const WORTH_LISTING: u64 = 1_000_000;
const DAY: Duration = Duration::from_secs(24 * 60 * 60);

/// What each folder took when it was last looked at, so that deleting it doesn't
/// go through all of it once more just to say what that freed.
static SIZES: TtlCache<PathBuf, u64> = TtlCache::new(Duration::from_secs(60 * 60));

/// Somewhere to look, named for the page while it does.
#[derive(Debug, PartialEq, Serialize)]
pub struct Place {
    id: String,
    name: String,
    /// The owner said never to clean it (keep.rs).
    kept: bool,
}

impl Place {
    fn new(id: impl Into<String>, name: impl Into<String>) -> Self {
        Place {
            id: id.into(),
            name: name.into(),
            kept: false,
        }
    }
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Group {
    Build,
    Packages,
    Runs,
    Caches,
    /// The pictures of their lock screen that simulators keep.
    Previews,
    Docker,
    Simulators,
    Emulators,
    /// The iOS versions simulators run.
    Runtimes,
    /// Simulators opened in the last month.
    Recent,
}

impl Group {
    /// As the page calls it (diskItems.ts).
    pub(crate) fn name(self) -> &'static str {
        match self {
            Group::Build => "Build files",
            Group::Packages => "Installed packages",
            Group::Runs => "Old test runs",
            Group::Caches => "Download caches",
            Group::Previews => "Simulator pictures",
            Group::Docker => "Docker build cache",
            Group::Simulators => "Unused simulators",
            Group::Emulators => "Unused Android emulators",
            Group::Runtimes => "Old iOS versions",
            Group::Recent => "Simulators you use",
        }
    }

    /// Whether lpm may pick from it by itself: all of it comes back when it's
    /// needed. The rest is for the owner to pick.
    pub(crate) fn is_safe(self) -> bool {
        matches!(self, Group::Build | Group::Runs | Group::Caches)
    }
}

/// A folder that goes with an item, as the page lists it.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Part {
    /// Relative to the project's folder.
    path: String,
    bytes: u64,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Item {
    id: String,
    group: Group,
    name: String,
    /// The project it's in, by name.
    project: Option<String>,
    bytes: u64,
    /// Unix seconds.
    used_at: Option<u64>,
    /// Whether the page picks it from the start.
    tick: bool,
    /// What exactly goes, biggest first, where one name stands for several folders.
    parts: Vec<Part>,
    /// The item that takes this one with it.
    within: Option<String>,
    /// What else to say about it: the simulators that stop working without it.
    note: Option<String>,
    /// Why it's only shown and can't go now: "Open now".
    busy: Option<String>,
}

impl Item {
    fn new(id: String, group: Group, name: impl Into<String>, bytes: u64) -> Self {
        Item {
            id,
            group,
            name: name.into(),
            project: None,
            bytes,
            used_at: None,
            tick: false,
            parts: Vec::new(),
            within: None,
            note: None,
            busy: None,
        }
    }
}

/// Why nothing in a place can go for now: "Its services are running".
#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LeftAlone {
    why: String,
    in_use: bool,
    /// The owner said never to clean it (keep.rs).
    kept: bool,
}

#[derive(Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Look {
    items: Vec<Item>,
    left_alone: Option<LeftAlone>,
}

impl Look {
    fn left_alone(why: impl Into<String>, in_use: bool) -> Self {
        Look {
            items: Vec::new(),
            left_alone: Some(LeftAlone {
                why: why.into(),
                in_use,
                kept: false,
            }),
        }
    }

    fn kept() -> Self {
        let mut look = Look::left_alone("You asked lpm never to clean this", false);
        if let Some(left) = &mut look.left_alone {
            left.kept = true;
        }
        look
    }

    fn of(items: impl IntoIterator<Item = Item>) -> Self {
        Look {
            items: items
                .into_iter()
                .filter(|item| item.bytes >= WORTH_LISTING)
                .collect(),
            left_alone: None,
        }
    }
}

#[derive(Debug, Default, PartialEq, Serialize)]
pub struct Cleaned {
    freed: u64,
    /// Why some or all of it is still there.
    problem: Option<String>,
    /// The finished apps that stay (releases.rs).
    kept: usize,
}

/// Where the page has to look: the simulators and emulators, Docker, then each
/// download cache, test run's folder and project here. The quickest come first,
/// so its list fills from the start.
#[tauri::command(async)]
pub fn disk_places() -> Result<Vec<Place>, String> {
    let mut places = simulators::places();
    places.extend(runtimes::places());
    places.extend(emulators::places());
    places.extend(docker::places());
    places.extend(caches::places());
    places.extend(runs::places());
    places.extend(previews::places());
    places.extend(projects::places()?);
    Ok(places)
}

/// What could go in a project that's in use, once nothing is: the page says it
/// beside the reason lpm leaves it alone.
#[tauri::command]
pub async fn disk_in_use_size(place: String) -> Result<u64, String> {
    in_background(move || match place.strip_prefix("project/") {
        Some(name) => projects::size(name),
        None => Ok(0),
    })
    .await
}

/// What can go in one of [`disk_places`].
#[tauri::command]
pub async fn disk_look(app: AppHandle, place: String) -> Result<Look, String> {
    in_background(move || look(&app, &place)).await
}

/// Delete one item [`disk_look`] listed.
#[tauri::command]
pub async fn disk_clean(app: AppHandle, item: String) -> Result<Cleaned, String> {
    in_background(move || clean(&app, &item)).await
}

/// Off the threads that answer every other command: going through a big project
/// takes many seconds.
async fn in_background<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|e| e.to_string())?
}

pub(crate) fn look(app: &AppHandle, place: &str) -> Result<Look, String> {
    match place.split_once('/') {
        Some(("project", name)) => projects::look(app, name),
        Some(("run", id)) => runs::look(id),
        Some(("cache", id)) => caches::look(id),
        None if place == simulators::PLACE => simulators::look(),
        None if place == runtimes::PLACE => runtimes::look(),
        None if place == emulators::PLACE => emulators::look(),
        None if place == previews::PLACE => previews::look(),
        None if place == docker::PLACE => docker::look(),
        _ => Err(format!("lpm doesn't know the place {place:?}")),
    }
}

pub(crate) fn clean(app: &AppHandle, item: &str) -> Result<Cleaned, String> {
    let freed = match item.split_once('/') {
        Some(("build", name)) => return projects::clean(app, name, Kind::Build),
        Some(("packages", name)) => return projects::clean(app, name, Kind::Packages),
        Some(("run", id)) => runs::clean(id)?,
        Some(("cache", id)) => caches::clean(id)?,
        Some(("simulator", udid)) => simulators::clean(udid)?,
        Some(("previews", udid)) => previews::clean(udid)?,
        Some(("runtime", id)) => runtimes::clean(id)?,
        Some(("emulator", name)) => emulators::clean(name)?,
        None if item == docker::PLACE => docker::clean()?,
        _ => return Err(format!("lpm doesn't know the item {item:?}")),
    };
    Ok(Cleaned {
        freed,
        ..Cleaned::default()
    })
}

/// What `folder` took at the last look, else what `measure` says now.
fn last_size(folder: &Path, measure: impl FnOnce() -> u64) -> u64 {
    let folder = folder.to_path_buf();
    let bytes = SIZES.get_or(folder.clone(), measure);
    SIZES.forget(&folder);
    bytes
}

/// Whether `at` is longer ago than `least`. Not when that can't be told.
fn unused_for(at: Option<SystemTime>, least: Duration) -> bool {
    at.and_then(|at| at.elapsed().ok())
        .is_some_and(|ago| ago > least)
}

fn unix(at: SystemTime) -> Option<u64> {
    at.duration_since(SystemTime::UNIX_EPOCH)
        .ok()
        .map(|since| since.as_secs())
}

/// Whether `path` is a folder itself, not a link to one.
fn is_real_dir(path: &Path) -> bool {
    std::fs::symlink_metadata(path).is_ok_and(|meta| meta.is_dir())
}
