use super::unlock;
use std::path::{Path, PathBuf};

/// Every project's notes under `dir`, leaving out ones nothing was written to.
pub(crate) fn databases(dir: &Path) -> Vec<PathBuf> {
    std::fs::read_dir(dir)
        .map(|projects| {
            projects
                .flatten()
                .map(|p| p.path().join("notes.db"))
                .filter(|db| std::fs::metadata(db).is_ok_and(|m| m.len() > 0))
                .collect()
        })
        .unwrap_or_default()
}

/// Whether `key` is one some notes under `dir` were locked with. True when there
/// are none, as then any key will do.
pub(crate) fn key_fits(dir: &Path, key: &[u8; 32]) -> bool {
    let found = databases(dir);
    found.is_empty() || found.iter().any(|db| unlock(db, key).is_ok())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::notes_store::Store;

    #[test]
    fn only_a_key_that_opens_some_of_the_notes_fits() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("notes");
        let (mine, other) = ([7u8; 32], [8u8; 32]);
        assert!(key_fits(&dir, &other), "no notes folder yet");

        std::fs::create_dir_all(dir.join("web")).unwrap();
        std::fs::write(dir.join(".DS_Store"), "x").unwrap();
        std::fs::write(dir.join("web/notes.db"), "").unwrap();
        assert!(databases(&dir).is_empty());
        assert!(key_fits(&dir, &other), "nothing was written to them");

        drop(Store::open(&dir.join("api"), &mine).unwrap());
        assert_eq!(databases(&dir), [dir.join("api/notes.db")]);
        assert!(key_fits(&dir, &mine));
        assert!(!key_fits(&dir, &other));

        std::fs::write(dir.join("web/notes.db"), "damaged").unwrap();
        assert!(
            key_fits(&dir, &mine),
            "one damaged file doesn't keep the key out"
        );
        drop(Store::open(&dir.join("api"), &mine).unwrap());
    }
}
