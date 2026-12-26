//! Old versions of Cursor's agent, which it keeps after it updates: the one in a
//! terminal, and the one its editor installs for itself. Only where a link says
//! which one is current. Claude Code tidies up its own.
use super::tools::running_programs;
use super::{is_real_dir, last_size, unix, whole_size, Group, Item, Look, Place, SIZES};
use crate::claude_dirs::modified;
use crate::inuse;
use std::path::PathBuf;

pub(super) const PLACE: &str = "versions";
const VERSIONS: &str = "share/cursor-agent/versions";
const COMMANDS: &[&str] = &["agent", "cursor-agent"];

/// Where one installer keeps its versions, and the links that name the current one.
struct Shelf {
    id: &'static str,
    name: &'static str,
    local: PathBuf,
}

struct Version {
    folder: PathBuf,
    name: String,
}

fn shelves() -> Vec<Shelf> {
    let shelf = |id, name, base: Option<PathBuf>, rel: &str| {
        let local = base?.join(rel);
        is_real_dir(&local.join(VERSIONS)).then_some(Shelf { id, name, local })
    };
    [
        shelf("cursor", "Cursor agent", dirs::home_dir(), ".local"),
        shelf(
            "cursor-editor",
            "Cursor editor's agent",
            dirs::config_dir(),
            "Cursor/User/globalStorage/anysphere.cursor-agent-worker/agent-cli/.local",
        ),
    ]
    .into_iter()
    .flatten()
    .collect()
}

impl Shelf {
    /// Of a real version, not what an update left half done.
    fn all(&self) -> Vec<Version> {
        let read = std::fs::read_dir(self.local.join(VERSIONS));
        read.into_iter()
            .flatten()
            .flatten()
            .filter_map(|entry| {
                let name = entry.file_name().into_string().ok()?;
                let folder = entry.path();
                let is_version = name.starts_with(|c: char| c.is_ascii_digit());
                (is_version && is_real_dir(&folder)).then_some(Version { folder, name })
            })
            .collect()
    }

    /// The versions its commands lead to.
    fn current(&self) -> Vec<String> {
        let Ok(versions) = dunce::canonicalize(self.local.join(VERSIONS)) else {
            return Vec::new();
        };
        let led_to = COMMANDS.iter().filter_map(|command| {
            let target = dunce::canonicalize(self.local.join("bin").join(command)).ok()?;
            let inside = target.strip_prefix(&versions).ok()?;
            let version = inside.components().next()?;
            Some(version.as_os_str().to_string_lossy().into_owned())
        });
        let mut current: Vec<String> = led_to.collect();
        current.dedup();
        current
    }

    /// Without the current one, the newest and any that runs. None at all when
    /// nothing says which one is current.
    fn old(&self, lines: &[String]) -> Vec<Version> {
        let current = self.current();
        if current.is_empty() {
            return Vec::new();
        }
        let mut all = self.all();
        let newest = all.iter().map(|version| version.name.clone()).max();
        let latest = all
            .iter()
            .max_by_key(|version| modified(&version.folder))
            .map(|version| version.name.clone());
        let stays: Vec<String> = current.into_iter().chain(newest).chain(latest).collect();
        all.retain(|version| !stays.contains(&version.name) && !version.is_running(lines));
        all
    }
}

impl Version {
    fn is_running(&self, lines: &[String]) -> bool {
        let at = format!("cursor-agent/versions/{}", self.name);
        lines
            .iter()
            .any(|line| line.replace('\\', "/").contains(&at))
    }
}

pub(super) fn places() -> Vec<Place> {
    let any = !shelves().is_empty();
    any.then(|| Place::new(PLACE, "Old agent versions"))
        .into_iter()
        .collect()
}

pub(super) fn look() -> Result<Look, String> {
    let lines = running_programs()?;
    let items = shelves().into_iter().flat_map(|shelf| {
        let old = shelf.old(&lines);
        old.into_iter().map(move |version| {
            let bytes = whole_size(&version.folder);
            SIZES.keep(version.folder.clone(), bytes);
            Item {
                used_at: modified(&version.folder).and_then(unix),
                note: Some(format!("Replaced by {}", shelf.current().join(" and "))),
                ..Item::new(
                    format!("version/{}/{}", shelf.id, version.name),
                    Group::Versions,
                    format!("{} {}", shelf.name, version.name),
                    bytes,
                )
            }
        })
    });
    Ok(Look::of(items.collect::<Vec<_>>()))
}

