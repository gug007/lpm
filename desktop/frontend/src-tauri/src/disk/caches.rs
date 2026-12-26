//! What package managers and build tools keep so the next install or build is
//! faster. Each one fills up again by itself. Only a cache whose tool copes with
//! it gone is here: not pnpm's store or uv's cache, which projects link to. Of
//! npx's, where MCP servers run from, only old ones go (npx.rs).
use super::tools::Tool;
use super::{
    is_real_dir, keep, last_size, npx, unix, unused_for, Group, Item, Look, Place, DAY, SIZES,
};
use crate::foldersize;
use std::path::{Path, PathBuf};

struct Cache {
    id: &'static str,
    tool: Tool,
    group: Group,
    path: PathBuf,
    /// Left in place: Go's fuzzing finds are the user's, not a cache.
    keep: Option<&'static str>,
}

/// Where each cache is by default. One moved elsewhere isn't looked for.
fn all(home: &Path, caches: &Path) -> Vec<Cache> {
    let cache = |id, tool, path| Cache {
        id,
        tool,
        group: Group::Caches,
        path,
        keep: None,
    };
    let npm = if cfg!(windows) {
        caches.join("npm-cache/_cacache")
    } else {
        home.join(".npm/_cacache")
    };
    let (yarn, pip) = if cfg!(windows) {
        ("Yarn/Cache", "pip/Cache")
    } else if cfg!(target_os = "macos") {
        ("Yarn", "pip")
    } else {
        ("yarn", "pip")
    };
    let mut out = vec![
        cache("npm", Tool::Npm, npm),
        cache("yarn", Tool::Yarn, caches.join(yarn)),
        cache("pip", Tool::Pip, caches.join(pip)),
        cache("gradle", Tool::Gradle, home.join(".gradle/caches")),
        Cache {
            keep: Some("fuzz"),
            ..cache("go", Tool::Go, caches.join("go-build"))
        },
    ];
    if cfg!(target_os = "macos") {
        let derived = home.join("Library/Developer/Xcode/DerivedData");
        out.extend([
            cache("cocoapods", Tool::CocoaPods, caches.join("CocoaPods")),
            Cache {
                group: Group::Build,
                ..cache("xcode", Tool::Xcode, derived)
            },
        ]);
    }
    out
}

fn here() -> Vec<Cache> {
    let (Some(home), Some(caches)) = (dirs::home_dir(), dirs::cache_dir()) else {
        return Vec::new();
    };
    let mut here = all(&home, &caches);
    here.retain(|cache| is_real_dir(&cache.path));
    here
}

fn find(id: &str) -> Option<Cache> {
    here().into_iter().find(|cache| cache.id == id)
}

/// The folders of all of them here.
pub(super) fn folders() -> Vec<PathBuf> {
    here().into_iter().map(|cache| cache.path).collect()
}

pub(super) fn places() -> Vec<Place> {
    let place = |id: &str, name: &str| Place {
        kept: keep::is_kept(&item_id(id), None),
        ..Place::new(item_id(id), name)
    };
    let mut places: Vec<Place> = here()
        .iter()
        .map(|cache| place(cache.id, cache.tool.name()))
        .collect();
    if npx::any() {
        places.push(place(npx::ID, "npx"));
    }
    places
}

pub(super) fn look(id: &str) -> Result<Look, String> {
    if keep::has(&item_id(id), None)? {
        return Ok(Look::kept());
    }
    if id == npx::ID {
        return npx::look(item_id(id));
    }
    let Some(cache) = find(id) else {
        return Ok(Look::default());
    };
    if let Some(why) = cache.tool.used_by(&cache.path)? {
        return Ok(Look::left_alone(why, true));
    }
    let item = measured(&cache);
    SIZES.keep(cache.path, item.bytes);
    Ok(Look::of([item]))
}

/// Also when that can't be told.
pub(super) fn is_used(id: &str) -> bool {
    find(id).is_some_and(|cache| {
        let used = cache.tool.used_by(&cache.path);
        !used.is_ok_and(|by| by.is_none())
    })
}

pub(super) fn size(id: &str) -> u64 {
    find(id).map_or(0, |cache| measured(&cache).bytes)
}

fn item_id(id: &str) -> String {
    format!("cache/{id}")
}

