//! Freeing space from a phone while this computer is low: what lpm ticks by itself
//! under the page's "Safe to clean", all of which comes back when it's needed. It is
//! added up first, so the phone can ask with the number, and what goes is found and
//! checked for use again right before it does.
use super::history::{self, By, Gone, Past};
use super::{auto, bytes_of, cli, goes_with, picks, strays, Cleaned, Group, Item, Look, Place};
use crate::keepawake_hold::{self, Flags};
use crate::rt::AppHandle;
use crate::{diskspace, foldersize};
use serde_json::{json, Value};
use std::sync::Mutex;
use tauri::Emitter;

/// Less than this isn't worth a button.
const WORTH_FREEING: u64 = auto::GB / 2;
/// Seconds after which what could go is added up again.
const STALE_AFTER: u64 = 30 * 60;

#[derive(Default)]
struct Phone {
    counting: bool,
    found: Option<Found>,
    step: Option<Step>,
    done: Option<Done>,
}

static PHONE: Mutex<Phone> = Mutex::new(Phone {
    counting: false,
    found: None,
    step: None,
    done: None,
});

/// What could go, when it was added up.
#[derive(Clone, Debug, Default, PartialEq)]
struct Found {
    at: u64,
    bytes: u64,
    /// The biggest first.
    groups: Vec<(Group, u64)>,
    /// By place, so one look there does for all of its items.
    items: Vec<(String, Vec<String>)>,
}

#[derive(Clone, Debug, Default, PartialEq)]
struct Step {
    freed: u64,
    of: u64,
    name: String,
}

#[derive(Clone, Debug, Default, PartialEq)]
struct Done {
    freed: u64,
    problem: Option<String>,
}

struct Disk<'a> {
    look: &'a dyn Fn(&str) -> Look,
    picked: &'a dyn Fn(&Item) -> bool,
    clean: &'a dyn Fn(&str) -> Result<Cleaned, String>,
}

/// The `disk` a phone gets (mobile/PROTOCOL.md).
pub(crate) fn wire() -> Value {
    let space = diskspace::machine_disk_space();
    let phone = PHONE.lock().unwrap();
    let mut state = told(&phone, auto::room::disk_low().is_some());
    state["free"] = json!(space.as_ref().map(|space| space.free));
    state["total"] = json!(space.as_ref().map(|space| space.total));
    state
}

fn told(phone: &Phone, low: bool) -> Value {
    let comes_back = phone.found.as_ref().map(|found| {
        let worth = found.bytes >= WORTH_FREEING;
        let groups = found.groups.iter().filter(|_| worth);
        let groups: Vec<Value> = groups
            .map(|(group, bytes)| json!({ "name": group.name(), "bytes": bytes }))
            .collect();
        json!({ "bytes": if worth { found.bytes } else { 0 }, "groups": groups })
    });
    json!({
        "low": low,
        "comesBack": comes_back,
        "cleaning": phone.step.as_ref().map(|step| {
            json!({ "freed": step.freed, "of": step.of, "name": step.name })
        }),
        "cleaned": phone.done.as_ref().map(|done| {
            json!({ "freed": done.freed, "problem": done.problem })
        }),
    })
}

fn is_due(phone: &Phone, low: bool, now: u64) -> bool {
    let is_fresh = |found: &Found| now.saturating_sub(found.at) < STALE_AFTER;
    low && !phone.counting && phone.step.is_none() && !phone.found.as_ref().is_some_and(is_fresh)
}

/// Adds up what could go, on a thread of its own, while the disk is low and that
/// isn't known. `changed` once it is.
pub(crate) fn count(app: &AppHandle, changed: impl Fn() + Send + 'static) {
    let low = auto::room::disk_low().is_some();
    {
        let mut phone = PHONE.lock().unwrap();
        if !is_due(&phone, low, auto::now()) {
            return;
        }
        phone.counting = true;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        let look = |place: &str| super::look(&app, place).unwrap_or_default();
        let found = foldersize::gently(|| {
            let places = super::disk_places().unwrap_or_default();
            add_up(&places, &look, &picks::has)
        });
        {
            let mut phone = PHONE.lock().unwrap();
            phone.counting = false;
            phone.found = Some(Found {
                at: auto::now(),
                ..found
            });
        }
        changed();
    });
}

