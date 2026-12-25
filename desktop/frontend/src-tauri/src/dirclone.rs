//! Copying a folder on macOS as pieces, each an APFS clone of a folder with all it
//! holds: many times quicker than `cp -c`, which clones file by file. Nothing else
//! can write to the disk until a piece is done, so pieces are kept small and lpm
//! makes one at a time. What can't be cloned is left to `cp`.
use crate::projects_crud::cp_c_r;
use std::collections::HashMap;
use std::ffi::{CString, OsStr, OsString};
use std::io::ErrorKind;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::{DirBuilderExt, FileTypeExt, MetadataExt, PermissionsExt};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// The most entries cloned in one call.
const PIECE: usize = 2_000;
/// The most where splitting costs more than the wait: a repository, whose files
/// should all be from one moment, and a folder that is mostly files, which would be
/// cloned one by one.
const LARGE_PIECE: usize = 10_000;
const MOSTLY_FILES: usize = 1_000;

/// Caches kept among installed packages, which come back by themselves.
const PACKAGE_CACHES: &[&str] = &[".vitest-cache"];

/// libc doesn't have it.
const CLONE_NOFOLLOW: u32 = 0x0001;

/// Copies the file or folder at `from` to `to`, where nothing may be yet. One that
/// is deleted meanwhile is left out.
pub(crate) fn copy(from: &Path, to: &Path) -> Result<(), String> {
    let Ok(meta) = from.symlink_metadata() else {
        return Ok(());
    };
    if !clones_to(meta.dev(), to) {
        return cp_c_r(from, to);
    }
    if meta.is_dir() {
        copy_folder(from, to, &survey(from, meta.dev()), meta.dev())
    } else if meta.file_type().is_socket() {
        Ok(())
    } else {
        copy_piece(from, to)
    }
}

fn clones_to(dev: u64, to: &Path) -> bool {
    to.parent().is_some_and(|parent| {
        parent.metadata().is_ok_and(|m| m.dev() == dev)
            && crate::diskspace::space(parent).is_some_and(|disk| disk.clones)
    })
}

#[derive(Default)]
struct Folder {
    /// Everything inside, at any depth.
    entries: usize,
    /// What sits directly inside and isn't a folder.
    files: usize,
    folders: HashMap<OsString, Folder>,
    /// At any depth. The program that listened on one doesn't in the copy, and some
    /// refuse to start while it's there.
    sockets: Vec<PathBuf>,
    /// Another disk is mounted here.
    mounted: bool,
    /// Something inside is left out, or is on another disk.
    split: bool,
}

impl Folder {
    fn is_one_piece(&self, name: &OsStr) -> bool {
        let large = name == ".git" || self.files > MOSTLY_FILES;
        !self.split && self.entries <= if large { LARGE_PIECE } else { PIECE }
    }
}

/// A folder that can't be read counts as empty; copying it then says why.
fn survey(dir: &Path, dev: u64) -> Folder {
    let mut found = Folder::default();
    for entry in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        let name = entry.file_name();
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        if is_package_cache(dir, &name) {
            found.split = true;
            continue;
        }
        if !kind.is_dir() {
            found.entries += 1;
            found.files += 1;
            if kind.is_socket() {
                found.sockets.push(entry.path());
            }
            continue;
        }
        let Ok(meta) = entry.metadata() else {
            continue;
        };
        found.entries += 1;
        let path = entry.path();
        let mut inner = if meta.dev() == dev {
            survey(&path, dev)
        } else {
            Folder {
                mounted: true,
                split: true,
                ..Folder::default()
            }
        };
        found.entries += inner.entries;
        found.split |= inner.split;
        found.sockets.append(&mut inner.sockets);
        found.folders.insert(name, inner);
    }
    found
}

fn is_package_cache(dir: &Path, name: &OsStr) -> bool {
    dir.file_name().is_some_and(|d| d == "node_modules")
        && name.to_str().is_some_and(|n| PACKAGE_CACHES.contains(&n))
}

fn copy_folder(from: &Path, to: &Path, folder: &Folder, dev: u64) -> Result<(), String> {
    if folder.mounted {
        return cp_c_r(from, to);
    }
    if folder.is_one_piece(from.file_name().unwrap_or_default()) {
        copy_piece(from, to)?;
        for socket in &folder.sockets {
            if let Ok(rel) = socket.strip_prefix(from) {
                let _ = std::fs::remove_file(to.join(rel));
            }
        }
        return Ok(());
    }

    let failed = |e: std::io::Error| format!("clone copy failed for {}: {e}", from.display());
    let mode = from.metadata().map_err(failed)?.mode() & 0o777;
    std::fs::DirBuilder::new()
        .mode(mode | 0o700)
        .create(to)
        .map_err(failed)?;
    for entry in std::fs::read_dir(from).map_err(failed)? {
        let entry = entry.map_err(failed)?;
        let (inner, name) = (entry.path(), entry.file_name());
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        if kind.is_socket() || is_package_cache(from, &name) {
            continue;
        }
        let into = to.join(&name);
        if !kind.is_dir() {
            copy_piece(&inner, &into)?;
        } else if let Some(known) = folder.folders.get(&name) {
            copy_folder(&inner, &into, known, dev)?;
        } else {
            copy_folder(&inner, &into, &survey(&inner, dev), dev)?;
        }
    }
    copy_attributes(from, to);
    if mode & 0o700 != 0o700 {
        std::fs::set_permissions(to, PermissionsExt::from_mode(mode)).map_err(failed)?;
    }
    Ok(())
}

/// One file, link, or folder with everything in it. A clone that fails leaves
/// nothing behind, so `cp` starts afresh.
fn copy_piece(from: &Path, to: &Path) -> Result<(), String> {
    let Err(e) = clone(from, to) else {
        return Ok(());
    };
    match e.kind() {
        ErrorKind::AlreadyExists => Err(format!("clone copy failed for {}: {e}", from.display())),
        _ if from.symlink_metadata().is_err() => Ok(()),
        _ => cp_c_r(from, to),
    }
}

fn clone(from: &Path, to: &Path) -> std::io::Result<()> {
    static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());
    let (from, to) = (c_path(from)?, c_path(to)?);
    let _turn = ONE_AT_A_TIME.lock().unwrap_or_else(|e| e.into_inner());
    if unsafe { libc::clonefile(from.as_ptr(), to.as_ptr(), CLONE_NOFOLLOW) } == 0 {
        return Ok(());
    }
    Err(std::io::Error::last_os_error())
}

/// Such as the mark that keeps node_modules out of backups. The copy does without
/// the ones that can't be read.
fn copy_attributes(from: &Path, to: &Path) {
    if let (Ok(from), Ok(to)) = (c_path(from), c_path(to)) {
        unsafe {
            libc::copyfile(
                from.as_ptr(),
                to.as_ptr(),
                std::ptr::null_mut(),
                libc::COPYFILE_XATTR,
            );
        }
    }
}

fn c_path(path: &Path) -> std::io::Result<CString> {
    Ok(CString::new(path.as_os_str().as_bytes())?)
}

#[cfg(test)]
#[path = "dirclone_tests.rs"]
mod tests;
