//! The Disk space page: what on this computer comes back by itself once it's
//! deleted, or hasn't been used for long, and deleting it. The page asks for the
//! places to look in, looks in each, then names the items to delete. It never
//! sends a path: each item is found again here, and checked again for use, right
//! before it goes.
use crate::project_size;
use crate::rebuildable::Kind;
use crate::rt::AppHandle;
use crate::ttl_cache::TtlCache;
pub use group::Group;
use history::{By, Gone};
use measures::{at_unix, is_real_dir, last_size, unix, unused_for, whole_size};
use projects::cargo_parts;
use serde::Serialize;
use std::path::PathBuf;
use std::time::Duration;

mod agent_versions;
mod android_parts;
pub(crate) mod auto;
mod builds;
mod cache_list;
mod caches;
mod cargo_builds;
pub(crate) mod cli;
mod docker;
mod emptied;
mod emulators;
pub(crate) mod folders;
mod group;
pub(crate) mod history;
pub(crate) mod keep;
pub(crate) mod largest;
mod leftovers;
mod measures;
mod mentions;
mod npx;
pub(crate) mod others;
pub(crate) mod outlook;
pub(crate) mod phone;
pub(crate) mod picks;
mod previews;
mod projects;
mod prunes;
pub(crate) mod reset;
pub(crate) mod run_trim;
pub(crate) mod runs;
mod runtimes;
pub(crate) mod saved;
pub(crate) mod simulator_apps;
mod simulators;
pub(crate) mod sizes;
mod strays;
mod tools;
pub(crate) mod waiting;
pub(crate) mod worktrees;
mod xcode;

/// Less than this isn't worth a line.
const WORTH_LISTING: u64 = 1_000_000;
/// The same where there can be many small ones.
const WORTH_A_ROW: u64 = 50_000_000;
const DAY: Duration = Duration::from_secs(24 * 60 * 60);

/// What each folder took when it was last looked at, so that deleting it doesn't
/// go through all of it once more just to say what that freed.
static SIZES: TtlCache<PathBuf, u64> = TtlCache::new(Duration::from_secs(60 * 60));

/// Somewhere to look, named for the page while it does.
#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Place {
    id: String,
    name: String,
    /// The owner said never to clean it (keep.rs).
    kept: bool,
    /// Nothing in it comes back by itself.
    for_good: bool,
}

impl Place {
    fn new(id: impl Into<String>, name: impl Into<String>) -> Self {
        Place {
            id: id.into(),
            name: name.into(),
            kept: false,
            for_good: false,
        }
    }

    fn for_good(id: impl Into<String>, name: impl Into<String>) -> Self {
        Place {
            for_good: true,
            ..Place::new(id, name)
        }
    }
}

/// A folder that goes with an item, as the page lists it.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Part {
    /// Relative to the project's folder.
    path: String,
    bytes: u64,
}

/// How much of an item wasn't used for so many days.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Aged {
    days: u64,
    bytes: u64,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Item {
    id: String,
    group: Group,
    name: String,
    /// Which one it is where `name` alone doesn't say: "core/target".
    folder: Option<String>,
    /// The project it's in, by name.
    project: Option<String>,
    bytes: u64,
    /// Unix seconds.
    used_at: Option<u64>,
    /// When lpm last emptied a download cache, in Unix seconds.
    emptied_at: Option<u64>,
    /// Whether lpm picks it, until the owner says otherwise (picks.rs).
    tick: bool,
    /// What exactly goes, biggest first, where one name stands for several folders.
    parts: Vec<Part>,
    /// Where only a part of it is old: lpm by itself cleans no more than nothing used
    /// for the days the owner chose (auto/plan.rs).
    aged: Vec<Aged>,
    /// The item that takes this one with it.
    within: Option<String>,
    /// What else to say about it: the simulators that stop working without it.
    note: Option<String>,
    /// It may hold work that is nowhere else, so it goes only by hand.
    only_here: bool,
    /// Why it's only shown and can't go now: "Open now".
    busy: Option<String>,
    /// The folder `parts` are in, when it isn't a project's.
    root: Option<String>,
}

