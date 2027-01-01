//! `disk --request-hex=<JSON>`: `lpm disk` and `lpm disk clean`. The CLI names
//! items, never a path, and only what is ticked under the page's "Safe to clean"
//! goes: a place is looked at again right before its items go. Every step goes out
//! as a `PROGRESS <JSON>` line, so a CLI that is gone stops it after the item it is
//! on.
use super::history::{self, By, Gone, Past};
use super::{
    bytes_of, goes_with, keep, picks, previews, projects, Cleaned, Group, Item, Look, Place,
};
use crate::refusal::Refusal;
use crate::rt::AppHandle;
use serde::Deserialize;
use serde_json::{json, Value};
use std::io::{self, Write};
use std::sync::{Mutex, MutexGuard, TryLockError};

static CLEANING: Mutex<()> = Mutex::new(());

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase")]
enum Ask {
    /// What can go: everywhere, or only where `items` (names or ids) are.
    Look {
        #[serde(default)]
        items: Vec<String>,
    },
    /// Delete these, by id.
    Clean { items: Vec<String> },
}

struct Disk<'a> {
    look: &'a dyn Fn(&str) -> Result<Look, String>,
    picked: &'a dyn Fn(&Item) -> bool,
    clean: &'a dyn Fn(&str) -> Result<Cleaned, String>,
    /// Remembers what one `lpm disk clean` took so far.
    note: &'a dyn Fn(&[Gone]),
}

pub(crate) fn cmd_disk(args: &[String], app: &AppHandle, w: &mut impl Write) -> io::Result<()> {
    let at = super::auto::now();
    let disk = Disk {
        look: &|place| super::look(app, place),
        picked: &picks::has,
        clean: &|item| super::clean(app, item),
        note: &|cleaned| {
            let _ = history::note(Past {
                at,
                by: By::Command,
                cleaned: cleaned.to_vec(),
            });
        },
    };
    let (_, options) = crate::socketsrv::parse_options(args);
    let ask = options
        .get("request")
        .and_then(|request| serde_json::from_str(request).ok());
    let mut reply = match ask {
        Some(Ask::Look { items }) => match super::disk_places() {
            Ok(places) => look_in(&around(places, &items), &disk, w)?,
            Err(why) => Refusal::from(why).reply(),
        },
        Some(Ask::Clean { items }) => match only_one() {
            Ok(_one) => clean_each(&items, &disk, w)?,
            Err(why) => Refusal::from(why).reply(),
        },
        None => Refusal::usage("usage: disk --request-hex=<JSON>").reply(),
    };
    if let Some(space) = crate::diskspace::machine_disk_space() {
        reply["space"] = json!({
            "free": space.free,
            "total": space.total,
            "fullInDays": super::outlook::disk_outlook().full_in_days,
        });
    }
    writeln!(w, "{reply}")
}

pub(super) fn only_one() -> Result<MutexGuard<'static, ()>, &'static str> {
    match CLEANING.try_lock() {
        Ok(one) => Ok(one),
        Err(TryLockError::Poisoned(one)) => Ok(one.into_inner()),
        Err(TryLockError::WouldBlock) => {
            Err("Another `lpm disk clean` is still going. Try again once it's done.")
        }
    }
}

fn tell(w: &mut impl Write, step: Value) -> io::Result<()> {
    writeln!(w, "PROGRESS {step}")?;
    w.flush()
}

/// Where to look for an item again. None for what only the page cleans.
fn place_of(item: &str) -> Option<String> {
    match item.split_once('/')? {
        ("build" | "packages", which) => {
            let name = which.split_once('/').map_or(which, |(name, _)| name);
            Some(projects::place_id(name))
        }
        ("run" | "cache" | previews::PLACE, _) => Some(item.into()),
        _ => None,
    }
}

/// The places to look in for `items`: all of them once one could be anywhere.
fn around(places: Vec<Place>, items: &[String]) -> Vec<Place> {
    let is_in = |item: &String, place: &Place| {
        place_of(item).as_ref() == Some(&place.id)
            || item
                .split_once('/')
                .is_some_and(|(kind, _)| kind == place.id)
            || keep::is_in(&place.id, item)
            || place.name.eq_ignore_ascii_case(item)
            || place
                .name
                .split_once(" · ")
                .is_some_and(|(name, _)| name.eq_ignore_ascii_case(item))
            || place.id.strip_prefix("project/") == Some(item)
    };
    let everywhere = items
        .iter()
        .any(|item| !places.iter().any(|place| is_in(item, place)));
    if items.is_empty() || everywhere {
        return places;
    }
    places
        .into_iter()
        .filter(|place| items.iter().any(|item| is_in(item, place)))
        .collect()
}

/// What `lpm disk clean` may take: what is ticked where all of it is safe.
fn goes(item: &Item, disk: &Disk) -> bool {
    item.group.is_safe() && item.busy.is_none() && (disk.picked)(item)
}

/// Whether it only stays because the owner unticked it.
fn is_unticked(item: &Item, disk: &Disk) -> bool {
    item.group.is_safe() && item.tick && !(disk.picked)(item)
}