/// Frees what [`count`] found. `changed` after each step.
pub(crate) fn free(app: &AppHandle, changed: impl Fn() + Send + 'static) -> Result<(), String> {
    let found = {
        let mut phone = PHONE.lock().unwrap();
        if phone.step.is_some() {
            return Ok(());
        }
        let found = phone.found.take_if(|found| found.bytes >= WORTH_FREEING);
        let found = found.ok_or("There is nothing left that comes back by itself.")?;
        phone.done = None;
        phone.step = Some(Step {
            of: found.bytes,
            ..Step::default()
        });
        found
    };
    let app = app.clone();
    std::thread::spawn(move || {
        let at = auto::now();
        let mut awake = keepawake_hold::acquire(Flags::default());
        let disk = Disk {
            look: &|place| super::look(&app, place).unwrap_or_default(),
            picked: &picks::has,
            clean: &|item| super::clean(&app, item),
        };
        let mut gone = Vec::new();
        let turn = cli::only_one();
        let had_its_turn = turn.is_ok();
        let done = match turn {
            Ok(_one) => take(&found, &disk, &mut |step, took| {
                if let Some(hold) = awake.as_mut() {
                    hold.refresh();
                }
                if let Some(took) = took {
                    gone.push(took);
                    let _ = history::note(Past {
                        at,
                        by: By::Phone,
                        cleaned: gone.clone(),
                    });
                }
                PHONE.lock().unwrap().step = Some(step.clone());
                changed();
            }),
            Err(_) => Done {
                freed: 0,
                problem: Some("It is being cleaned up already. Try again in a moment.".into()),
            },
        };
        let freed = done.freed;
        {
            let mut phone = PHONE.lock().unwrap();
            phone.step = None;
            phone.done = Some(done);
            if !had_its_turn {
                phone.found = Some(found);
            }
        }
        let _ = app.emit(auto::CHANGED_EVENT, ());
        changed();
        if freed > 0 {
            auto::say_freed_from_phone(&app, freed);
        }
    });
    Ok(())
}

/// What lpm may take by itself: ticked, safe, and not in use.
fn going<'a>(items: &'a [Item], picked: &dyn Fn(&Item) -> bool) -> Vec<&'a Item> {
    let goes = |item: &&Item| item.group.is_safe() && item.busy.is_none() && picked(item);
    let all: Vec<&Item> = items.iter().filter(goes).collect();
    let is_apart = |item: &&Item| !goes_with(item, &all);
    all.iter().copied().filter(is_apart).collect()
}

fn add_up(places: &[Place], look: &dyn Fn(&str) -> Look, picked: &dyn Fn(&Item) -> bool) -> Found {
    let mut found = Found::default();
    let may_go = |place: &&Place| !place.for_good && !place.kept && place.id != strays::PLACE;
    for place in places.iter().filter(may_go) {
        let look = look(&place.id);
        let items = going(&look.items, picked);
        if items.is_empty() {
            continue;
        }
        found.bytes += bytes_of(&items);
        for item in &items {
            match found.groups.iter_mut().find(|(own, _)| *own == item.group) {
                Some((_, bytes)) => *bytes += item.bytes,
                None => found.groups.push((item.group, item.bytes)),
            }
        }
        let ids = items.iter().map(|item| item.id.clone()).collect();
        found.items.push((place.id.clone(), ids));
    }
    found
        .groups
        .sort_by_key(|(_, bytes)| std::cmp::Reverse(*bytes));
    found
}

/// Takes what was found and may still go. `on_step` hears of each item before it
/// goes, and what it freed after.
fn take(found: &Found, disk: &Disk, on_step: &mut dyn FnMut(&Step, Option<Gone>)) -> Done {
    let mut done = Done::default();
    let mut step = Step {
        of: found.bytes,
        ..Step::default()
    };
    for (place, ids) in &found.items {
        let look = (disk.look)(place);
        for item in going(&look.items, disk.picked) {
            if !ids.contains(&item.id) {
                continue;
            }
            step.name = item.title();
            on_step(&step, None);
            let cleaned = (disk.clean)(&item.id).unwrap_or_else(|why| Cleaned {
                problem: Some(why),
                ..Cleaned::default()
            });
            done.freed += cleaned.freed;
            step.freed = done.freed;
            if cleaned.problem.is_some() {
                done.problem = cleaned.problem;
            }
            on_step(
                &step,
                Some(Gone::new(item.group, &item.title(), cleaned.freed)),
            );
        }
    }
    done
}

#[cfg(test)]
#[path = "phone_tests.rs"]
mod tests;
