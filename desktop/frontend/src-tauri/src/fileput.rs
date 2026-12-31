//! Host half of files put into a project's folder from the Files tab of a paired
//! computer: a finished upload (peeruploadhost.rs) goes where that computer
//! named, inside the project, and takes a file's place only when it was told to.

use crate::file_ops::{canonical_root, io_message, new_place, with_folders};
use crate::fsatomic::{write_with, Mode};
use std::fs::File;
use std::path::Path;

/// Advertised in `ready`. A client only offers to put files where it has seen
/// this from the host.
pub(crate) const FILE_PUT_FEATURE: &str = "filePut";

/// Put `upload` at `rel` under `root`.
pub(crate) fn put(upload: &Path, root: &str, rel: &str, replace: bool) -> Result<(), String> {
    let base = canonical_root(root)?;
    let place = new_place(&base, rel)?;
    if let Ok(there) = std::fs::symlink_metadata(&place.path) {
        if place.path.is_dir() {
            return Err(format!("{} is a folder there", place.name));
        }
        if !replace {
            return Err(format!("{} already exists", place.name));
        }
        if there.permissions().readonly() {
            return Err(format!("{} is read-only", place.name));
        }
    }
    let mut from = File::open(upload).map_err(|e| format!("{}: {e}", place.name))?;
    with_folders(&place, || {
        write_with(&place.path, Mode::Preserve(0o644), |to| {
            std::io::copy(&mut from, to).map(drop)
        })
    })
    .map_err(|e| io_message(&place.name, e))?;
    crate::gitmoved::announce(root);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn project() -> (tempfile::TempDir, String, std::path::PathBuf) {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("shop");
        std::fs::create_dir_all(root.join("assets")).unwrap();
        let upload = dir.path().join("upload.bin");
        std::fs::write(&upload, [0x89, b'P', 0x00, 0xff]).unwrap();
        (dir, root.to_string_lossy().into_owned(), upload)
    }

    #[test]
    fn an_upload_goes_into_the_folder_named() {
        let (_dir, root, upload) = project();
        put(&upload, &root, "assets/logo.png", false).unwrap();
        put(&upload, &root, "logo.png", false).unwrap();
        for rel in ["assets/logo.png", "logo.png"] {
            let held = std::fs::read(Path::new(&root).join(rel)).unwrap();
            assert_eq!(held, [0x89, b'P', 0x00, 0xff], "{rel}");
        }
    }

    #[test]
    fn a_file_there_is_replaced_only_when_told_to() {
        let (_dir, root, upload) = project();
        let dest = Path::new(&root).join("assets/logo.png");
        std::fs::write(&dest, b"old").unwrap();
        let err = put(&upload, &root, "assets/logo.png", false).unwrap_err();
        assert_eq!(err, "logo.png already exists");
        assert_eq!(std::fs::read(&dest).unwrap(), b"old");
        put(&upload, &root, "assets/logo.png", true).unwrap();
        assert_eq!(std::fs::read(&dest).unwrap(), [0x89, b'P', 0x00, 0xff]);
    }

    #[test]
    fn a_folder_is_never_replaced_and_nothing_lands_outside_the_project() {
        let (dir, root, upload) = project();
        assert!(put(&upload, &root, "assets", true)
            .unwrap_err()
            .contains("is a folder"));
        for rel in [
            "../escaped",
            "/tmp/escaped",
            ".git/config",
            "assets/../../escaped",
        ] {
            assert!(put(&upload, &root, rel, true).is_err(), "{rel}");
        }
        assert!(!dir.path().join("escaped").exists());
        assert!(put(&upload, "", "a", true).is_err());
    }
}
