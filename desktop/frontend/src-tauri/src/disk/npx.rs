//! What npx installed to run something once, each in a folder of its own. npm
//! never deletes these, and the next npx of the same packages installs them
//! again. MCP servers run from here for days, so one goes only when it's old and
//! no program runs from it.
use super::tools::{running_programs, words};
use super::{is_real_dir, last_size, unix, unused_for, whole_size, Group, Item, Look, Part, DAY, SIZES};
use crate::claude_dirs::modified;
use crate::inuse;
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

/// Beside the download caches, which it is one of on the page.
pub(super) const ID: &str = "npx";
const UNUSED: Duration = Duration::from_secs(30 * DAY.as_secs());

#[derive(Debug)]
struct Install {
    folder: PathBuf,
    /// As npx was asked for them: "@playwright/mcp@latest".
    packages: Vec<String>,
}

fn base() -> Option<PathBuf> {
    let base = if cfg!(windows) {
        dirs::cache_dir()?.join("npm-cache/_npx")
    } else {
        dirs::home_dir()?.join(".npm/_npx")
    };
    is_real_dir(&base).then_some(base)
}

fn all_in(base: &Path) -> Vec<Install> {
    let read = std::fs::read_dir(base).into_iter().flatten().flatten();
    read.map(|entry| entry.path())
        .filter(|folder| is_real_dir(folder))
        .map(|folder| Install {
            packages: packages(&folder),
            folder,
        })
        .collect()
}

fn packages(folder: &Path) -> Vec<String> {
    let said = std::fs::read(folder.join("package.json"))
        .ok()
        .and_then(|bytes| serde_json::from_slice::<Value>(&bytes).ok())
        .unwrap_or_default();
    let asked = said["_npx"]["packages"].as_array().into_iter().flatten();
    let asked: Vec<String> = asked
        .filter_map(Value::as_str)
        .map(str::to_string)
        .collect();
    if !asked.is_empty() {
        return asked;
    }
    let installed = said["dependencies"].as_object().into_iter().flatten();
    installed.map(|(name, _)| name.clone()).collect()
}

/// `@scope/name@1.2` is the package `@scope/name`.
fn without_version(package: &str) -> &str {
    match package.rfind('@') {
        Some(at) if at > 0 => &package[..at],
        _ => package,
    }
}

impl Install {
    fn name(&self) -> String {
        match self.packages.is_empty() {
            true => self
                .folder
                .file_name()
                .map_or_else(String::new, |name| name.to_string_lossy().into_owned()),
            false => self.packages.join(", "),
        }
    }

    /// npx takes a lock in the folder each time it runs what's there.
    fn used(&self) -> Option<SystemTime> {
        ["", "package.json", "package-lock.json"]
            .iter()
            .filter_map(|file| modified(&self.folder.join(file)))
            .max()
    }

    /// Whether one of `lines`, what every program was started with, runs from it,
    /// or is the npx that waits for one that does.
    fn is_running(&self, lines: &[String]) -> bool {
        let at = self.folder.to_string_lossy().replace('\\', "/");
        lines.iter().any(|line| {
            line.replace('\\', "/").contains(&at)
                || (is_npx(line)
                    && words(line).iter().any(|word| {
                        self.packages
                            .iter()
                            .any(|own| without_version(own) == without_version(word))
                    }))
        })
    }

    fn may_go(&self, lines: &[String]) -> bool {
        unused_for(self.used(), UNUSED) && !self.is_running(lines)
    }
}

fn is_npx(line: &str) -> bool {
    line.contains("npm exec") || line.contains("npx") || line.contains("npm-cli.js")
}

pub(super) fn any() -> bool {
    base().is_some()
}

