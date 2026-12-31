//! When each project was last started, so the Disk space page can tell a copy nobody
//! uses any more.
use crate::lpm_commands_layout as saved;
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

/// Unix seconds, by project.
type Starts = BTreeMap<String, u64>;

fn path() -> PathBuf {
    crate::config::lpm_dir().join("last-starts.json")
}

fn edit(path: &Path, change: impl Fn(&mut Starts)) {
    if let Err(e) = saved::rewrite(Some(path), &mut |kept| change(kept)) {
        eprintln!("lpm: couldn't save the last start: {e}");
    }
}

/// `project` starts now.
pub(crate) fn note(project: &str) {
    let now = chrono::Utc::now().timestamp().max(0) as u64;
    edit(&path(), |kept| {
        kept.insert(project.into(), now);
    });
}

/// None for one that didn't start since lpm keeps this.
pub(crate) fn of(project: &str) -> Option<u64> {
    let starts: Starts = saved::read(Some(&path()));
    starts.get(project).copied()
}

/// A project gone from lpm.
pub(crate) fn forget(project: &str) {
    edit(&path(), |kept| {
        kept.remove(project);
    });
}