impl Item {
    fn new(id: String, group: Group, name: impl Into<String>, bytes: u64) -> Self {
        Item {
            id,
            group,
            name: name.into(),
            folder: None,
            project: None,
            bytes,
            used_at: None,
            emptied_at: None,
            tick: false,
            parts: Vec::new(),
            aged: Vec::new(),
            within: None,
            note: None,
            only_here: false,
            busy: None,
            root: None,
        }
    }

    /// Whether lpm never cleans it by itself, whatever the owner ticked and allowed.
    fn is_by_hand(&self) -> bool {
        self.only_here || self.group.is_by_hand()
    }

    /// What it's called where its row isn't there to look at.
    fn title(&self) -> String {
        match &self.folder {
            Some(folder) => format!("{} · {folder}", self.name),
            None => self.name.clone(),
        }
    }
}

/// Whether one of `items` takes `item` with it.
fn goes_with(item: &Item, items: &[&Item]) -> bool {
    let is_in = |id: &String| items.iter().any(|one| one.id == *id);
    item.within.as_ref().is_some_and(is_in)
}

/// What `items` take: a part of another one of them counts once.
fn bytes_of(items: &[&Item]) -> u64 {
    let own = items.iter().filter(|item| !goes_with(item, items));
    own.map(|item| item.bytes).sum()
}

/// Why what isn't listed of a place can't go for now: "Its services are running".
#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LeftAlone {
    why: String,
    in_use: bool,
    /// The owner said never to clean it (keep.rs).
    kept: bool,
    /// The projects whose services are all that uses it.
    services: Vec<String>,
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
                services: Vec::new(),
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

impl Cleaned {
    fn all(freed: u64) -> Self {
        Cleaned {
            freed,
            ..Cleaned::default()
        }
    }

    /// Keeps what has to be known of `item` from here on.
    fn noted(self, item: &str) -> Self {
        picks::forget_gone(item);
        sizes::cleaned(item, self.freed);
        self
    }
}

/// Where the page has to look: the simulators and emulators, Docker, then each
/// download cache, test run's folder, leftover worktree and project here, and what
/// is outside them. The quickest come first, so its list fills from the start.
#[tauri::command(async)]
pub fn disk_places() -> Result<Vec<Place>, String> {
    let mut places = simulators::places();
    places.extend(runtimes::places());
    places.extend(emulators::places());
    places.extend(docker::places());
    places.extend(agent_versions::places());
    places.extend(android_parts::places());
    places.extend(caches::places());
    places.extend(runs::places());
    places.extend(folders::places());
    places.extend(previews::places());
    places.extend(leftovers::places());
    places.extend(worktrees::places()?);
    places.extend(projects::places()?);
    places.push(strays::place());
    Ok(places)
}

