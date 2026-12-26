//! What Xcode built: a folder for each app, and some that all apps share. Each is
//! a line of its own and goes by its own age. While Xcode is at work, an app's
//! folder can still go when it's old and no program has a file open in it.
use super::caches::{delete, ensure_unused};
use super::tools::{output_within, programs_lately, running_programs, Tool};
use super::{is_real_dir, last_size, unix, unused_for, Group, Item, Look, Part, DAY, SIZES};
use crate::foldersize::{self, Measured};
use crate::osproc;
use crate::ttl_cache::TtlCache;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, SystemTime};

const PREFIX: &str = "xcode/";
/// What isn't an app's.
const SHARED: &str = "shared";
/// Xcode puts this many letters after an app's name.
const MARK: usize = 28;

/// The latest change in each build when it was last gone through.
static NEWEST: TtlCache<PathBuf, Option<SystemTime>> = TtlCache::new(DAY);

pub(super) struct Build {
    /// "xcode/Shop-abc…", or "xcode/shared".
    pub id: String,
    /// The app; none for what they share.
    app: Option<String>,
    base: PathBuf,
    parts: Vec<PathBuf>,
}

pub(super) fn base() -> Option<PathBuf> {
    let base = dirs::home_dir()?.join("Library/Developer/Xcode/DerivedData");
    (cfg!(target_os = "macos") && is_real_dir(&base)).then_some(base)
}

pub(super) fn all() -> Vec<Build> {
    base().map_or_else(Vec::new, |base| all_in(&base))
}

pub(super) fn find(id: &str) -> Option<Build> {
    id.starts_with(PREFIX)
        .then(all)?
        .into_iter()
        .find(|build| build.id == id)
}

fn all_in(base: &Path) -> Vec<Build> {
    let read = std::fs::read_dir(base).into_iter().flatten().flatten();
    let mut names: Vec<String> = read
        .filter_map(|entry| entry.file_name().into_string().ok())
        .collect();
    names.sort();
    let is_app = |name: &String| {
        let folder = base.join(name);
        name != SHARED
            && is_real_dir(&folder)
            && (app_name(name) != name || is_real_dir(&folder.join("Build")))
    };
    let (apps, shared): (Vec<String>, Vec<String>) = names.into_iter().partition(is_app);
    let is_alone = |app: &str| apps.iter().filter(|name| app_name(name) == app).count() == 1;
    let mut all: Vec<Build> = apps
        .iter()
        .map(|name| {
            let app = app_name(name);
            Build {
                id: format!("{PREFIX}{name}"),
                app: Some(if is_alone(app) { app } else { name }.to_string()),
                base: base.to_path_buf(),
                parts: vec![base.join(name)],
            }
        })
        .collect();
    if !shared.is_empty() {
        all.push(Build {
            id: format!("{PREFIX}{SHARED}"),
            app: None,
            base: base.to_path_buf(),
            parts: shared.iter().map(|name| base.join(name)).collect(),
        });
    }
    all
}

/// "Shop" from `Shop-` and Xcode's letters for where its project is.
fn app_name(folder: &str) -> &str {
    match folder.rsplit_once('-') {
        Some((app, mark)) if mark.len() == MARK && mark.bytes().all(|b| b.is_ascii_lowercase()) => {
            app
        }
        _ => folder,
    }
}

impl Build {
    pub fn title(&self) -> String {
        match &self.app {
            Some(app) => format!("Xcode · {app}"),
            None => "Xcode".into(),
        }
    }

    fn sizes(&self) -> Vec<Measured> {
        let measure = |part: &PathBuf| foldersize::measure(part, &[]);
        self.parts.iter().map(measure).collect()
    }

    fn bytes(&self) -> u64 {
        self.sizes().iter().map(|part| part.bytes).sum()
    }

    /// As the last look found it.
    pub fn last_bytes(&self) -> u64 {
        SIZES.get_or(self.key(), || self.bytes())
    }

    fn newest(&self) -> Option<SystemTime> {
        let newest = self.sizes().iter().filter_map(|part| part.newest).max();
        NEWEST.keep(self.key(), newest);
        newest
    }

    fn is_old(&self) -> bool {
        unused_for(self.newest(), DAY)
    }

    /// [`Build::is_old`] without going through one that changed less than a day before.
    fn is_old_by_now(&self) -> bool {
        unused_for(NEWEST.get_or(self.key(), || self.newest()), DAY) && self.is_old()
    }

