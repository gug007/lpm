//! Saying once that the disk is getting full, for someone who hasn't turned
//! automatic cleanup on, and only when a cleanup would help. How much could go is
//! worked out while nobody is at the computer, or right away on a nearly full disk.
use super::plan::{self, DAY, GB};
use super::{free, may_work, notice, now, picks, save, Item, Worker};
use crate::disk::{bytes_of, outlook};
use crate::{diskspace, foldersize};
use serde::{Deserialize, Serialize};
use std::time::Duration;

/// Low is under a tenth of the disk, but never more than this.
const MOST: u64 = 50 * GB;
/// Less than this isn't worth a word.
const WORTH_SAYING: u64 = 2 * GB;
const LOOK_AGAIN_AFTER: u64 = 7 * DAY;

/// One time the disk got low, until there's clearly room again.
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
pub(super) struct LowSpace {
    /// It was said, so it isn't again.
    told: bool,
    /// Little could go; Unix seconds of when to look at that again.
    look_again: Option<u64>,
    /// What the places already looked in could free.
    found: u64,
}

#[derive(Debug, PartialEq)]
enum Room {
    Low,
    /// Between the two, so one that keeps crossing the line isn't said each time.
    Around,
    Plenty,
}

fn room(free: u64, total: u64) -> Room {
    let line = (total / 10).min(MOST);
    if free < line {
        Room::Low
    } else if free < line / 5 * 6 {
        Room::Around
    } else {
        Room::Plenty
    }
}

impl LowSpace {
    fn is_settled(&self, now: u64) -> bool {
        self.told || self.look_again.is_some_and(|at| now < at)
    }
}

impl Worker {
    /// One look while automatic cleanup is off; returns how soon to look again.
    pub(super) fn watch(&mut self) -> Duration {
        let Some(space) = diskspace::machine_disk_space() else {
            return plan::nap(None);
        };
        let nap = plan::nap(Some(space.free));
        match room(space.free, space.total) {
            Room::Low if !self.kept.low.is_settled(now()) => {}
            Room::Plenty if self.kept.low != LowSpace::default() => {
                self.left = None;
                self.kept.low = LowSpace::default();
                save(&self.app, &self.kept);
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
                could_go,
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
    fn low_is_a_tenth_of_a_small_disk_and_50_gb_of_a_big_one() {
        assert_eq!(room(20 * GB, 250 * GB), Room::Low);
        assert_eq!(room(27 * GB, 250 * GB), Room::Around);
        assert_eq!(room(31 * GB, 250 * GB), Room::Plenty);
        assert_eq!(room(49 * GB, 2_000 * GB), Room::Low);
        assert_eq!(room(61 * GB, 2_000 * GB), Room::Plenty);
    }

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
}