/// What would go from a place that's in use, cleaned once nothing uses it
/// (waiting.rs): the page says it beside the reason lpm leaves it alone.
#[tauri::command]
pub async fn disk_in_use_size(place: String) -> Result<u64, String> {
    in_background(move || match place.split_once('/') {
        Some(("project", name)) => projects::size(name),
        Some(("cache", id)) => Ok(caches::size(id)),
        _ => Ok(0),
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

/// Delete only what of `item` nothing used for so many days (`Item::aged`).
#[tauri::command]
pub async fn disk_clean_unused(
    app: AppHandle,
    item: String,
    days: u64,
) -> Result<Cleaned, String> {
    in_background(move || clean_unused(&app, &item, days)).await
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
        Some((folders::PREFIX, id)) => folders::look(id),
        Some((worktrees::PLACE, project)) => worktrees::look(project),
        Some((previews::PLACE, udid)) => previews::look_at(udid),
        None if place == agent_versions::PLACE => agent_versions::look(),
        None if place == android_parts::PLACE => android_parts::look(),
        None if place == simulators::PLACE => simulators::look(),
        None if place == runtimes::PLACE => runtimes::look(),
        None if place == emulators::PLACE => emulators::look(),
        None if place == previews::PLACE => previews::look(),
        None if place == leftovers::PLACE => leftovers::look(),
        None if place == docker::PLACE => docker::look(),
        None if place == strays::PLACE => strays::look(),
        _ => Err(format!("lpm doesn't know the place {place:?}")),
    }
}

pub(crate) fn clean(app: &AppHandle, item: &str) -> Result<Cleaned, String> {
    let done = clean_item(app, item);
    auto::room::look(app, false);
    done
}

fn clean_item(app: &AppHandle, item: &str) -> Result<Cleaned, String> {
    let done = match item.split_once('/') {
        Some(("build", which)) if cargo_parts::is_old(which) => {
            cargo_parts::clean_old(app, which, 1)?
        }
        Some(("build", which)) => projects::clean_build(app, which)?,
        Some(("packages", name)) => projects::clean(app, name, Kind::Packages)?,
        _ => Cleaned::all(clean_whole(item)?),
    };
    Ok(done.noted(item))
}

/// Deletes only what of `item` nothing used for so many days (`Item::aged`).
fn clean_unused(app: &AppHandle, item: &str, days: u64) -> Result<Cleaned, String> {
    let done = clean_aged(app, item, days);
    auto::room::look(app, false);
    done
}

fn clean_aged(app: &AppHandle, item: &str, days: u64) -> Result<Cleaned, String> {
    if days == 0 {
        return Err("That would be all of it.".into());
    }
    let done = match item.split_once('/') {
        None if item == docker::PLACE => Cleaned::all(docker::clean_unused(days)?),
        Some(("build", which)) if cargo_parts::is_old(which) => {
            cargo_parts::clean_old(app, which, days)?
        }
        _ => return Err(format!("lpm can't clean only a part of {item:?}")),
    };
    Ok(done.noted(item))
}

/// Everything that comes back in the project `name`, for the window about a copy.
/// An error says when some of it went all the same.
pub(crate) fn clean_project(app: &AppHandle, name: &str) -> Result<u64, String> {
    let label = crate::config::project_display_name(name);
    let (mut gone, mut problem) = (Vec::new(), None);
    for (kind, group) in [("build", Group::Build), ("packages", Group::Packages)] {
        let done = clean(app, &format!("{kind}/{name}")).unwrap_or_else(|why| Cleaned {
            problem: Some(why),
            ..Cleaned::default()
        });
        gone.push(Gone::new(group, &label, done.freed));
        problem = done.problem;
        if problem.is_some() {
            break;
        }
    }
    let freed = gone.iter().map(|gone| gone.freed).sum();
    history::add(By::You, gone);
    project_size::outcome(freed, problem)
}

/// Deletes an item that goes all at once or not at all; returns what that freed.
fn clean_whole(item: &str) -> Result<u64, String> {
    match item.split_once('/') {
        Some(("run", id)) => runs::clean(id),
        Some(("cache", id)) => caches::clean(id),
        Some((simulators::PREFIX, udid)) => simulators::clean(udid),
        Some((previews::PLACE, udid)) => previews::clean(udid),
        Some((leftovers::PLACE, which)) => leftovers::clean(which),
        Some(("runtime", id)) => runtimes::clean(id),
        Some(("emulator", name)) => emulators::clean(name),
        Some(("version", id)) => agent_versions::clean(id),
        Some(("android", package)) => android_parts::clean(package),
        Some((folders::PREFIX, id)) => folders::clean(id),
        Some((worktrees::PREFIX, which)) => worktrees::clean(which),
        Some((strays::PREFIX, key)) => strays::clean(key),
        None if item == docker::PLACE => docker::clean(),
        _ => Err(format!("lpm doesn't know the item {item:?}")),
    }
}