    /// What the size is remembered by.
    fn key(&self) -> PathBuf {
        self.base.join(&self.id)
    }

    /// Why it can't go. Xcode that is open keeps what the apps share, and an app's
    /// folder that is new or that a program has open.
    fn used_by(
        &self,
        lines: &[String],
        is_old: impl FnOnce() -> bool,
        open: impl FnOnce() -> Result<Arc<Vec<PathBuf>>, String>,
    ) -> Result<Option<String>, String> {
        let own = match self.app {
            Some(_) => &self.parts[0],
            None => &self.base,
        };
        let Some(why) = Tool::Xcode.why_busy(lines, own) else {
            return Ok(None);
        };
        let named = own.to_string_lossy();
        let is_apart = self.app.is_some()
            && !lines.iter().any(|line| line.contains(&*named))
            && is_old()
            && !open()?.iter().any(|file| file.starts_with(own));
        Ok((!is_apart).then_some(why))
    }

    fn used_now(&self, is_old: impl FnOnce() -> bool) -> Result<Option<String>, String> {
        self.used_by(&running_programs()?, is_old, || open_in(&self.base))
    }

    pub fn look(&self, id: String) -> Result<Look, String> {
        let sizes = self.sizes();
        let all: Measured = sizes.iter().copied().sum();
        SIZES.keep(self.key(), all.bytes);
        NEWEST.keep(self.key(), all.newest);
        let is_old = unused_for(all.newest, DAY);
        let lines = programs_lately()?;
        if let Some(why) = self.used_by(&lines, || is_old, || open_lately(&self.base))? {
            return Ok(Look::left_alone(why, true));
        }
        let mut parts: Vec<Part> = self
            .parts
            .iter()
            .zip(&sizes)
            .filter(|(_, size)| size.bytes > 0)
            .map(|(part, size)| Part {
                path: part
                    .file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .into(),
                bytes: size.bytes,
            })
            .collect();
        parts.sort_by_key(|part| std::cmp::Reverse(part.bytes));
        Ok(Look::of([Item {
            folder: self.app.clone(),
            used_at: all.newest.and_then(unix),
            tick: is_old,
            parts,
            root: Some(self.base.to_string_lossy().into_owned()),
            ..Item::new(id, Group::Build, "Xcode", all.bytes)
        }]))
    }

    /// Also when that can't be told. Someone may wait for hours until it isn't, and
    /// that is asked every few minutes.
    pub fn is_used(&self) -> bool {
        self.used_now(|| self.is_old_by_now()) != Ok(None)
    }

    pub fn clean(&self, is_allowed: impl FnOnce() -> Result<(), String>) -> Result<u64, String> {
        let bytes = last_size(&self.key(), || self.bytes());
        ensure_unused("Xcode", self.used_now(|| self.is_old()))?;
        is_allowed()?;
        self.remove()?;
        Ok(bytes)
    }

    fn remove(&self) -> Result<(), String> {
        self.parts.iter().try_for_each(|part| delete(part))
    }
}

/// [`open_in`] for the page, which asks for one app after another.
fn open_lately(base: &Path) -> Result<Arc<Vec<PathBuf>>, String> {
    static OPEN: TtlCache<PathBuf, Arc<Vec<PathBuf>>> = TtlCache::new(Duration::from_secs(20));
    OPEN.try_get_or(base.to_path_buf(), || open_in(base))
}

/// The files in `base` that the owner's programs have open.
fn open_in(base: &Path) -> Result<Arc<Vec<PathBuf>>, String> {
    let mut ask = osproc::command("/usr/sbin/lsof");
    ask.args(["-w", "-n", "-P", "-F", "n", "-u"]).arg(whoami()?);
    let said = output_within(ask, Duration::from_secs(20))?;
    Ok(Arc::new(files_in(base, &said)))
}

#[cfg(unix)]
fn whoami() -> Result<String, String> {
    Ok(unsafe { libc::getuid() }.to_string())
}

#[cfg(not(unix))]
fn whoami() -> Result<String, String> {
    Err("Xcode is only on a Mac".into())
}

fn files_in(base: &Path, said: &str) -> Vec<PathBuf> {
    said.lines()
        .filter_map(|line| line.strip_prefix('n').map(PathBuf::from))
        .filter(|file| file.starts_with(base))
        .collect()
}

#[cfg(test)]
#[path = "xcode_tests.rs"]
mod tests;
