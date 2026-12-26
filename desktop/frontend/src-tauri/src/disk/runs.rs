//! The folders `lpm exec --with-changes` runs in (runfolder.rs): a copy of the
//! code with what its builds left there. The next run makes a new one.
use super::{last_size, picks, unix, unused_for, whole_size, Group, Item, Look, Place, DAY, SIZES};
use crate::runfolder::{self, JUST_USED};
use crate::runqueue::HEAVY;
use std::path::Path;

pub(super) fn places() -> Vec<Place> {
    let runs = runfolder::base().map(|base| runfolder::all(&base));
    runs.unwrap_or_default()
        .into_iter()
        .map(|(id, name)| Place::new(item_id(&id), name))
        .collect()
}

fn item_id(id: &str) -> String {
    format!("run/{id}")
}

/// Whether the owner said on the page that this one stays.
pub(crate) fn is_unticked(id: &str) -> bool {
    picks::is_unticked(&item_id(id), Group::Runs)
}

pub(super) fn is_busy(folder: &Path) -> bool {
    !HEAVY.is_empty()
        || crate::peer::code_is_arriving(folder)
        || !unused_for(runfolder::used(folder), JUST_USED)
        || crate::inuse::has_program_in(folder)
}

pub(super) fn is_used(id: &str) -> bool {
    let found = runfolder::base().map(|base| runfolder::find(&base, id));
    matches!(found, Ok(Some((folder, _))) if is_busy(&folder))
}

pub(super) fn look(id: &str) -> Result<Look, String> {
    let Some((folder, name)) = runfolder::find(&runfolder::base()?, id) else {
        return Ok(Look::default());
    };
    if is_busy(&folder) {
        return Ok(Look::left_alone(
            "Used by a test run in the last hour",
            true,
        ));
    }
    let used = runfolder::used(&folder);
    let bytes = whole_size(&folder);
    SIZES.keep(folder, bytes);
    Ok(Look::of([Item {
        used_at: used.and_then(unix),
        tick: unused_for(used, DAY),
        ..Item::new(item_id(id), Group::Runs, name, bytes)
    }]))
}

pub(super) fn clean(id: &str) -> Result<u64, String> {
    let base = runfolder::base()?;
    let Some((folder, name)) = runfolder::find(&base, id) else {
        return Ok(0);
    };
    let bytes = last_size(&folder, || whole_size(&folder));
    if is_busy(&folder) {
        return Err(format!("A test run of {name} may still need it."));
    }
    runfolder::remove(&base, &folder)?;
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_run_from_just_now_is_busy() {
        let base = tempfile::tempdir().unwrap();
        let place = |id: &str| {
            let place = base.path().join(id);
            std::fs::create_dir_all(place.join("web-app")).unwrap();
            place
        };
        let just_now = place("0123456789ab");
        std::fs::write(just_now.join("used"), "").unwrap();
        assert!(is_busy(&just_now));
        assert!(is_busy(&place("ba9876543210")));
    }
}
