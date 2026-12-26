//! "Clean this when it's free": places someone wanted clean while they were in
//! use. An agent between two answers doesn't use its project for a moment, so
//! nothing goes until a place has been free for a while. What is safe goes, and
//! what's ticked. The thread that cleans up by itself (auto.rs) looks at them.
use super::auto::{self, CHANGED_EVENT};
use super::history::{self, By, Gone};
use super::saved::Saved;
use super::{caches, folders, goes_with, picks, projects, runs, Item};
use crate::foldersize;
use crate::rt::AppHandle;
use std::collections::BTreeMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{Emitter, Listener};

const FREE_FOR: Duration = Duration::from_secs(10 * 60);
const LOOK_AGAIN: Duration = Duration::from_secs(5 * 60);

static WAITING: Saved<Vec<String>> = Saved::new("disk-waiting.json", "what lpm waits to clean");
/// Since when each place waited for has been free, and no agent did something there.
static FREE_SINCE: Mutex<BTreeMap<String, Instant>> = Mutex::new(BTreeMap::new());

fn change(place: &str, on: bool) -> Result<(), String> {
    WAITING.change(|all| {
        let mut all = all?;
        all.retain(|one| one != place);
        if on {
            all.push(place.to_string());
        }
        Ok(all)
    })
}

/// The places that are cleaned once nothing uses them.
#[tauri::command(async)]
pub fn disk_waiting() -> Result<Vec<String>, String> {
    WAITING.load()
}

/// Clean one of [`super::disk_places`] once nothing uses it, or don't after all.
#[tauri::command(async)]
pub fn disk_wait(app: AppHandle, place: String, on: bool) -> Result<(), String> {
    if is_used(&app, &place).is_none() {
        return Err(format!("lpm can't wait for the place {place:?}"));
    }
    change(&place, on)?;
    let _ = app.emit(CHANGED_EVENT, ());
    auto::nudge();
    Ok(())
}

/// Notes what agents do in the places waited for.
pub(super) fn listen(app: &AppHandle) {
    app.listen("status-changed", |event| {
        if FREE_SINCE.lock().unwrap().is_empty() {
            return;
        }
        if let Ok(project) = serde_json::from_str::<String>(event.payload()) {
            stirred(&format!("project/{project}"), Instant::now());
        }
    });
}

fn stirred(place: &str, now: Instant) {
    if let Some(since) = FREE_SINCE.lock().unwrap().get_mut(place) {
        *since = now;
    }
}

/// None for a place that lpm never leaves alone for being used.
fn is_used(app: &AppHandle, place: &str) -> Option<bool> {
    match place.split_once('/')? {
        ("project", name) => Some(projects::is_used(app, name)),
        ("cache", id) => Some(caches::is_used(id)),
        ("run", id) => Some(runs::is_used(id)),
        (folders::PREFIX, id) => Some(folders::is_used(id)),
        _ => None,
    }
}

/// One look at all of them; returns how soon to look again.
pub(super) fn tick(app: &AppHandle) -> Duration {
    let places = WAITING.load().unwrap_or_default();
    let is_waited_for = |place: &String| places.contains(place);
    FREE_SINCE.lock().unwrap().retain(|p, _| is_waited_for(p));
    for place in &places {
        let is_used = is_used(app, place).unwrap_or(false);
        if is_settled(place, is_used, Instant::now()) && foldersize::gently(|| clean(app, place)) {
            FREE_SINCE.lock().unwrap().remove(place);
            let _ = change(place, false);
            let _ = app.emit(CHANGED_EVENT, ());
        }
    }
    match WAITING.load().is_ok_and(|left| !left.is_empty()) {
        true => LOOK_AGAIN,
        false => Duration::MAX,
    }
}

/// Whether `place` has been free for long enough by `now`.
fn is_settled(place: &str, is_used: bool, now: Instant) -> bool {
    let mut free_since = FREE_SINCE.lock().unwrap();
    if is_used {
        free_since.remove(place);
        return false;
    }
    let since = *free_since.entry(place.to_string()).or_insert(now);
    now.saturating_duration_since(since) >= FREE_FOR
}

/// What goes from a place someone asked to clean: what lpm may take anyway,
/// however new it is, and what is ticked, but no work that is nowhere else.
pub(super) fn goes(item: &Item) -> bool {
    let is_asked = item.group.is_safe() || item.group == super::Group::Folders;
    item.busy.is_none() && !item.is_by_hand() && (is_asked || picks::has(item))
}

/// False when it's in use again by now.
fn clean(app: &AppHandle, place: &str) -> bool {
    let look = super::look(app, place).unwrap_or_default();
    if look.left_alone.is_some_and(|left| left.in_use) {
        return false;
    }
    let going: Vec<&Item> = look.items.iter().filter(|item| goes(item)).collect();
    let mut cleaned = Vec::new();
    for item in going.iter().filter(|item| !goes_with(item, &going)) {
        let done = super::clean(app, &item.id).unwrap_or_default();
        cleaned.push(Gone::new(item.group, &item.title(), done.freed));
    }
    let freed: u64 = cleaned.iter().map(|gone| gone.freed).sum();
    if freed > 0 {
        let name = look.items[0].name.clone();
        history::add(By::Lpm, cleaned);
        auto::say_waited(app, &name, freed);
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    const MINUTE: Duration = Duration::from_secs(60);

    #[test]
    fn work_that_is_nowhere_else_stays() {
        let folder = |only_here| Item {
            only_here,
            ..Item::new(
                "folder/1".into(),
                super::super::Group::Folders,
                "scratch",
                9,
            )
        };
        assert!(goes(&folder(false)) && !goes(&folder(true)));
    }

    #[test]
    fn a_place_is_cleaned_only_once_it_has_been_free_for_a_while() {
        let start = Instant::now();
        let settled =
            |is_used, minutes: u32| is_settled("cache/test-a", is_used, start + MINUTE * minutes);
        assert!(!settled(false, 0));
        assert!(!settled(false, 9));
        assert!(!settled(true, 9));
        assert!(!settled(false, 11), "it was used in between");
        assert!(!settled(false, 20));
        assert!(settled(false, 21));
    }

    #[test]
    fn an_agent_that_did_something_starts_the_wait_over() {
        let place = "project/test-b";
        let start = Instant::now();
        assert!(!is_settled(place, false, start));
        let stir = start + MINUTE * 8;
        stirred(place, stir);
        assert!(!is_settled(place, false, start + MINUTE * 12));
        assert!(is_settled(place, false, stir + FREE_FOR));
    }
}
