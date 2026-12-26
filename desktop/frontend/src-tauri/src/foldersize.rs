//! What deleting a folder gives the disk back, and when something in it last
//! changed. A file's data that lives on elsewhere isn't counted (diskusage.rs),
//! but one with several names counts when all of them are in the folder: Cargo
//! links what it builds a second time, and both go together.
use crate::diskusage::{data_bytes, links, Links};
use gentle::is_gentle;
use std::collections::HashMap;
use std::ffi::OsStr;
use std::path::{Path, PathBuf};
use std::sync::{Condvar, Mutex};
use std::time::SystemTime;

#[cfg(target_os = "macos")]
mod bulk;
mod gentle;

pub(crate) use gentle::gently;

/// More of them wait for the same disk.
const MOST_WORKERS: usize = 4;
const MOST_GENTLE_WORKERS: usize = 2;
/// Folders one worker goes through before others are worth starting.
const ALONE: usize = 16;

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct Measured {
    pub bytes: u64,
    /// When the newest file changed; none in a folder without files.
    pub newest: Option<SystemTime>,
}

impl std::iter::Sum for Measured {
    fn sum<I: Iterator<Item = Self>>(all: I) -> Self {
        all.fold(Measured::default(), |sum, one| Measured {
            bytes: sum.bytes + one.bytes,
            newest: sum.newest.max(one.newest),
        })
    }
}

/// Goes through `dir`, leaving out the files and folders in `skip`. Links aren't
/// followed, and what can't be read counts as empty.
pub(crate) fn measure(dir: &Path, skip: &[PathBuf]) -> Measured {
    if skip.iter().any(|skip| dir.starts_with(skip)) {
        return Measured::default();
    }
    let mut first = Worker::default();
    let mut waiting = vec![dir.to_path_buf()];
    for _ in 0..ALONE {
        let Some(dir) = waiting.pop() else { break };
        waiting.extend(first.look_in(&dir, skip));
    }
    if waiting.is_empty() {
        return first.tally.sum();
    }

    let queue = Queue::of(waiting);
    let work = |mut worker: Worker| {
        while let Some(dir) = queue.next() {
            queue.done(worker.look_in(&dir, skip));
        }
        worker.tally
    };
    let gentle = is_gentle();
    let help = || match gentle {
        true => gently(|| work(Worker::default())),
        false => work(Worker::default()),
    };
    std::thread::scope(|scope| {
        let helpers: Vec<_> = (1..workers(gentle))
            .filter_map(|_| {
                std::thread::Builder::new()
                    .name("folder-size".into())
                    .spawn_scoped(scope, help)
                    .ok()
            })
            .collect();
        let mut all = work(first);
        for helper in helpers {
            all.add(helper.join().unwrap());
        }
        all.sum()
    })
}

fn workers(gentle: bool) -> usize {
    let cores = std::thread::available_parallelism().map_or(1, |n| n.get());
    let most = if gentle {
        MOST_GENTLE_WORKERS
    } else {
        MOST_WORKERS
    };
    (cores / 2).clamp(1, most)
}

/// The folders still to look in. It ends once none is left and nobody is looking
/// in one that could hold more.
struct Queue {
    state: Mutex<(Vec<PathBuf>, usize)>,
    changed: Condvar,
}

impl Queue {
    fn of(waiting: Vec<PathBuf>) -> Self {
        Queue {
            state: Mutex::new((waiting, 0)),
            changed: Condvar::new(),
        }
    }

    fn next(&self) -> Option<PathBuf> {
        let mut state = self.state.lock().unwrap();
        loop {
            if let Some(dir) = state.0.pop() {
                state.1 += 1;
                return Some(dir);
            }
            if state.1 == 0 {
                return None;
            }
            state = self.changed.wait(state).unwrap();
        }
    }

    fn done(&self, found: Vec<PathBuf>) {
        let mut state = self.state.lock().unwrap();
        state.1 -= 1;
        let is_news = !found.is_empty() || state.1 == 0;
        state.0.extend(found);
        drop(state);
        if is_news {
            self.changed.notify_all();
        }
    }
}

/// What one folder holds itself.
#[derive(Default)]
struct Listing {
    files: Vec<File>,
    dirs: Vec<PathBuf>,
}

struct File {
    bytes: u64,
    modified: Option<SystemTime>,
    links: Option<Links>,
}

#[derive(Default)]
struct Worker {
    tally: Tally,
    #[cfg(target_os = "macos")]
    bulk: bulk::Reader,
}

impl Worker {
    /// Counts the files in `dir`, and answers with the folders in it.
    fn look_in(&mut self, dir: &Path, skip: &[PathBuf]) -> Vec<PathBuf> {
        let skip: Vec<&OsStr> = skip
            .iter()
            .filter(|skip| skip.parent() == Some(dir))
            .filter_map(|skip| skip.file_name())
            .collect();
        let found = self.list(dir, &skip);
        for file in found.files {
            self.tally.count(file);
        }
        found.dirs
    }

    #[cfg(target_os = "macos")]
    fn list(&mut self, dir: &Path, skip: &[&OsStr]) -> Listing {
        self.bulk
            .list(dir, skip)
            .unwrap_or_else(|| one_by_one(dir, skip))
    }

    #[cfg(not(target_os = "macos"))]
    fn list(&mut self, dir: &Path, skip: &[&OsStr]) -> Listing {
        one_by_one(dir, skip)
    }
}

fn one_by_one(dir: &Path, skip: &[&OsStr]) -> Listing {
    let mut found = Listing::default();
    for entry in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        if skip.contains(&&*entry.file_name()) {
            continue;
        }
        let Ok(meta) = entry.metadata() else { continue };
        let path = entry.path();
        if meta.is_dir() {
            found.dirs.push(path);
        } else if meta.is_file() {
            found.files.push(File {
                bytes: data_bytes(&path, &meta),
                modified: meta.modified().ok(),
                links: links(&path, &meta),
            });
        }
    }
    found
}

#[derive(Default)]
struct Tally {
    bytes: u64,
    newest: Option<SystemTime>,
    linked: HashMap<(u64, u64), Linked>,
}

/// A file with several names, so far.
struct Linked {
    seen: u64,
    of: u64,
    bytes: u64,
}

impl Tally {
    fn count(&mut self, file: File) {
        self.newest = self.newest.max(file.modified);
        match file.links {
            None => self.bytes += file.bytes,
            Some(links) => self.count_linked(
                links.file,
                Linked {
                    seen: 1,
                    of: links.count,
                    bytes: file.bytes,
                },
            ),
        }
    }

    fn count_linked(&mut self, file: (u64, u64), more: Linked) {
        self.linked
            .entry(file)
            .and_modify(|linked| {
                linked.seen += more.seen;
                linked.of = linked.of.max(more.of);
            })
            .or_insert(more);
    }

    fn add(&mut self, other: Tally) {
        self.bytes += other.bytes;
        self.newest = self.newest.max(other.newest);
        for (file, linked) in other.linked {
            self.count_linked(file, linked);
        }
    }

    /// A file with a name outside stays on the disk.
    fn sum(&self) -> Measured {
        let whole = self.linked.values().filter(|file| file.seen >= file.of);
        Measured {
            bytes: self.bytes + whole.map(|file| file.bytes).sum::<u64>(),
            newest: self.newest,
        }
    }
}

#[cfg(test)]
#[path = "foldersize/tests.rs"]
mod tests;