fn look_in(places: &[Place], disk: &Disk, w: &mut impl Write) -> io::Result<Value> {
    let (mut items, mut left, mut problems) = (Vec::new(), Vec::new(), Vec::new());
    for (at, place) in places.iter().enumerate() {
        tell(
            w,
            json!({ "checking": place.name, "nth": at + 1, "of": places.len() }),
        )?;
        match (disk.look)(&place.id) {
            Ok(look) => {
                items.extend(look.items);
                left.extend(look.left_alone.map(|left| {
                    let mut row = json!(left);
                    row["id"] = json!(place.id);
                    row["name"] = json!(place.name);
                    row
                }));
            }
            Err(why) => problems.push(json!({ "name": place.name, "problem": why })),
        }
    }
    Ok(
        json!({ "ok": true, "groups": grouped(items, disk), "leftAlone": left, "problems": problems }),
    )
}

/// The groups that have something in them, the safe ones first and the ones that
/// can't be restored last, biggest first as on the page, and so are the items in
/// each. What a ticked one takes with it isn't listed as well.
fn grouped(items: Vec<Item>, disk: &Disk) -> Vec<Value> {
    let going: Vec<&Item> = items.iter().filter(|item| goes(item, disk)).collect();
    let is_apart = |item: &&Item| !goes_with(item, &going);
    let mut listed: Vec<&Item> = items.iter().filter(is_apart).collect();
    listed.sort_by_key(|item| (item.group.rank(), std::cmp::Reverse(item.bytes)));
    let mut groups: Vec<&[&Item]> = listed.chunk_by(|a, b| a.group == b.group).collect();
    groups.sort_by_key(|own| {
        let group = own[0].group;
        let bytes = std::cmp::Reverse(bytes_of(own));
        (!group.is_safe(), group.is_for_good(), bytes)
    });
    groups
        .into_iter()
        .map(|own| {
            let group: Group = own[0].group;
            let rows: Vec<Value> = own
                .iter()
                .map(|item| {
                    let mut row = json!(item);
                    row["tick"] = json!(goes(item, disk));
                    if is_unticked(item, disk) {
                        row["unticked"] = json!(true);
                    }
                    row
                })
                .collect();
            json!({
                "id": group, "name": group.name(), "safe": group.is_safe(),
                "bytes": bytes_of(own), "items": rows,
            })
        })
        .collect()
}

/// A place, and what a look there found.
type Looked = Option<(String, Look)>;

fn clean_each(items: &[String], disk: &Disk, w: &mut impl Write) -> io::Result<Value> {
    let mut rows = vec![Value::Null; items.len()];
    let (mut looked, mut gone, mut freed) = (Looked::None, Vec::new(), 0);
    for (nth, at) in by_place(items).into_iter().enumerate() {
        let item = &items[at];
        tell(
            w,
            json!({ "cleaning": item, "nth": nth + 1, "of": items.len() }),
        )?;
        let done = clean_one(item, disk, &mut looked, &mut gone).unwrap_or_else(|why| Cleaned {
            problem: Some(why),
            ..Cleaned::default()
        });
        freed += done.freed;
        (disk.note)(&gone);
        let mut row = json!(done);
        row["id"] = json!(item);
        tell(w, json!({ "cleaned": row }))?;
        rows[at] = row;
    }
    Ok(json!({ "ok": true, "freed": freed, "items": rows }))
}

/// Which of `items` to clean first, second and so on: those of one place one after
/// another, so that one look there does for all. Each build of a project is an item,
/// and a look goes through the whole project.
fn by_place(items: &[String]) -> Vec<usize> {
    let first = |place| items.iter().position(|item| place_of(item) == place);
    let mut order: Vec<usize> = (0..items.len()).collect();
    order.sort_by_cached_key(|at| first(place_of(&items[*at])));
    order
}

fn clean_one(
    id: &str,
    disk: &Disk,
    looked: &mut Looked,
    gone: &mut Vec<Gone>,
) -> Result<Cleaned, String> {
    let only_the_page = || "Only the Disk space page in lpm can clean this.".to_string();
    let place = place_of(id).ok_or_else(only_the_page)?;
    let (_, look) = match looked.take().filter(|(at, _)| *at == place) {
        Some(same) => looked.insert(same),
        None => {
            let look = (disk.look)(&place)?;
            looked.insert((place, look))
        }
    };
    let Some(item) = look.items.iter().find(|item| item.id == id) else {
        return match &look.left_alone {
            Some(left) => Err(format!("lpm leaves it alone: {}.", left.why)),
            None => Ok(Cleaned::default()),
        };
    };
    if !item.group.is_safe() {
        return Err(only_the_page());
    }
    if is_unticked(item, disk) {
        return Err("It isn't ticked on the Disk space page in lpm, so it stays.".into());
    }
    if !goes(item, disk) {
        return Err("It was used in the last day, so lpm leaves it.".into());
    }
    let done = (disk.clean)(id)?;
    gone.push(Gone::new(item.group, &item.title(), done.freed));
    Ok(done)
}

#[cfg(test)]
#[path = "cli_tests.rs"]
mod tests;