fn measured(cache: &Cache) -> Item {
    let kept: Vec<PathBuf> = cache
        .keep
        .iter()
        .map(|keep| cache.path.join(keep))
        .collect();
    let all = foldersize::measure(&cache.path, &kept);
    Item {
        used_at: all.newest.and_then(unix),
        tick: cache.group == Group::Caches || unused_for(all.newest, DAY),
        ..Item::new(item_id(cache.id), cache.group, cache.tool.name(), all.bytes)
    }
}

/// What is in `folder`, besides what it keeps.
pub(super) fn parts(folder: &Path, keep: Option<&str>) -> Vec<PathBuf> {
    std::fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| keep.is_none_or(|keep| entry.file_name() != keep))
        .map(|entry| entry.path())
        .collect()
}

pub(super) fn clean(id: &str) -> Result<u64, String> {
    if id == npx::ID {
        keep::ensure_allowed(&item_id(id), None)?;
        return npx::clean();
    }
    let Some(cache) = find(id) else {
        return Ok(0);
    };
    let bytes = last_size(&cache.path, || measured(&cache).bytes);
    let name = cache.tool.name();
    let used = cache
        .tool
        .used_by(&cache.path)
        .map_err(|why| format!("lpm couldn't check whether {name} is running: {why}"))?;
    if let Some(why) = used {
        return Err(format!("{why}."));
    }
    keep::ensure_allowed(&item_id(id), None)?;
    empty(&cache.path, cache.keep)?;
    Ok(bytes)
}

/// Deletes all that is in `folder` but `keep`. A link goes, not what it leads to.
pub(super) fn empty(folder: &Path, keep: Option<&str>) -> Result<(), String> {
    for part in parts(folder, keep) {
        if is_real_dir(&part) {
            crate::config::remove_folder(&part)?;
        } else {
            std::fs::remove_file(&part)
                .or_else(|e| std::fs::remove_dir(&part).map_err(|_| e))
                .map_err(|e| format!("{}: {e}", part.display()))?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write(path: PathBuf) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, vec![b'x'; 64 * 1024]).unwrap();
    }

    fn named(home: &Path, id: &str) -> Cache {
        let caches = home.join("Caches");
        all(home, &caches).into_iter().find(|c| c.id == id).unwrap()
    }

    #[test]
    fn empties_a_cache_and_nothing_beside_it() {
        let home = tempfile::tempdir().unwrap();
        let npm = named(home.path(), "npm");
        write(npm.path.join("content-v2/ab/cd"));
        write(npm.path.with_file_name("_npx/server/index.js"));
        write(npm.path.with_file_name("_logs/today.log"));
        empty(&npm.path, npm.keep).unwrap();
        assert!(parts(&npm.path, None).is_empty());
        assert!(npm.path.with_file_name("_npx/server/index.js").exists());
        assert!(npm.path.with_file_name("_logs/today.log").exists());
    }

    #[test]
    fn keeps_what_go_found_by_fuzzing() {
        let home = tempfile::tempdir().unwrap();
        let go = named(home.path(), "go");
        write(go.path.join("00/a"));
        write(go.path.join("trim.txt"));
        write(go.path.join("fuzz/pkg/FuzzParse/1"));
        empty(&go.path, go.keep).unwrap();
        assert_eq!(parts(&go.path, go.keep), Vec::<PathBuf>::new());
        assert!(go.path.join("fuzz/pkg/FuzzParse/1").exists());
    }

    #[cfg(unix)]
    #[test]
    fn a_cache_that_is_a_link_elsewhere_is_not_followed() {
        let home = tempfile::tempdir().unwrap();
        let npm = named(home.path(), "npm");
        let elsewhere = home.path().join("elsewhere");
        write(elsewhere.join("mine"));
        std::fs::create_dir_all(&npm.path).unwrap();
        std::os::unix::fs::symlink(&elsewhere, npm.path.join("content-v2")).unwrap();
        empty(&npm.path, npm.keep).unwrap();
        assert!(elsewhere.join("mine").exists());
        std::fs::remove_dir(&npm.path).unwrap();
        std::os::unix::fs::symlink(&elsewhere, &npm.path).unwrap();
        assert!(!is_real_dir(&npm.path));
    }

    #[test]
    fn every_cache_has_its_own_id_and_place() {
        let caches = all(Path::new("/home/me"), Path::new("/home/me/caches"));
        for (i, a) in caches.iter().enumerate() {
            for b in &caches[i + 1..] {
                assert_ne!(a.id, b.id);
                assert!(!a.path.starts_with(&b.path) && !b.path.starts_with(&a.path));
            }
        }
    }
}
