//! What the owner ticked and unticked on the page, on the computer it's about.
//! Only what differs from lpm's own choice is kept, so whatever else turns up is
//! picked as lpm would. A whole group can be chosen when it comes back by itself;
//! of the rest, each item on its own.
use super::saved::Saved;
use super::{auto, Group, Item};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::BTreeMap;

/// One that can't be read is an error rather than nothing chosen: lpm would clean
/// what the owner unticked.
static PICKS: Saved<Picks> = Saved::new("disk-picks.json", "what you ticked");

/// Groups by the name the page knows them by: it has one of its own, for the
/// finished copies.
#[derive(Clone, Debug, Default, Deserialize, PartialEq, Serialize)]
#[serde(default)]
pub struct Picks {
    groups: BTreeMap<String, bool>,
    items: BTreeMap<String, Pick>,
    /// How much of an item goes that says how old its parts are ([`Item::aged`]), when
    /// someone cleans up: what nothing used for so many days, or all of it for 0.
    ages: BTreeMap<String, u64>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
struct Pick {
    group: String,
    on: bool,
    /// Unix seconds.
    #[serde(default)]
    at: u64,
}

fn group(id: &str) -> Option<Group> {
    serde_json::from_value(json!(id)).ok()
}

fn comes_back(id: &str) -> bool {
    group(id).is_some_and(Group::comes_back)
}

/// `id`, and by the start of it what it's a part of: "build/web/target" for
/// "build/web/target/old-builds".
pub(super) fn with_holders(id: &str) -> impl Iterator<Item = &str> {
    std::iter::successors(Some(id), |id| Some(id.rsplit_once('/')?.0))
}

impl Picks {
    fn has(&self, item: &Item) -> bool {
        // Using a simulator again takes back the tick to delete it.
        let holds = |pick: &&Pick| {
            item.group.keeps_tick() || item.used_at.is_none_or(|used| used <= pick.at)
        };
        self.chosen(&item.id, item.group, holds)
            .unwrap_or(item.tick)
    }

    /// What the owner said about `id`, or else about all of its `group`. A tick for
    /// "build/web" from when that was all of a project's builds holds for each.
    fn chosen(&self, id: &str, group: Group, holds: impl Fn(&&Pick) -> bool) -> Option<bool> {
        let own = with_holders(id)
            .find_map(|id| self.items.get(id))
            .filter(holds);
        own.map(|pick| pick.on)
            .or_else(|| self.groups.get(&group.id()).copied())
    }

    /// `on` for `items`, or for all of `group`, now and later. None leaves it to
    /// lpm again.
    fn change(
        &mut self,
        group: String,
        items: Option<Vec<String>>,
        on: Option<bool>,
        at: u64,
    ) -> Result<(), String> {
        let Some(items) = items else {
            if !comes_back(&group) {
                return Err(format!("{group:?} can only be picked one by one"));
            }
            self.items.retain(|_, pick| pick.group != group);
            match on {
                Some(on) => self.groups.insert(group, on),
                None => self.groups.remove(&group),
            };
            return Ok(());
        };
        for id in items {
            match on {
                Some(on) => {
                    let group = group.clone();
                    self.items.insert(id, Pick { group, on, at })
                }
                None => self.items.remove(&id),
            };
        }
        Ok(())
    }
}

/// Whether the page shows `item` ticked. Nothing is while that can't be read.
pub(super) fn has(item: &Item) -> bool {
    PICKS.load().is_ok_and(|picks| picks.has(item))
}

/// Whether the owner said to leave `id`, or that can't be told.
pub(super) fn is_unticked(id: &str, group: Group) -> bool {
    let chosen = |picks: Picks| picks.chosen(id, group, |_| true);
    PICKS.load().map_or(Some(false), chosen) == Some(false)
}

/// `id` is deleted for good: another by its name, later, starts unticked.
pub(super) fn forget_gone(id: &str) {
    let stays = |pick: &Pick| group(&pick.group).is_some_and(Group::keeps_tick);
    let _ = PICKS.change(|picks| {
        let mut picks = picks?;
        picks.items.retain(|own, pick| own != id || stays(pick));
        Ok(picks)
    });
}

/// What was ticked or unticked here, against lpm's own choice.
#[tauri::command(async)]
pub fn disk_picks() -> Result<Picks, String> {
    PICKS.load()
}

/// Remember a tick, for `items` or for all of `group`.
#[tauri::command(async)]
pub fn disk_pick(
    group: String,
    items: Option<Vec<String>>,
    on: Option<bool>,
) -> Result<(), String> {
    PICKS.change(|picks| {
        let mut picks = picks?;
        picks.change(group, items, on, auto::now())?;
        Ok(picks)
    })
}

/// Remember how much of `item` goes: what nothing used for so many days, or all of it
/// for 0.
#[tauri::command(async)]
pub fn disk_pick_age(item: String, days: u64) -> Result<(), String> {
    if days != 0 && !auto::UNUSED_DAYS.contains(&days) {
        return Err(format!("lpm doesn't know what {days} days are"));
    }
    PICKS.change(|picks| {
        let mut picks = picks?;
        picks.ages.insert(item, days);
        Ok(picks)
    })
}

/// Back to lpm's own choice, also from a file that can't be read.
#[tauri::command(async)]
pub fn disk_reset_picks() -> Result<(), String> {
    PICKS.change(|_| Ok(Picks::default()))
}

#[cfg(test)]
mod tests {
    use super::super::saved::{load, save};
    use super::*;

