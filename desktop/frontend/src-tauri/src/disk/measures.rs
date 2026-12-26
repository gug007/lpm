//! How big and how old what the page lists is.
use super::SIZES;
use crate::foldersize;
use std::path::Path;
use std::time::{Duration, SystemTime};

/// All that is in `folder`.
pub(super) fn whole_size(folder: &Path) -> u64 {
    foldersize::measure(folder, &[]).bytes
}

/// What `folder` took at the last look, else what `measure` says now.
pub(super) fn last_size(folder: &Path, measure: impl FnOnce() -> u64) -> u64 {
    let folder = folder.to_path_buf();
    let bytes = SIZES.get_or(folder.clone(), measure);
    SIZES.forget(&folder);
    bytes
}

/// Whether `at` is longer ago than `least`. Not when that can't be told.
pub(super) fn unused_for(at: Option<SystemTime>, least: Duration) -> bool {
    at.and_then(|at| at.elapsed().ok())
        .is_some_and(|ago| ago > least)
}

pub(super) fn unix(at: SystemTime) -> Option<u64> {
    at.duration_since(SystemTime::UNIX_EPOCH)
        .ok()
        .map(|since| since.as_secs())
}

pub(super) fn at_unix(seconds: u64) -> Option<SystemTime> {
    SystemTime::UNIX_EPOCH.checked_add(Duration::from_secs(seconds))
}

/// Whether `path` is a folder itself, not a link to one.
pub(super) fn is_real_dir(path: &Path) -> bool {
    std::fs::symlink_metadata(path).is_ok_and(|meta| meta.is_dir())
}
