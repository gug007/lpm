//! Cleaning up by itself: what is ticked on the Disk space page, once it hasn't
//! been used for as long as the owner said, while nobody is at the computer and
//! it's plugged in, or right away on a disk that is nearly full. What can't be
//! restored only with the owner's word for it. Off until someone turns it on;
//! until then lpm only says when the disk is getting full (low.rs).
use super::history::{self, By, Past};
use super::sizes::Seen;
use super::{picks, saved, strays, waiting, Cleaned, Group, Item, Look, Place};
use crate::keepawake_hold::{self, Flags};
use crate::rt::AppHandle;
use crate::{away, config, diskspace, foldersize};
use serde::{Deserialize, Serialize};
use std::cell::RefCell;
use std::collections::VecDeque;
use std::path::PathBuf;
use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::sync::OnceLock;
use std::time::{Duration, SystemTime};
use tauri::Emitter;

mod low;
mod notice;
mod plan;
mod wanted;
use low::LowSpace;
pub(super) use notice::say_waited;
pub(crate) use notice::{from_peer, DONE_EVENT, LOW_EVENT};
use plan::Plan;
pub(crate) use plan::{BELOW_GB, EVERY, GB, SETTINGS_KEY, UNUSED_DAYS};
use wanted::is_wanted;

/// The page's word that a cleanup started, went on or ended, or that what waits to
/// be cleaned changed.
pub(crate) const CHANGED_EVENT: &str = "disk-auto-changed";
/// Sooner than a Mac on power goes to sleep by default.
const AWAY_FOR: Duration = Duration::from_secs(5 * 60);
const LOOK_AGAIN: Duration = Duration::from_secs(10 * 60);
/// While another copy of lpm does the work.
const STAND_BY: Duration = Duration::from_secs(60 * 60);

static WAKE: OnceLock<Sender<()>> = OnceLock::new();

/// What is kept between starts, in `~/.lpm/disk-cleanup.json`.
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
struct Kept {
    /// When it was turned on, in Unix seconds.
    on_since: Option<u64>,
    last: Option<Cleanup>,
    /// The latest one before `last` that freed something: one that finds nothing
    /// mustn't take the list of what went from the page.
    earlier: Option<Cleanup>,
    low: LowSpace,
}

/// One cleanup, however many times someone coming back cut it short.
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
struct Cleanup {
    started: u64,
    finished: Option<u64>,
    cleaned: Vec<Gone>,
    /// The disk was nearly full, so it didn't wait until nobody was around.
    urgent: bool,
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
struct Gone {
    group: Group,
    name: String,
    freed: u64,
}

impl Kept {
    fn is_partway(&self) -> bool {
        self.last
            .as_ref()
            .is_some_and(|last| last.finished.is_none())
    }

