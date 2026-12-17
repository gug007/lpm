//! What a run made of the files it was asked to bring back. Its folder keeps what
//! git ignores from one run to the next (runfolder.rs), so a result found there
//! after a command that failed may be an earlier run's. One this run never
//! touched stays there: it could only replace a newer one.
use crate::ignoredscan::{files, FileRec};
use std::collections::HashMap;
use std::path::Path;

/// The files at the paths to bring back, before the run.
pub(crate) struct Before {
    paths: Vec<String>,
    files: Vec<FileRec>,
}

impl Before {
    pub(crate) fn of(folder: &Path, paths: &[String]) -> Before {
        Before {
            paths: paths.to_vec(),
            files: files(folder, paths).unwrap_or_default(),
        }
    }

    /// Those that are still as they were.
    pub(crate) fn untouched(&self, folder: &Path) -> Vec<String> {
        let now = files(folder, &self.paths).unwrap_or_default();
        let now: HashMap<&str, &FileRec> = now.iter().map(|f| (f.path.as_str(), f)).collect();
        self.files
            .iter()
            .filter(|f| now.get(f.path.as_str()).is_some_and(|n| same(n, f)))
            .map(|f| f.path.clone())
            .collect()
    }
}

/// Whether two records are of the same file: a copy keeps its time.
pub(crate) fn same(a: &FileRec, b: &FileRec) -> bool {
    a.size == b.size
        && a.link == b.link
        && a.exec == b.exec
        && (a.mtime == b.mtime || a.link.is_some())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_what_a_run_left_alone_is_from_before_it() {
        let dir = tempfile::tempdir().unwrap();
        let write = |name: &str, text: &str| {
            let path = dir.path().join("out").join(name);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, text).unwrap();
        };
        for name in ["kept", "rewritten", "deleted"] {
            write(name, "first");
        }
        let before = Before::of(dir.path(), &["out".into(), "never".into()]);
        std::thread::sleep(std::time::Duration::from_millis(20));
        write("rewritten", "again");
        write("made", "new");
        std::fs::remove_file(dir.path().join("out/deleted")).unwrap();
        assert_eq!(before.untouched(dir.path()), ["out/kept"]);
    }
}
