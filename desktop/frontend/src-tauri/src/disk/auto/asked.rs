//! "Clean up automatically", clicked where lpm says that the disk is getting full: the
//! first cleanup comes right away, and takes only what lpm ticks by itself.
use super::{chosen, nudge};
use std::sync::atomic::{AtomicBool, Ordering};

static ASKED: AtomicBool = AtomicBool::new(false);
/// Whether this copy of lpm is the one that cleans up by itself.
static CLEANS: AtomicBool = AtomicBool::new(false);

pub(super) fn takes_over() {
    CLEANS.store(true, Ordering::Relaxed);
}

pub(super) fn is_asked() -> bool {
    ASKED.load(Ordering::Relaxed)
}

pub(super) fn is_done() {
    ASKED.store(false, Ordering::Relaxed);
}

/// The first automatic cleanup now, with the choices on the Disk space page. False
/// when it can't come now: another copy of lpm does it, or it's off.
#[tauri::command(async)]
pub fn disk_auto_now() -> bool {
    let may = CLEANS.load(Ordering::Relaxed) && chosen().is_some();
    if may {
        ASKED.store(true, Ordering::Relaxed);
        nudge();
    }
    may
}