    fn begin(&mut self, urgent: bool) {
        let new = Cleanup {
            started: now(),
            urgent,
            ..Cleanup::default()
        };
        let before = self.last.replace(new);
        self.earlier = before
            .filter(|last| !last.cleaned.is_empty())
            .or(self.earlier.take());
    }
}

impl Cleanup {
    fn past(&self) -> Past {
        let gone = |gone: &Gone| history::Gone::new(gone.group, &gone.name, gone.freed);
        Past {
            at: self.started,
            by: By::Lpm,
            cleaned: self.cleaned.iter().map(gone).collect(),
        }
    }
}

/// The ones kept here, for a history that was started later.
pub(super) fn past() -> Vec<Past> {
    let kept = load();
    let both = kept.earlier.iter().chain(&kept.last);
    both.map(Cleanup::past).collect()
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AutoStatus {
    /// Unix seconds; none while it's off.
    next: Option<u64>,
    last: Option<Cleanup>,
    earlier: Option<Cleanup>,
}

fn file() -> PathBuf {
    config::lpm_dir().join("disk-cleanup.json")
}

fn load() -> Kept {
    saved::load(&file(), "the last cleanup").unwrap_or_default()
}

fn save(app: &AppHandle, kept: &Kept) {
    let _ = saved::save(&file(), kept);
    let _ = app.emit(CHANGED_EVENT, ());
}

fn chosen() -> Option<Plan> {
    Plan::chosen(&config::load_settings())
}

fn free() -> Option<u64> {
    diskspace::machine_disk_space().map(|space| space.free)
}

pub(super) fn now() -> u64 {
    super::unix(SystemTime::now()).unwrap_or(0)
}

/// When the next automatic cleanup is due, and what the last one freed.
#[tauri::command(async)]
pub fn disk_auto() -> AutoStatus {
    let kept = load();
    AutoStatus {
        next: chosen()
            .filter(|_| kept.on_since.is_some())
            .map(|plan| plan.next(&kept, free())),
        last: kept.last,
        earlier: kept.earlier,
    }
}

pub(crate) fn start(app: AppHandle) {
    let (tx, rx) = channel();
    if WAKE.set(tx).is_err() {
        return;
    }
    waiting::listen(&app);
    let work = move || {
        let mut lock = None;
        let mut worker = None;
        let mut nap = Duration::ZERO;
        loop {
            if rx.recv_timeout(nap) == Err(RecvTimeoutError::Disconnected) {
                return;
            }
            while rx.try_recv().is_ok() {}
            if lock.is_none() {
                lock = crate::daemonize::acquire(&config::lpm_dir().join("disk-cleanup.lock"));
            }
            nap = match lock {
                Some(_) => {
                    let soon = waiting::tick(&app);
                    super::run_trim::tick();
                    super::outlook::tick();
                    let worker = worker.get_or_insert_with(|| Worker::new(&app));
                    worker.tick().min(soon)
                }
                // Another copy of lpm does it.
                None => STAND_BY,
            };
        }
    };
    let _ = std::thread::Builder::new()
        .name("disk-cleanup".into())
        .spawn(work);
}

/// Look again now: the setting may have changed.
pub(crate) fn nudge() {
    if let Some(wake) = WAKE.get() {
        let _ = wake.send(());
    }
}

struct Worker {
    app: AppHandle,
    /// Read once and held here: a full disk may not take what's saved, and must
    /// not have the same cleanup start over and over.
    kept: Kept,
    /// Where the one that was cut short still has to look.
    left: Option<VecDeque<Place>>,
    /// What the places it looked in take.
    seen: Seen,
}

impl Worker {
    fn new(app: &AppHandle) -> Self {
        Worker {
            app: app.clone(),
            kept: load(),
            left: None,
            seen: Seen::default(),
        }
    }

    /// One look; returns how soon to look again.
    fn tick(&mut self) -> Duration {
        let Some(plan) = chosen() else {
            if self.kept.on_since.take().is_some() {
                self.finish();
            }
            return self.watch();
        };
        if self.kept.on_since.is_none() {
            self.kept.on_since = Some(now());
            self.kept.low = LowSpace::default();
            self.left = None;
            save(&self.app, &self.kept);
        }
        let free = free();
        let next = plan.next(&self.kept, free);
        if !self.kept.is_partway() && now() < next {
            return Duration::from_secs(next - now()).min(plan::nap(free));
        }
        let urgent = plan.is_urgent(free);
        if let Err(wait) = may_work(&self.app) {
            if !urgent {
                return wait;
            }
        }
        if !self.know_places() {
            return plan::nap(free);
        }
        let over = match urgent {
            true => foldersize::gently(|| self.clean_up(&plan, true)),
            false => self.clean_up(&plan, false),
        };
        // Enough is free again, so the rest can wait for the next one.
        if over || (urgent && !plan::is_still_urgent(self::free())) {
            self.finish();
        }
        Duration::ZERO
    }

    fn know_places(&mut self) -> bool {
        if self.left.is_none() {
            // Nothing there goes by itself, and finding it goes through the home folder.
            let may_go = |place: &Place| place.id != strays::PLACE;
            let places = super::disk_places().ok();
            self.left = places.map(|all| all.into_iter().filter(may_go).collect());
        }
        self.left.is_some()
    }

    fn clean_up(&mut self, plan: &Plan, urgent: bool) -> bool {
        let app = &self.app;
        let seen = RefCell::new(&mut self.seen);
        let awake = RefCell::new(keepawake_hold::acquire(Flags::default()));
        let goes_on = || {
            if let Some(hold) = awake.borrow_mut().as_mut() {
                hold.refresh();
            }
            let may = match urgent {
                true => plan::is_still_urgent(free()),
                false => may_work(app).is_ok(),
            };
            may && chosen() == Some(*plan)
        };
        clean_up(
            plan,
            urgent,
            &mut self.kept,
            self.left.get_or_insert_default(),
            &Disk {
                goes_on: &goes_on,
                is_low: &|| plan.is_low(free()),
                look: &|place| {
                    let look = super::look(app, place).unwrap_or_default();
                    seen.borrow_mut().add(&look.items);
                    look
                },
                picked: &picks::has,
                clean: &|item| {
                    let done = clean(app, item, plan).unwrap_or_default();
                    seen.borrow_mut().cleaned(&item.id, done.freed);
                    done
                },
                save: &|kept| save(app, kept),
            },
        )
    }

    fn finish(&mut self) {
        self.left = None;
        std::mem::take(&mut self.seen).note();
        let last = self.kept.last.as_mut();
        if let Some(last) = last.filter(|last| last.finished.is_none()) {
            last.finished = Some(now());
            let _ = history::note(last.past());
            notice::send(&self.app, last);
        }
        save(&self.app, &self.kept);
    }
}

/// Whether nobody would notice the disk being read now, else when to ask again.
fn may_work(app: &AppHandle) -> Result<(), Duration> {
    if !keepawake_hold::on_power() {
        return Err(LOOK_AGAIN);
    }
    match away::away_for() {
        Some(away) if away < AWAY_FOR => Err(AWAY_FOR - away),
        // Linux doesn't say, so someone using lpm is all there is to go by.
        None if crate::statusnotify::window_attended(app) => Err(LOOK_AGAIN),
        _ => Ok(()),
    }
}

/// As the page does, but of an item that is only partly old no more than that part.
fn clean(app: &AppHandle, item: &Item, plan: &Plan) -> Result<Cleaned, String> {
    match item.aged.is_empty() {
        true => super::clean(app, &item.id),
        false => super::clean_unused(app, &item.id, plan.unused_days),
    }
}

struct Disk<'a> {
    goes_on: &'a dyn Fn() -> bool,
    /// Whether less is free than the owner wants.
    is_low: &'a dyn Fn() -> bool,
    look: &'a dyn Fn(&str) -> Look,
    picked: &'a dyn Fn(&Item) -> bool,
    clean: &'a dyn Fn(&Item) -> Cleaned,
    save: &'a dyn Fn(&Kept),
}

/// Goes through `places` one at a time, and says whether it got to the end. One
/// cut short leaves the rest there for the next time nobody is around.
fn clean_up(
    plan: &Plan,
    urgent: bool,
    kept: &mut Kept,
    places: &mut VecDeque<Place>,
    disk: &Disk,
) -> bool {
    if !kept.is_partway() {
        kept.begin(urgent);
        (disk.save)(kept);
    } else if let Some(last) = kept.last.as_mut() {
        last.urgent |= urgent;
    }
    while let Some(place) = places.front() {
        if place.for_good && !plan.for_good {
            places.pop_front();
            continue;
        }
        if !(disk.goes_on)() {
            return false;
        }
        let mut gone: Vec<String> = Vec::new();
        for item in (disk.look)(&place.id).items {
            let is_gone = item.within.as_ref().is_some_and(|by| gone.contains(by));
            if is_gone || !is_wanted(&item, plan, disk.is_low) || !(disk.picked)(&item) {
                continue;
            }
            if !(disk.goes_on)() {
                return false;
            }
            let done = (disk.clean)(&item);
            if let Some(last) = kept.last.as_mut().filter(|_| done.freed > 0) {
                last.cleaned.push(Gone {
                    group: item.group,
                    name: item.title(),
                    freed: done.freed,
                });
                (disk.save)(kept);
            }
            if done.freed > 0 && done.problem.is_none() {
                gone.push(item.id);
            }
        }
        places.pop_front();
    }
    true
}

#[cfg(test)]
#[path = "auto_tests.rs"]
mod tests;
