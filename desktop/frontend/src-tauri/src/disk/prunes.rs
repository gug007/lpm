//! pnpm and uv keep what they download in one place that projects link to, so
//! deleting all of it could break them. Both have a command of their own that
//! deletes only what nothing links to, and that is what runs here. What it would
//! free is worked out by the same rule.
use super::caches::{ensure_unused, parts};
use super::tools::{output_within, programs_lately, Tool};
use super::{is_real_dir, unix, whole_size, Group, Item, Look};
use crate::foldersize::{self, Measured};
use crate::{osproc, sys};
use std::collections::HashSet;
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

const SOON: Duration = Duration::from_secs(30);
const LONG: Duration = Duration::from_secs(10 * 60);

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) enum Prune {
    Pnpm,
    Uv,
}

pub(super) fn all() -> impl Iterator<Item = Prune> {
    let here = |own: &Prune| own.base().is_some() && sys::which(own.id());
    [Prune::Pnpm, Prune::Uv].into_iter().filter(here)
}

pub(super) fn find(id: &str) -> Option<Prune> {
    [Prune::Pnpm, Prune::Uv]
        .into_iter()
        .find(|own| own.id() == id)
}

impl Prune {
    /// Also the command's name.
    pub fn id(self) -> &'static str {
        match self {
            Prune::Pnpm => "pnpm",
            Prune::Uv => "uv",
        }
    }

    fn tool(self) -> Tool {
        match self {
            Prune::Pnpm => Tool::Pnpm,
            Prune::Uv => Tool::Uv,
        }
    }

    /// Where it keeps them by default. One moved elsewhere isn't looked for.
    fn base(self) -> Option<PathBuf> {
        let (home, local) = (dirs::home_dir()?, dirs::data_local_dir()?);
        let base = match self {
            Prune::Pnpm if cfg!(target_os = "macos") => home.join("Library/pnpm/store"),
            Prune::Pnpm => local.join("pnpm/store"),
            Prune::Uv if cfg!(windows) => local.join("uv/cache"),
            Prune::Uv => home.join(".cache/uv"),
        };
        is_real_dir(&base).then_some(base)
    }

    fn ask(self, base: &Path, args: &[&str], patience: Duration) -> Result<String, String> {
        Ok(output_within(self.command(base, args), patience)?)
    }

    fn command(self, base: &Path, args: &[&str]) -> Command {
        let mut command = osproc::command(self.id());
        // Away from any project, which may ask for another version of the tool.
        command.args(args).current_dir(base);
        match self {
            Prune::Pnpm => command.arg("--store-dir").arg(base),
            Prune::Uv => command.arg("--cache-dir").arg(base),
        };
        command
    }

    /// What nothing links to any more.
    fn spare(self, base: &Path) -> Result<Measured, String> {
        match self {
            Prune::Pnpm => {
                // Each major version has a store of its own, and prunes only that.
                let said = self.ask(base, &["store", "path"], SOON)?;
                let store = PathBuf::from(said.lines().last().unwrap_or_default().trim());
                let is_in = store.starts_with(base) && store != base;
                Ok(match is_in {
                    // A file a project links to frees nothing, and isn't counted.
                    true => foldersize::measure(&store.join("files"), &[]),
                    false => Measured::default(),
                })
            }
            Prune::Uv => {
                let measure = |folder: &PathBuf| foldersize::measure(folder, &[]);
                Ok(unlinked(base).iter().map(measure).sum())
            }
        }
    }

    pub fn look(self, id: String) -> Result<Look, String> {
        let Some(base) = self.base() else {
            return Ok(Look::default());
        };
        if let Some(why) = self.tool().why_busy(&programs_lately()?, &base) {
            return Ok(Look::left_alone(why, true));
        }
        let spare = self.spare(&base)?;
        Ok(Look::of([Item {
            used_at: spare.newest.and_then(unix),
            tick: true,
            note: Some("Only what no project links to".into()),
            ..Item::new(id, Group::Caches, self.id(), spare.bytes)
        }]))
    }

    /// Also when that can't be told.
    pub fn is_used(self) -> bool {
        self.base()
            .is_some_and(|base| self.tool().used_by(&base) != Ok(None))
    }

    pub fn size(self) -> u64 {
        let spare = self.base().and_then(|base| self.spare(&base).ok());
        spare.map_or(0, |spare| spare.bytes)
    }

    /// Returns what it freed, by what is gone rather than what was expected.
    pub fn clean(self, may: impl FnOnce() -> Result<(), String>) -> Result<u64, String> {
        let Some(base) = self.base() else {
            return Ok(0);
        };
        let before = whole_size(&base);
        ensure_unused(self.id(), self.tool().used_by(&base))?;
        may()?;
        let prune: &[&str] = match self {
            Prune::Pnpm => &["store", "prune"],
            Prune::Uv => &["cache", "prune"],
        };
        self.ask(&base, prune, LONG)?;
        Ok(before.saturating_sub(whole_size(&base)))
    }
}

