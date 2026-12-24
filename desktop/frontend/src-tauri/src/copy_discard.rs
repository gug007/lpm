//! Deletes a copy that couldn't be finished.
use std::path::Path;

/// A folder of the original nobody may open can be in the copy as well, just as
/// closed (`cp` on Linux makes it before it fails), and has to be opened before
/// it can go.
pub(crate) fn discard(copy: &Path) {
    if std::fs::remove_dir_all(copy).is_err() {
        open_folders(copy);
        let _ = std::fs::remove_dir_all(copy);
    }
}

fn open_folders(root: &Path) {
    let mut stack = vec![root.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let _ = crate::fsperm::set_mode(&dir, 0o700);
        for entry in std::fs::read_dir(&dir).into_iter().flatten().flatten() {
            if entry.file_type().is_ok_and(|t| t.is_dir()) {
                stack.push(entry.path());
            }
        }
    }
}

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
}