pub(super) fn look(id: String) -> Result<Look, String> {
    let Some(base) = base() else {
        return Ok(Look::default());
    };
    let lines = running_programs()?;
    let mut old = all_in(&base);
    old.retain(|install| install.may_go(&lines));
    let used = old.iter().filter_map(Install::used).max();
    let mut parts: Vec<Part> = old
        .iter()
        .map(|install| {
            let bytes = whole_size(&install.folder);
            SIZES.keep(install.folder.clone(), bytes);
            Part {
                path: install.name(),
                bytes,
            }
        })
        .collect();
    parts.sort_by_key(|part| std::cmp::Reverse(part.bytes));
    let bytes = parts.iter().map(|part| part.bytes).sum();
    Ok(Look::of([Item {
        used_at: used.and_then(unix),
        tick: true,
        note: Some("Commands not run with npx for a month".into()),
        parts,
        ..Item::new(id, Group::Caches, "npx", bytes)
    }]))
}

pub(super) fn clean() -> Result<u64, String> {
    let Some(base) = base() else {
        return Ok(0);
    };
    let lines = running_programs()
        .map_err(|why| format!("lpm couldn't check whether npx is running: {why}"))?;
    let mut freed = 0;
    for install in all_in(&base) {
        if !install.may_go(&lines) || inuse::has_program_in(&install.folder) {
            continue;
        }
        let bytes = last_size(&install.folder, || whole_size(&install.folder));
        crate::config::remove_folder(&install.folder)?;
        freed += bytes;
    }
    Ok(freed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(unix)]
    fn made(base: &Path, id: &str, package: &str, days: u64) -> Install {
        let folder = base.join(id);
        std::fs::create_dir_all(folder.join("node_modules")).unwrap();
        let file = folder.join("package.json");
        let said = serde_json::json!({ "_npx": { "packages": [package] } });
        std::fs::write(&file, said.to_string()).unwrap();
        let at = SystemTime::now() - Duration::from_secs(days * DAY.as_secs());
        for path in [&file, &folder] {
            let opened = std::fs::File::open(path).unwrap();
            opened.set_modified(at).unwrap();
        }
        all_in(base)
            .into_iter()
            .find(|install| install.folder == folder)
            .unwrap()
    }

    #[cfg(unix)]
    #[test]
    fn an_old_one_goes_and_one_from_this_month_stays() {
        let base = tempfile::tempdir().unwrap();
        assert!(made(base.path(), "aa", "cowsay", 45).may_go(&[]));
        assert!(!made(base.path(), "bb", "cowsay", 3).may_go(&[]));
    }

    #[cfg(unix)]
    #[test]
    fn age_alone_is_not_enough_while_something_runs_from_it() {
        let base = tempfile::tempdir().unwrap();
        let old = made(base.path(), "aa11", "@playwright/mcp@latest", 45);
        let bin = old.folder.join("node_modules/.bin/mcp");
        for line in [
            format!("node {}", bin.display()),
            "npm exec @playwright/mcp@latest".into(),
            "node /usr/local/bin/npx -y @playwright/mcp".into(),
        ] {
            assert!(!old.may_go(&[line.clone()]), "{line}");
        }
        for line in [
            "npm exec @playwright/test",
            "claude look at @playwright/mcp",
            "node server.js",
        ] {
            assert!(old.may_go(&[line.into()]), "{line}");
        }
    }

    #[test]
    fn is_named_for_what_it_runs() {
        let base = tempfile::tempdir().unwrap();
        for (id, said, name) in [
            (
                "aa",
                r#"{"dependencies":{"cowsay":"^1"},"_npx":{"packages":["cowsay@1"]}}"#,
                "cowsay@1",
            ),
            ("bb", r#"{"dependencies":{"babel":"^5"}}"#, "babel"),
            ("cc", "{", "cc"),
        ] {
            let folder = base.path().join(id);
            std::fs::create_dir_all(&folder).unwrap();
            std::fs::write(folder.join("package.json"), said).unwrap();
            let packages = packages(&folder);
            assert_eq!(Install { folder, packages }.name(), name);
        }
    }
}