/// The folders of uv's cache that `uv cache prune` deletes: the environments of
/// commands run once, and each archive that no downloaded package is unpacked in.
fn unlinked(base: &Path) -> Vec<PathBuf> {
    let kinds = |kind: &str| -> Vec<PathBuf> {
        let is_kind = |dir: &PathBuf| {
            let name = dir.file_name().and_then(|name| name.to_str());
            name.and_then(|name| name.strip_prefix(kind))
                .is_some_and(|version| version.parse::<u32>().is_ok())
        };
        let mut all = parts(base, None);
        all.retain(|dir| is_real_dir(dir) && is_kind(dir));
        all
    };
    let mut linked: HashSet<OsString> = HashSet::new();
    let mut left = [kinds("wheels-v"), kinds("sdists-v")].concat();
    while let Some(dir) = left.pop() {
        for path in parts(&dir, None) {
            match is_real_dir(&path) {
                true if path.file_name().is_none_or(|name| name != "src") => left.push(path),
                true => {}
                false => linked.extend(archive_of(&path)),
            }
        }
    }
    let mut spare = kinds("environments-v");
    for archives in kinds("archive-v") {
        let is_spare = |dir: &PathBuf| dir.file_name().is_some_and(|name| !linked.contains(name));
        spare.extend(parts(&archives, None).into_iter().filter(is_spare));
    }
    spare
}

/// The archive a downloaded package is unpacked in.
#[cfg(not(windows))]
fn archive_of(link: &Path) -> Option<OsString> {
    Some(std::fs::read_link(link).ok()?.file_name()?.to_owned())
}

/// There it's a small file that says "archive-v0/Q9hTlMmLNxZwPanN".
#[cfg(windows)]
fn archive_of(link: &Path) -> Option<OsString> {
    if std::fs::symlink_metadata(link).ok()?.len() > 200 {
        return None;
    }
    let said = std::fs::read_to_string(link).ok()?;
    let (_, archive) = said.trim().strip_prefix("archive-v")?.split_once('/')?;
    Some(archive.into())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write(path: &Path) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, vec![b'x'; 64 * 1024]).unwrap();
    }

    fn link(base: &Path, at: &str, archive: &str) {
        let at = base.join(at);
        std::fs::create_dir_all(at.parent().unwrap()).unwrap();
        #[cfg(unix)]
        std::os::unix::fs::symlink(format!("../../../archive-v0/{archive}"), at).unwrap();
        #[cfg(windows)]
        std::fs::write(at, format!("archive-v0/{archive}")).unwrap();
    }

    #[test]
    fn what_a_package_of_uv_is_unpacked_in_stays() {
        let dir = tempfile::tempdir().unwrap();
        let base = dir.path();
        for archive in ["wheel", "built", "tool", "old"] {
            write(&base.join("archive-v0").join(archive).join("lib/x.py"));
        }
        link(base, "wheels-v8/pypi/httpx/1.0-py3", "wheel");
        link(base, "sdists-v11/pypi/six/1.0/wheel", "built");
        link(base, "environments-v2/uvx/a", "tool");
        write(&base.join("wheels-v8/pypi/httpx/1.0-py3.http"));
        let mut spare = unlinked(base);
        spare.sort();
        let spare: Vec<&Path> = spare
            .iter()
            .map(|p| p.strip_prefix(base).unwrap())
            .collect();
        let said = ["archive-v0/old", "archive-v0/tool", "environments-v2"];
        assert_eq!(spare, said.map(Path::new));
    }

    #[test]
    fn a_cache_that_is_not_laid_out_like_uvs_offers_nothing() {
        let dir = tempfile::tempdir().unwrap();
        write(&dir.path().join("archive/old/x"));
        write(&dir.path().join("environments-next/a/x"));
        assert!(unlinked(dir.path()).is_empty());
    }

    #[test]
    fn each_is_pointed_at_the_place_that_was_measured() {
        let base = Path::new("/keeps/it");
        let said = |own: Prune, args: &[&str]| {
            let command = own.command(base, args);
            let args = command.get_args().map(|a| a.to_string_lossy());
            args.collect::<Vec<_>>().join(" ")
        };
        assert_eq!(
            said(Prune::Pnpm, &["store", "prune"]),
            "store prune --store-dir /keeps/it"
        );
        assert_eq!(
            said(Prune::Uv, &["cache", "prune"]),
            "cache prune --cache-dir /keeps/it"
        );
    }
}
