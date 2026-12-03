// Global skills lpm didn't make that the person shared (Share in the Skills tab), on
// config sync. The choice is kept in the global layout, which syncs too, so every
// computer agrees on what is shared, and an update that replaces a skill's folder
// can't undo it. Each skill crosses as one unit, as an lpm skill does, under a kind
// of its own, so an older lpm never sees one.
//
// A skill this computer reads through a link, from a clone, is sent but never
// written: the clone is where it comes from here, and git owns its files. A shared
// skill that is gone crosses as a delete, as an lpm skill's does; one that is only
// unshared stays where it is on every computer.
use crate::lpm_commands::{check_name, global_store, valid_name, CommandFs, LocalFs, Snapshot};
use crate::peersync::{ItemDigest, SyncItem, WireItem};
use crate::skillsync;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

pub(crate) const KIND: &str = "shared-skill";

/// One computer's side of it.
#[derive(Serialize, Deserialize, Default, Clone, Debug)]
pub struct SharedSkills {
    pub skills: BTreeMap<String, ItemDigest>,
    /// Names that must stay as they are here: a skill that isn't shared, an lpm
    /// skill, and a shared one that can't be read.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub held: Vec<String>,
    /// Shared skills read through a link here, which are sent but never written.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub links: Vec<String>,
}

pub(crate) fn sorted_out(fs: &LocalFs, snap: &Snapshot) -> SharedSkills {
    let mut out = SharedSkills::default();
    out.held.extend(snap.files.iter().map(|f| f.name.clone()));
    let names: BTreeSet<&String> = snap.others.iter().collect();
    for name in names {
        let folder = if valid_name(name) && snap.layout.is_shared(name) {
            fs.real_dir(name)
                .and_then(|(dir, linked)| Some((skillsync::read_folder(&dir)?, linked)))
        } else {
            None
        };
        match folder {
            Some((folder, linked)) => {
                let hash = skillsync::digest(&folder.files);
                out.skills.insert(
                    name.clone(),
                    ItemDigest {
                        hash,
                        mtime: folder.mtime,
                        ..Default::default()
                    },
                );
                if linked {
                    out.links.push(name.clone());
                }
            }
            None => out.held.push(name.clone()),
        }
    }
    out.held.sort();
    out.held.dedup();
    out
}

/// What a sync between two computers may touch.
pub(crate) fn units<'a>(a: &'a SharedSkills, b: &'a SharedSkills) -> BTreeSet<&'a String> {
    a.skills
        .keys()
        .chain(b.skills.keys())
        .filter(|n| !a.held.contains(n) && !b.held.contains(n))
        .collect()
}

/// Whether `item` would land on a skill its computer reads through a link.
pub(crate) fn lands_on_link(local: &SharedSkills, remote: &SharedSkills, item: &SyncItem) -> bool {
    let side = if item.direction == "toLocal" {
        local
    } else {
        remote
    };
    side.links.contains(&item.name)
}

/// Shared skills left on one computer because the other keeps something else
/// under that name.
pub(crate) fn skipped(a: &SharedSkills, b: &SharedSkills) -> Vec<String> {
    let blocked = |from: &SharedSkills, by: &SharedSkills| {
        from.skills
            .iter()
            .filter(|(n, d)| !d.deleted && by.held.contains(n))
            .map(|(n, _)| n.clone())
            .collect::<Vec<_>>()
    };
    let mut names = blocked(a, b);
    names.extend(blocked(b, a));
    names
}

fn shared_here(fs: &LocalFs, name: &str) -> Result<Snapshot, String> {
    check_name(name)?;
    let snap = fs.snapshot()?;
    if snap.files.iter().any(|f| f.name == name) {
        return Err(format!("/{name} is an lpm skill on this computer"));
    }
    Ok(snap)
}

fn shared_only(fs: &LocalFs, name: &str) -> Result<(), String> {
    if !shared_here(fs, name)?.layout.is_shared(name) {
        return Err(format!("/{name} isn't shared on this computer"));
    }
    Ok(())
}

/// The skill's folder here, never one read through a link: git owns a clone's files.
fn own_dir(fs: &LocalFs, name: &str) -> Result<Option<PathBuf>, String> {
    match fs.real_dir(name) {
        Some((_, true)) => Err(format!("/{name} is a link on this computer")),
        dir => Ok(dir.map(|(dir, _)| dir)),
    }
}

fn item_in(fs: &LocalFs, name: &str) -> Result<WireItem, String> {
    shared_only(fs, name)?;
    let folder = fs
        .real_dir(name)
        .and_then(|(dir, _)| skillsync::read_folder(&dir))
        .ok_or_else(|| format!("/{name} can't be synced"))?;
    skillsync::item_of(KIND, name, &folder)
}

/// The skill's own folder takes the files, wherever this computer keeps it; a new
/// one goes in the skills root, with Claude's link beside it.
fn apply_in(fs: &LocalFs, name: &str, json: &[u8]) -> Result<String, String> {
    let files = skillsync::decode_files(json)?;
    shared_here(fs, name)?;
    let target = own_dir(fs, name)?.unwrap_or_else(|| PathBuf::from(fs.location(name)));
    skillsync::land(&target, &files)?;
    fs.link_claude(name)?;
    Ok(skillsync::digest(&files))
}

fn delete_in(fs: &LocalFs, name: &str) -> Result<(), String> {
    shared_only(fs, name)?;
    let Some(dir) = own_dir(fs, name)? else {
        return Ok(());
    };
    std::fs::remove_dir_all(&dir).map_err(|e| e.to_string())?;
    fs.unlink_claude(name)
}

fn back_up_from(fs: &LocalFs, dst: &Path) -> Result<(), String> {
    let snap = fs.snapshot()?;
    for name in snap.others.iter().filter(|n| snap.layout.is_shared(n)) {
        if let Some((dir, false)) = fs.real_dir(name) {
            std::fs::create_dir_all(dst).map_err(|e| e.to_string())?;
            crate::lpm_commands::copy_tree(&dir, &dst.join(name)).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

/// None when the list can't be read, which must not look like every skill gone.
pub(crate) fn local_list() -> Option<SharedSkills> {
    let fs = global_store();
    if fs.is_unreadable() {
        return None;
    }
    let snap = crate::lpm_commands::current(&fs).ok()?;
    Some(sorted_out(&fs, &snap))
}

pub(crate) fn read_item(name: &str) -> Result<WireItem, String> {
    item_in(&global_store(), name)
}

pub(crate) fn apply(name: &str, json: &[u8]) -> Result<String, String> {
    apply_in(&global_store(), name, json)
}

pub(crate) fn delete(name: &str) -> Result<(), String> {
    delete_in(&global_store(), name)
}

pub(crate) fn back_up(dst: &Path) -> Result<(), String> {
    back_up_from(&global_store(), dst)
}

#[cfg(test)]
#[path = "skillsync_shared_tests.rs"]
mod tests;
