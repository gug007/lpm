//! Whether the disk is low on space, by one rule for the alert (low.rs), the row
//! that leads to the page and the phones. It takes the looks at the disk lpm makes
//! anyway: nothing here asks on its own.
use super::plan::GB;
use crate::diskspace::{self, DiskSpace};
use crate::rt::AppHandle;
use std::sync::Mutex;
use tauri::Emitter;

/// The disk got low, how much is free changed while it is, or it has room again.
pub(crate) const EVENT: &str = "disk-room-changed";
/// Low is under a tenth of the disk, but never more than this.
const MOST: u64 = 50 * GB;

/// What is free while the disk is low; none once there's clearly room again.
static LOW: Mutex<Option<u64>> = Mutex::new(None);

#[derive(Debug, PartialEq)]
pub(super) enum Room {
    Low,
    /// Between the two, so one that keeps crossing the line isn't said each time.
    Around,
    Plenty,
}

pub(super) fn room(space: &DiskSpace) -> Room {
    let line = (space.total / 10).min(MOST);
    if space.free < line {
        Room::Low
    } else if space.free < line / 5 * 6 {
        Room::Around
    } else {
        Room::Plenty
    }
}

fn low_now(was_low: bool, space: &DiskSpace) -> Option<u64> {
    let is_low = match room(space) {
        Room::Low => true,
        Room::Around => was_low,
        Room::Plenty => false,
    };
    is_low.then_some(space.free)
}

/// Looks at the disk now. `was_low` is what was known before this start.
pub(crate) fn look(app: &AppHandle, was_low: bool) {
    let Some(space) = diskspace::machine_disk_space() else {
        return;
    };
    let now = {
        let mut low = LOW.lock().unwrap();
        let now = low_now(was_low || low.is_some(), &space);
        if now == *low {
            return;
        }
        *low = now;
        now
    };
    let _ = app.emit(EVENT, now);
}

/// What is free while the disk is low, else none.
#[tauri::command]
pub fn disk_low() -> Option<u64> {
    *LOW.lock().unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn space(free: u64, total: u64) -> DiskSpace {
        DiskSpace {
            free: free * GB,
            total: total * GB,
            clones: false,
        }
    }

    #[test]
    fn low_is_a_tenth_of_a_small_disk_and_50_gb_of_a_big_one() {
        assert_eq!(room(&space(20, 250)), Room::Low);
        assert_eq!(room(&space(27, 250)), Room::Around);
        assert_eq!(room(&space(31, 250)), Room::Plenty);
        assert_eq!(room(&space(49, 2_000)), Room::Low);
        assert_eq!(room(&space(61, 2_000)), Room::Plenty);
    }

    #[test]
    fn it_stays_low_until_there_is_clearly_room_again() {
        assert_eq!(low_now(false, &space(20, 250)), Some(20 * GB));
        assert_eq!(low_now(true, &space(27, 250)), Some(27 * GB));
        assert_eq!(low_now(false, &space(27, 250)), None);
        assert_eq!(low_now(true, &space(31, 250)), None);
    }
}