    fn item(id: &str, group: Group, tick: bool) -> Item {
        Item {
            tick,
            ..Item::new(id.into(), group, id, 1)
        }
    }

    fn picked(changes: &[(&str, Option<&str>, Option<bool>)]) -> Picks {
        let mut picks = Picks::default();
        for (group, id, on) in changes {
            let items = id.map(|id| vec![id.to_string()]);
            picks.change(group.to_string(), items, *on, 100).unwrap();
        }
        picks
    }

    #[test]
    fn lpm_chooses_until_someone_does() {
        let (old, new) = (
            item("build/web", Group::Build, true),
            item("build/api", Group::Build, false),
        );
        let picks = Picks::default();
        assert!(picks.has(&old) && !picks.has(&new));
        let picks = picked(&[("build", Some("build/web"), Some(false))]);
        assert!(!picks.has(&old) && !picks.has(&new));
        let picks = picked(&[
            ("build", Some("build/web"), Some(false)),
            ("build", Some("build/web"), None),
        ]);
        assert_eq!(picks, Picks::default());
    }

    #[test]
    fn a_group_goes_for_what_turns_up_later_and_takes_over_from_its_items() {
        let picks = picked(&[
            ("packages", Some("packages/web"), Some(true)),
            ("build", Some("build/web"), Some(false)),
            ("packages", None, Some(true)),
            ("packages", Some("packages/api"), Some(false)),
        ]);
        assert!(picks.has(&item("packages/web", Group::Packages, false)));
        assert!(picks.has(&item("packages/new", Group::Packages, false)));
        assert!(!picks.has(&item("packages/api", Group::Packages, false)));
        assert!(!picks.has(&item("build/web", Group::Build, true)));
        assert_eq!(picks.items.len(), 2);
    }

    #[test]
    fn what_is_gone_for_good_is_only_picked_one_by_one() {
        let mut picks = Picks::default();
        for group in [
            "simulators",
            "emulators",
            "runtimes",
            "android",
            "folders",
            "recent",
            "copies",
            "?",
        ] {
            assert!(picks.change(group.into(), None, Some(true), 1).is_err());
        }
        assert_eq!(picks, Picks::default());
        let picks = picked(&[("simulators", Some("simulator/1"), Some(true))]);
        assert!(picks.has(&item("simulator/1", Group::Simulators, false)));
        assert!(!picks.has(&item("simulator/2", Group::Simulators, false)));
    }

    #[test]
    fn what_was_said_about_an_item_goes_before_its_group() {
        let picks = picked(&[
            ("runs", None, Some(false)),
            ("runs", Some("run/1"), Some(true)),
        ]);
        let chosen = |id| picks.chosen(id, Group::Runs, |_| true);
        assert_eq!(
            (chosen("run/1"), chosen("run/2")),
            (Some(true), Some(false))
        );
        assert_eq!(picks.chosen("cache/npm", Group::Caches, |_| true), None);
    }

    #[test]
    fn what_was_said_about_all_builds_of_a_project_holds_for_each() {
        let picks = picked(&[
            ("build", Some("build/web"), Some(false)),
            ("build", Some("build/web/core/target"), Some(true)),
        ]);
        let has = |id| picks.has(&item(id, Group::Build, true));
        assert!(has("build/web/core/target"));
        assert!(!has("build/web/.next") && !has("build/web/apps/web/.next"));
        assert!(has("build/web-2/.next"));
    }

    #[test]
    fn using_a_simulator_again_takes_its_tick_back() {
        let picks = picked(&[
            ("simulators", Some("simulator/1"), Some(true)),
            ("packages", Some("packages/web"), Some(true)),
        ]);
        let used = |id, group, at| Item {
            used_at: Some(at),
            ..item(id, group, false)
        };
        assert!(picks.has(&used("simulator/1", Group::Simulators, 99)));
        assert!(!picks.has(&used("simulator/1", Group::Recent, 101)));
        assert!(!picks.has(&used("simulator/1", Group::Simulators, 101)));
        assert!(picks.has(&used("packages/web", Group::Packages, 101)));
        let picks = picked(&[("folders", Some("folder/1"), Some(true))]);
        assert!(picks.has(&used("folder/1", Group::Folders, 101)));
    }

    #[test]
    fn reads_what_it_saved() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("disk-picks.json");
        let mut picks = picked(&[
            ("caches", None, Some(false)),
            ("copies", Some("copy/web-2"), Some(true)),
        ]);
        picks.ages.insert("docker".into(), 7);
        save(&file, &picks).unwrap();
        assert_eq!(load(&file, "the ticks"), Ok(picks));
    }
}
