//! What package managers and build tools keep so the next install or build is
//! faster. Each one fills up again by itself. Only a cache whose tool copes with
//! it gone is emptied (cache_list.rs); of pnpm's and uv's, which projects link to,
//! only what nothing links to goes (prunes.rs), and of npx's, where MCP servers run
//! from, only old ones (npx.rs).
use super::cache_list::{here, Cache};
use super::prunes::{self, Prune};
use super::tools::programs_lately;
use super::{
    emptied, is_real_dir, keep, last_size, npx, unix, xcode, Group, Item, Look, Place, SIZES,
};
use crate::foldersize;
use std::path::{Path, PathBuf};

/// One of them, by how it is looked at and cleaned.
enum Source {
    Plain(Cache),
    Prune(Prune),
    Npx,
    Xcode(xcode::Build),
}

fn all() -> Vec<Source> {
    let plain = here().into_iter().map(Source::Plain);
    let npx = npx::any().then_some(Source::Npx);
    plain
        .chain(prunes::all().map(Source::Prune))
        .chain(npx)
        .chain(xcode::all().into_iter().map(Source::Xcode))
        .collect()
}

fn find(id: &str) -> Option<Source> {
    if id == npx::ID {
        return Some(Source::Npx);
    }
    let plain = || here().into_iter().find(|cache| cache.id == id);
    prunes::find(id)
        .map(Source::Prune)
        .or_else(|| xcode::find(id).map(Source::Xcode))
        .or_else(|| plain().map(Source::Plain))
}

impl Source {
    fn place(&self) -> Place {
        let (id, title) = match self {
            Source::Plain(cache) => (cache.id, cache.title()),
            Source::Prune(own) => (own.id(), own.id().into()),
            Source::Npx => (npx::ID, "npx".into()),
            Source::Xcode(build) => (build.id.as_str(), build.title()),
        };
        Place {
            kept: keep::is_kept(&item_id(id), None),
            ..Place::new(item_id(id), title)
        }
    }
}

/// The folders of all of them here.
pub(super) fn folders() -> Vec<PathBuf> {
    let caches = here().into_iter().map(|cache| cache.path);
    caches.chain(xcode::base()).collect()
}

pub(super) fn places() -> Vec<Place> {
    all().iter().map(Source::place).collect()
}

pub(super) fn look(id: &str) -> Result<Look, String> {
    if keep::has(&item_id(id), None)? {
        return Ok(Look::kept());
    }
    let mut look = match find(id) {
        Some(Source::Plain(cache)) => look_in(cache)?,
        Some(Source::Prune(own)) => own.look(item_id(id))?,
        Some(Source::Npx) => npx::look(item_id(id))?,
        Some(Source::Xcode(build)) => build.look(item_id(id))?,
        None => Look::default(),
    };
    for item in &mut look.items {
        item.emptied_at = emptied::at(&item.id).filter(|_| item.group == Group::Caches);
    }
    Ok(look)
}

fn look_in(cache: Cache) -> Result<Look, String> {
    if let Some(why) = cache.tool.why_busy(&programs_lately()?, &cache.path) {
        return Ok(Look::left_alone(why, true));
    }
    let item = measured(&cache);
    SIZES.keep(cache.path, item.bytes);
    Ok(Look::of([item]))
}

/// Also when that can't be told.
pub(super) fn is_used(id: &str) -> bool {
    match find(id) {
        Some(Source::Plain(cache)) => cache.tool.used_by(&cache.path) != Ok(None),
        Some(Source::Prune(own)) => own.is_used(),
        Some(Source::Xcode(build)) => build.is_used(),
        Some(Source::Npx) | None => false,
    }
}

pub(super) fn size(id: &str) -> u64 {
    match find(id) {
        Some(Source::Plain(cache)) => measured(&cache).bytes,
        Some(Source::Prune(own)) => own.size(),
        Some(Source::Xcode(build)) => build.last_bytes(),
        Some(Source::Npx) | None => 0,
    }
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
        folder: cache.part.map(str::to_string),
        used_at: all.newest.and_then(unix),
        tick: true,
        note: cache.note.map(str::to_string),
        ..Item::new(
            item_id(cache.id),
            Group::Caches,
            cache.tool.name(),
            all.bytes,
        )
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
    let is_allowed = || keep::ensure_allowed(&item_id(id), None);
    let freed = match find(id) {
        Some(Source::Plain(cache)) => empty_one(&cache, is_allowed)?,
        Some(Source::Prune(own)) => own.clean(is_allowed)?,
        Some(Source::Npx) => is_allowed().and_then(|()| npx::clean())?,
        // A build goes by its age, not by when lpm last emptied it.
        Some(Source::Xcode(build)) => return build.clean(is_allowed),
        None => 0,
    };
    if freed > 0 {
        emptied::note(&item_id(id));
    }
    Ok(freed)
}

fn empty_one(
    cache: &Cache,
    is_allowed: impl FnOnce() -> Result<(), String>,
) -> Result<u64, String> {
    let bytes = last_size(&cache.path, || measured(cache).bytes);
    ensure_unused(cache.tool.name(), cache.tool.used_by(&cache.path))?;
    is_allowed()?;
    empty(&cache.path, cache.keep)?;
    Ok(bytes)
}

/// `used` is what uses something of `name`'s, if that can be told.
pub(super) fn ensure_unused(
    name: &str,
    used: Result<Option<String>, String>,
) -> Result<(), String> {
    match used {
        Ok(None) => Ok(()),
        Ok(Some(why)) => Err(format!("{why}.")),
        Err(why) => Err(format!(
            "lpm couldn't check whether {name} is running: {why}"
        )),
    }
}

/// Deletes all that is in `folder` but `keep`. A link goes, not what it leads to.
pub(super) fn empty(folder: &Path, keep: Option<&str>) -> Result<(), String> {
    parts(folder, keep).iter().try_for_each(|part| delete(part))
}

/// Deletes `part`, and only the link where it is one.
pub(super) fn delete(part: &Path) -> Result<(), String> {
    if is_real_dir(part) {
        return crate::config::remove_folder(part);
    }
    std::fs::remove_file(part)
        .or_else(|e| std::fs::remove_dir(part).map_err(|_| e))
        .map_err(|e| format!("{}: {e}", part.display()))
}

#[cfg(test)]
mod tests {
    use super::super::cache_list::tests::named;
    use super::*;

    fn write(path: PathBuf) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, vec![b'x'; 64 * 1024]).unwrap();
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

    #[cfg(unix)]
    #[test]
    fn go_modules_are_made_read_only_and_go_all_the_same() {
        use std::os::unix::fs::PermissionsExt;
        let home = tempfile::tempdir().unwrap();
        let modules = named(home.path(), "go-modules");
        let source = modules.path.join("github.com/a/b@v1.0.0/deep/x.go");
        write(source.clone());
        for path in source.ancestors().take(3) {
            let mode = if path.is_dir() { 0o555 } else { 0o444 };
            std::fs::set_permissions(path, std::fs::Permissions::from_mode(mode)).unwrap();
        }
        empty(&modules.path, modules.keep).unwrap();
        assert!(parts(&modules.path, None).is_empty());
    }
}
