//! Room on this computer's disk for a run of `lpm exec --with-changes`, looked at
//! once its turn has come and before any code is copied. A run whose folder
//! (runfolder.rs) stands needs little; for one that has to be made anew it's what
//! the last one took after its first run. When there's less, the folders of runs
//! long over go, the oldest first, but none that is unticked on the Disk space
//! page. When that isn't enough either, the run goes to another computer
//! (agentlook.rs) or doesn't start.
use crate::disk::auto::GB;
use crate::disk::{runs, saved};
use crate::runfolder::{self, JUST_USED};
use crate::{foldersize, inuse};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime};

/// For a run nothing more is known of.
const LEAST: u64 = 3 * GB;
/// The disk may show what was deleted a little later.
const SETTLES: Duration = Duration::from_secs(3);
const LOOK_AGAIN: Duration = Duration::from_millis(200);

/// In the folder of all runs: what each one took after its first run.
const SIZES: &str = "sizes.json";

/// How the word of a computer without room starts and ends: [`none_has`] knows it by
/// these, also from another version of lpm.
const NOT_ENOUGH: &str = "there isn't enough disk space, so nothing ran: ";
const TO_DO: &str =
    ". To make room, open Disk space in lpm or use `lpm disk` there, then run it again";

/// The folders runs use or are about to, which stay whatever happens.
static IN_USE: Mutex<Vec<PathBuf>> = Mutex::new(Vec::new());

fn in_use() -> std::sync::MutexGuard<'static, Vec<PathBuf>> {
    IN_USE.lock().unwrap_or_else(|e| e.into_inner())
}

/// Keeps a run's folder from making way for another's until dropped.
pub(crate) struct InUse(PathBuf);

impl InUse {
    pub(crate) fn of(folder: &Path) -> Self {
        in_use().push(folder.to_path_buf());
        InUse(folder.to_path_buf())
    }
}

impl Drop for InUse {
    fn drop(&mut self) {
        let mut all = in_use();
        if let Some(own) = all.iter().position(|folder| *folder == self.0) {
            all.swap_remove(own);
        }
    }
}

/// Runs `act` with no run in `place`, one computer's folder for a repository, nor
/// one that can start there meanwhile. None when one uses it.
pub(crate) fn while_unused<T>(place: &Path, act: impl FnOnce() -> T) -> Option<T> {
    let used = in_use();
    let is_used = used.iter().any(|folder| folder.starts_with(place));
    (!is_used).then(act)
}

/// Too little room, even with the old folders gone.
#[derive(Debug, PartialEq)]
pub(crate) struct Short {
    free: u64,
    need: u64,
}

impl Short {
    pub(crate) fn on(&self, computer: &str) -> String {
        // Rounded apart, so the two never read the same.
        let free = in_gb(self.free, |bytes, unit| bytes / unit);
        let need = in_gb(self.need, u64::div_ceil);
        format!("{NOT_ENOUGH}{computer} has {free} free and this needs about {need}{TO_DO}")
    }
}

fn in_gb(bytes: u64, round: impl Fn(u64, u64) -> u64) -> String {
    let tenths = round(bytes * 10, GB);
    if tenths >= 100 {
        return format!("{} GB", round(bytes, GB));
    }
    match tenths % 10 {
        0 => format!("{} GB", tenths / 10),
        rest => format!("{}.{rest} GB", tenths / 10),
    }
}

/// Of `whys` computers didn't take a run, the ones for want of room, as one.
pub(crate) fn none_has(whys: &[String]) -> Option<String> {
    let mut each = Vec::new();
    for why in whys {
        let short = why.strip_prefix(NOT_ENOUGH);
        if let Some(short) = short.and_then(|why| why.strip_suffix(TO_DO)) {
            each.push(short);
        }
    }
    (!each.is_empty()).then(|| format!("{NOT_ENOUGH}{}{TO_DO}", each.join("; ")))
}

/// See that there's room for a run in `folder`, which it alone uses. Old folders
/// go for it, `clearing` told first, for as long as the run is still `wanted`.
pub(crate) fn make(
    folder: &Path,
    wanted: &dyn Fn() -> bool,
    clearing: &mut dyn FnMut(),
) -> Result<(), Short> {
    let Some(base) = folder.parent().and_then(Path::parent) else {
        return Ok(());
    };
    let disk = Disk {
        base,
        free: &|| {
            let there = base.ancestors().find_map(crate::diskspace::space);
            there.map(|space| space.free)
        },
        stays: &|place| {
            runs::is_unticked(&id_of(place)) || inuse::has_program_in(place)
        },
        settles: SETTLES,
        cleared: &crate::disk::history::note_run,
    };
    disk.make(folder, wanted, clearing)
}

