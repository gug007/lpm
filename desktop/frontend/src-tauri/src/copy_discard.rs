//! Deletes a copy that couldn't be finished, and opens up one that won't go.
use std::path::Path;

/// A folder of the original nobody may open can be in the copy as well, just as
/// closed (`cp` on Linux makes it before it fails), and has to be opened before
/// it can go.
pub(crate) fn discard(copy: &Path) {
    if std::fs::remove_dir_all(copy).is_err() {
        open_up(copy);
        let _ = std::fs::remove_dir_all(copy);
    }
}

/// Lets go of all that keeps a folder from being deleted by its owner: folders
/// closed to writing, such as Go's module cache, and what Finder locked.
pub(crate) fn open_up(root: &Path) {
    if !std::fs::symlink_metadata(root).is_ok_and(|m| m.is_dir()) {
        return;
    }
    let mut stack = vec![root.to_path_buf()];
    while let Some(dir) = stack.pop() {
        unlock(&dir);
        let _ = crate::fsperm::set_mode(&dir, 0o700);
        for entry in std::fs::read_dir(&dir).into_iter().flatten().flatten() {
            if entry.file_type().is_ok_and(|t| t.is_dir()) {
                stack.push(entry.path());
            } else {
                unlock(&entry.path());
            }
        }
    }
}

#[cfg(target_os = "macos")]
fn unlock(path: &Path) {
    use std::os::macos::fs::MetadataExt;
    use std::os::unix::ffi::OsStrExt;
    let flags = std::fs::symlink_metadata(path).map_or(0, |m| m.st_flags());
    if flags & (libc::UF_IMMUTABLE | libc::UF_APPEND) == 0 {
        return;
    }
    if let Ok(path) = std::ffi::CString::new(path.as_os_str().as_bytes()) {
        let open = flags & !(libc::UF_IMMUTABLE | libc::UF_APPEND);
        unsafe { libc::lchflags(path.as_ptr(), open) };
    }
}

#[cfg(not(target_os = "macos"))]
fn unlock(_path: &Path) {}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use crate::fsperm::{mode, set_mode};

    #[test]
    fn a_copy_goes_with_its_closed_folders_and_nothing_it_links_to() {
        let dir = tempfile::tempdir().unwrap();
        let (copy, other) = (dir.path().join("copy"), dir.path().join("other"));
        for made in [copy.join("read-only/closed"), copy.join("a"), other.clone()] {
            std::fs::create_dir_all(&made).unwrap();
            std::fs::write(made.join("file"), "x").unwrap();
        }
        std::os::unix::fs::symlink(&other, copy.join("a/link")).unwrap();
        set_mode(&copy.join("read-only/closed"), 0o000).unwrap();
        set_mode(&copy.join("read-only"), 0o555).unwrap();
        set_mode(&other, 0o755).unwrap();

        discard(&copy);
        assert!(!copy.exists());
        assert!(other.join("file").exists());
        assert_eq!(mode(&other.metadata().unwrap()) & 0o777, 0o755);
    }

    #[test]
    fn a_folder_closed_to_writing_can_still_be_deleted() {
        let dir = tempfile::tempdir().unwrap();
        let copy = dir.path().join("copy");
        std::fs::create_dir_all(copy.join("mod/cache")).unwrap();
        std::fs::write(copy.join("mod/cache/file"), "x").unwrap();
        #[cfg(target_os = "macos")]
        std::process::Command::new("chflags")
            .arg("uchg")
            .arg(copy.join("mod/cache/file"))
            .status()
            .unwrap();
        set_mode(&copy.join("mod/cache"), 0o555).unwrap();
        set_mode(&copy.join("mod"), 0o555).unwrap();

        crate::config::remove_folder(&copy).unwrap();
        assert!(!copy.exists());
    }
}