pub(super) fn clean(id: &str) -> Result<u64, String> {
    let known = id.split_once('/').and_then(|(shelf, name)| {
        let shelf = shelves().into_iter().find(|s| s.id == shelf)?;
        let version = shelf.all().into_iter().find(|v| v.name == name)?;
        Some((shelf, version))
    });
    let Some((shelf, version)) = known else {
        return Ok(0);
    };
    let bytes = last_size(&version.folder, || whole_size(&version.folder));
    let old = shelf.old(&running_programs()?);
    let may_go = old.iter().any(|v| v.name == version.name);
    if !may_go || inuse::has_program_in(&version.folder) {
        return Err("It's in use, so it stays.".into());
    }
    crate::config::remove_folder(&version.folder)?;
    Ok(bytes)
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::path::Path;

    fn shelf(local: &Path, versions: &[&str], current: Option<&str>) -> Shelf {
        for version in versions {
            std::fs::create_dir_all(local.join(VERSIONS).join(version)).unwrap();
            std::fs::write(local.join(VERSIONS).join(version).join("cursor-agent"), "").unwrap();
        }
        std::fs::create_dir_all(local.join("bin")).unwrap();
        if let Some(version) = current {
            let target = local.join(VERSIONS).join(version).join("cursor-agent");
            std::os::unix::fs::symlink(target, local.join("bin/cursor-agent")).unwrap();
        }
        Shelf {
            id: "cursor",
            name: "Cursor agent",
            local: local.into(),
        }
    }

    fn old(shelf: &Shelf, lines: &[&str]) -> Vec<String> {
        let lines: Vec<String> = lines.iter().map(|line| line.to_string()).collect();
        let mut old: Vec<String> = shelf.old(&lines).into_iter().map(|v| v.name).collect();
        old.sort();
        old
    }

    const ALL: &[&str] = &[
        "2026.07.20-a",
        "2026.08.11-b",
        "2026.09.28-c",
        "2026.10.01-d",
        ".tmp-2026.08.11-b-1",
    ];

    fn touch(shelf: &Shelf, version: &str) {
        let folder = shelf.local.join(VERSIONS).join(version);
        let later = std::time::SystemTime::now() + std::time::Duration::from_secs(60);
        let opened = std::fs::File::open(folder).unwrap();
        opened.set_modified(later).unwrap();
    }

    #[test]
    fn the_current_the_newest_and_a_running_one_stay() {
        let dir = tempfile::tempdir().unwrap();
        let shelf = shelf(dir.path(), ALL, Some("2026.09.28-c"));
        touch(&shelf, "2026.10.01-d");
        assert_eq!(old(&shelf, &[]), ["2026.07.20-a", "2026.08.11-b"]);
        let running = "/me/.local/share/cursor-agent/versions/2026.07.20-a/node index.js";
        assert_eq!(old(&shelf, &[running]), ["2026.08.11-b"]);
    }

    #[test]
    fn the_one_installed_last_stays_whatever_its_name() {
        let dir = tempfile::tempdir().unwrap();
        let shelf = shelf(dir.path(), ALL, Some("2026.10.01-d"));
        touch(&shelf, "2026.07.20-a");
        assert_eq!(old(&shelf, &[]), ["2026.08.11-b", "2026.09.28-c"]);
    }

    #[test]
    fn nothing_goes_when_no_command_says_which_one_is_current() {
        let dir = tempfile::tempdir().unwrap();
        assert!(old(&shelf(dir.path(), ALL, None), &[]).is_empty());
        let elsewhere = tempfile::tempdir().unwrap();
        let file = elsewhere.path().join("cursor-agent");
        std::fs::write(&file, "").unwrap();
        std::os::unix::fs::symlink(&file, dir.path().join("bin/cursor-agent")).unwrap();
        assert!(old(&shelf(dir.path(), ALL, None), &[]).is_empty());
    }
}
