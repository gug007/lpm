//! Saying once that the disk is getting full: to someone who hasn't turned automatic
//! cleanup on, when a cleanup would help, and to someone who has, when it took all it
//! may and that wasn't enough. How much could go is worked out while nobody is at the
//! computer, or right away on a nearly full disk.
use super::notice::{self, Help};
use super::plan::{self, Plan, DAY, GB};
use super::room::{room, Room};
use super::{free, may_work, now, picks, save, Item, Place, Worker};
use crate::disk::sizes::Grew;
use crate::disk::{bytes_of, outlook, strays};
use crate::{diskspace, foldersize};
use serde::{Deserialize, Serialize};
use std::time::Duration;

/// Less than this isn't worth a word.
const WORTH_SAYING: u64 = 2 * GB;
const LOOK_AGAIN_AFTER: u64 = 7 * DAY;

/// One time the disk got low, until there's clearly room again.
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
pub(super) struct LowSpace {
    /// It was said, so it isn't again.
    pub(super) told: bool,
    /// Little could go; Unix seconds of when to look at that again.
    look_again: Option<u64>,
    /// What the places already looked in could free.
    found: u64,
}

impl LowSpace {
    fn is_settled(&self, now: u64) -> bool {
        self.told || self.look_again.is_some_and(|at| now < at)
    }

    /// Automatic cleanup was turned on: what it leaves is looked at anew, but what
    /// was said isn't said again.
    pub(super) fn turned_on(&self) -> Self {
        LowSpace {
            told: self.told,
            ..LowSpace::default()
        }
    }
}

impl Worker {
    /// One look while automatic cleanup is off; returns how soon to look again.
    pub(super) fn watch(&mut self) -> Duration {
        let Some(space) = diskspace::machine_disk_space() else {
            return plan::nap(None);
        };
        let nap = plan::nap(Some(space.free));
        match room(&space) {
            Room::Low if !self.kept.low.is_settled(now()) => {}
            Room::Plenty if self.kept.low != LowSpace::default() => {
                self.left = None;
                self.forget_low();
                return nap;
            }
            _ => return nap,
        }
        let urgent = plan::is_nearly_full(Some(space.free));
        if let Err(wait) = may_work(&self.app) {
            if !urgent {
                return wait;
            }
        }
        if !self.know_places() {
            return nap;
        }
        let over = match urgent {
            true => foldersize::gently(|| self.add_up(true)),
            false => self.add_up(false),
        };
        if !over {
            return Duration::ZERO;
        }
        self.left = None;
        let grew = std::mem::take(&mut self.seen).note();
        let could_go = std::mem::take(&mut self.kept.low.found);
        if could_go >= WORTH_SAYING {
            self.kept.low.told = true;
            let low = notice::Low {
                free: free().unwrap_or(space.free),
                help: Help::ComesBack(could_go),
                full_in_days: outlook::disk_outlook().full_in_days,
                grew,
            };
            notice::say_low(&self.app, &low);
        } else {
            self.kept.low.look_again = Some(now() + LOOK_AGAIN_AFTER);
        }
        save(&self.app, &self.kept);
        nap
    }

    /// There was clearly room in between, so the next time is said again.
    fn forget_low(&mut self) {
        self.kept.low = LowSpace::default();
        save(&self.app, &self.kept);
    }

    /// The same while automatic cleanup is on.
    pub(super) fn forget_low_with_room(&mut self) {
        let has_room = || diskspace::machine_disk_space().is_some_and(|s| room(&s) == Room::Plenty);
        if self.kept.low != LowSpace::default() && has_room() {
            self.forget_low();
        }
    }

    /// An automatic cleanup took all it may. When that leaves the disk low, only its
    /// owner can still make room.
    pub(super) fn say_still_low(&mut self, plan: &Plan, grew: Option<Grew>) {
        let mut waits = std::mem::take(&mut self.waits);
        let Some(space) = diskspace::machine_disk_space() else {
            return;
        };
        if self.kept.low.told || room(&space) != Room::Low {
            return;
        }
        if !plan.for_good {
            let is_left =
                |place: &Place| place.for_good && !place.kept && place.id != strays::PLACE;
            let places = super::super::disk_places().unwrap_or_default();
            foldersize::gently(|| {
                for place in places.into_iter().filter(is_left) {
                    let look = super::super::look(&self.app, &place.id).unwrap_or_default();
                    waits.add(&look.items);
                }
            });
        }
        self.kept.low.told = true;
        let low = notice::Low {
            free: space.free,
            help: Help::Waits(Some(waits.bytes()).filter(|bytes| *bytes >= WORTH_SAYING)),
            full_in_days: outlook::disk_outlook().full_in_days,
            grew,
        };
        notice::say_low(&self.app, &low);
        save(&self.app, &self.kept);
    }

    /// Goes on adding up what is ticked and comes back by itself; false when someone came back
    /// or turned automatic cleanup on.
    fn add_up(&mut self, urgent: bool) -> bool {
        let left = self.left.get_or_insert_default();
        while let Some(place) = left.front() {
            if super::chosen().is_some() || (!urgent && may_work(&self.app).is_err()) {
                return false;
            }
            if !place.for_good {
                let look = super::super::look(&self.app, &place.id).unwrap_or_default();
                let goes = |item: &&Item| {
                    item.group.comes_back() && item.busy.is_none() && picks::has(item)
                };
                self.seen.add(&look.items);
                let ticked: Vec<&Item> = look.items.iter().filter(goes).collect();
                self.kept.low.found += bytes_of(&ticked);
            }
            left.pop_front();
        }
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_is_said_once_and_looked_at_again_in_a_week_when_little_could_go() {
        assert!(!LowSpace::default().is_settled(100));
        let told = LowSpace {
            told: true,
            ..LowSpace::default()
        };
        assert!(told.is_settled(u64::MAX));
        let little = LowSpace {
            look_again: Some(500),
            ..LowSpace::default()
        };
        assert!(little.is_settled(499) && !little.is_settled(500));
    }

    #[test]
    fn turning_automatic_cleanup_on_is_no_reason_to_say_it_again() {
        let low = LowSpace {
            told: true,
            look_again: Some(500),
            found: 9,
        };
        let on = low.turned_on();
        assert!(on.told && on.look_again.is_none() && on.found == 0);
    }
}