fn id_of(place: &Path) -> String {
    let id = place.file_name().unwrap_or_default();
    id.to_string_lossy().into_owned()
}

struct Disk<'a> {
    base: &'a Path,
    free: &'a dyn Fn() -> Option<u64>,
    /// Whether an old folder isn't to go.
    stays: &'a dyn Fn(&Path) -> bool,
    settles: Duration,
    /// Told which project's folder went, and what it took.
    cleared: &'a dyn Fn(&str, u64),
}

impl Disk<'_> {
    /// None when there's room, or it can't be told.
    fn short(&self, need: u64) -> Option<Short> {
        let free = (self.free)().filter(|free| *free < need)?;
        Some(Short { free, need })
    }

    fn need(&self, folder: &Path) -> u64 {
        let place = folder.parent().unwrap_or(folder);
        let before = sizes(self.base).get(&id_of(place)).copied();
        before
            .filter(|size| *size > LEAST && !runfolder::has_landed(folder))
            .unwrap_or(LEAST)
    }

    fn make(
        &self,
        folder: &Path,
        wanted: &dyn Fn() -> bool,
        clearing: &mut dyn FnMut(),
    ) -> Result<(), Short> {
        let need = self.need(folder);
        if self.short(need).is_none() {
            return Ok(());
        }
        // One at a time: the next may find that the first has made room for both.
        static ONE: Mutex<()> = Mutex::new(());
        let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
        let mut told = false;
        for place in self.old(folder) {
            if !wanted() || self.short(need).is_none() {
                break;
            }
            if (self.stays)(&place) {
                continue;
            }
            if !std::mem::replace(&mut told, true) {
                clearing();
            }
            let before = (self.free)().unwrap_or(0);
            let took = self.clear(&place);
            self.settle(need.min(before.saturating_add(took)));
        }
        self.short(need).map_or(Ok(()), Err)
    }

    /// The folders no run has used lately, the oldest first, `folder` never.
    fn old(&self, folder: &Path) -> Vec<PathBuf> {
        let now = SystemTime::now();
        let mut old: Vec<(SystemTime, PathBuf)> = runfolder::all(self.base)
            .into_iter()
            .map(|(id, _)| self.base.join(id))
            .filter(|place| !folder.starts_with(place))
            .filter_map(|place| Some((runfolder::used(&place)?, place)))
            .filter(|(used, _)| now.duration_since(*used).is_ok_and(|ago| ago > JUST_USED))
            .collect();
        old.sort();
        old.into_iter().map(|(_, place)| place).collect()
    }

    /// Returns what it took.
    fn clear(&self, place: &Path) -> u64 {
        let project = runfolder::find(self.base, &id_of(place)).map(|(_, name)| name);
        let took = foldersize::measure(place, &[]).bytes;
        let aside = while_unused(place, || runfolder::set_aside(self.base, place));
        if !matches!(aside, Some(Ok(()))) {
            return 0;
        }
        let _ = runfolder::sweep(self.base);
        (self.cleared)(&project.unwrap_or_default(), took);
        took
    }

    /// Waits until the disk shows that `free` is free.
    fn settle(&self, free: u64) {
        let since = Instant::now();
        while self.short(free).is_some() && since.elapsed() < self.settles {
            std::thread::sleep(LOOK_AGAIN);
        }
    }
}

type Sizes = BTreeMap<String, u64>;

fn sizes(base: &Path) -> Sizes {
    saved::load(&base.join(SIZES), "what runs took").unwrap_or_default()
}

fn remember(base: &Path, id: String, bytes: u64) {
    static SAVING: Mutex<()> = Mutex::new(());
    let _saving = SAVING.lock().unwrap_or_else(|e| e.into_inner());
    let mut all = sizes(base);
    all.insert(id, bytes);
    let _ = saved::save(&base.join(SIZES), &all);
}

/// A run in `folder` did what it was asked. The first one to in a folder made
/// anew says what the next such folder needs; that is measured only then.
pub(crate) fn measure_new(folder: &Path) {
    let Some(place) = folder.parent().map(Path::to_path_buf) else {
        return;
    };
    if runfolder::take_unmeasured(&place) {
        std::thread::spawn(move || measure(&place));
    }
}

fn measure(place: &Path) {
    let measured = foldersize::gently(|| foldersize::measure(place, &[]));
    if let Some(base) = place.parent().filter(|_| measured.bytes > 0) {
        remember(base, id_of(place), measured.bytes);
    }
}

#[cfg(test)]
#[path = "runroom_tests.rs"]
mod tests;
