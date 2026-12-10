// A commit that takes a skill out of Git deletes its files in each checkout it
// reaches, but not the ones Git ignores, so the folder stays with no SKILL.md. No
// agent reads that as a skill, and it stands where the original's skill would be
// linked, so the checkout's agents lose the skill. It's cleared before the link.
use crate::lpm_commands_git::{CLAUDE_ROOT, SHARED_ROOT};
use std::path::Path;

/// Clears what Git left of `name` in the checkout at `root`, with the original's
/// skill at `target`. A folder whose every file the original holds as it is goes;
/// one holding anything else goes to `trash`, so nothing is lost.
pub(crate) fn clear(
    root: &Path,
    target: &Path,
    name: &str,
    trash: &dyn Fn(&Path) -> Result<(), String>,
) {
    for dir in [SHARED_ROOT, CLAUDE_ROOT] {
        let place = root.join(dir).join(name);
        if !is_leftover(&place) {
            continue;
        }
        let cleared = if held_in(&place, target) {
            std::fs::remove_dir_all(&place).map_err(|e| e.to_string())
        } else {
            trash(&place)
        };
        if let Err(e) = cleared {
            eprintln!(
                "lpm: couldn't clear what Git left of /{name} at {}: {e}",
                place.display()
            );
        }
    }
}

fn is_leftover(place: &Path) -> bool {
    std::fs::symlink_metadata(place).is_ok_and(|m| m.is_dir())
        && std::fs::symlink_metadata(place.join("SKILL.md")).is_err()
}

/// Whether every file under `dir` is at the same place under `target`, the same.
fn held_in(dir: &Path, target: &Path) -> bool {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return false;
    };
    entries.into_iter().all(|entry| {
        let Ok(entry) = entry else {
            return false;
        };
        let there = target.join(entry.file_name());
        match entry.file_type() {
            Ok(kind) if kind.is_dir() => held_in(&entry.path(), &there),
            Ok(kind) if kind.is_file() => same_file(&entry.path(), &there),
            _ => false,
        }
    })
}

fn same_file(a: &Path, b: &Path) -> bool {
    let (Ok(meta_a), Ok(meta_b)) = (std::fs::metadata(a), std::fs::metadata(b)) else {
        return false;
    };
    meta_b.is_file()
        && meta_a.len() == meta_b.len()
        && std::fs::read(a).ok() == std::fs::read(b).ok()
}

#[cfg(test)]
#[path = "lpm_commands_leftovers_tests.rs"]
mod tests;
