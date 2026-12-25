//! What a copied repository brings along that is only the original's: the
//! worktrees registered in it, and the locks of a Git command that was running
//! there. That command never runs in the copy, so its lock would stay for good
//! and Git would refuse every change there.
use std::path::Path;

/// Whether the repository at `root` is its own. A `.git` that links elsewhere is
/// the original's, and so is a parent folder's.
pub(crate) fn owns_git(root: &Path) -> bool {
    std::fs::symlink_metadata(root.join(".git")).is_ok_and(|m| m.is_dir())
}

/// Has Git take in the files of a new copy. It knows a file by more than a copy
/// keeps, so until then a reset writes every one again and each command reads them
/// all. Not in the background: it locks the index, and a command that meets the
/// lock fails.
pub(crate) fn take_in(root: &Path) {
    if owns_git(root) {
        let cwd = root.to_string_lossy();
        let _ = crate::git::git_out(&cwd, &["status", "--porcelain", "--untracked-files=no"]);
    }
}

/// Names no lock is looked for in: the user's own scripts, and large files.
const NOT_GITS: &[&str] = &["hooks", "lfs"];

/// Cleans each of `repos`, folders of `src`, in the copy at `dst`.
pub(crate) fn settle(src: &Path, dst: &Path, repos: &[impl AsRef<Path>]) {
    for repo in repos {
        let Ok(rel) = repo.as_ref().strip_prefix(src) else {
            continue;
        };
        let repo = dst.join(rel);
        if owns_git(&repo) {
            let git = repo.join(".git");
            let _ = std::fs::remove_dir_all(git.join("worktrees"));
            drop_locks(&git);
        }
    }
}

/// Git allows no ref or object to end in `.lock`, so a file that does is a lock.
fn drop_locks(git: &Path) {
    let mut stack = vec![git.to_path_buf()];
    while let Some(dir) = stack.pop() {
        for entry in std::fs::read_dir(&dir).into_iter().flatten().flatten() {
            let (path, name) = (entry.path(), entry.file_name());
            let Ok(kind) = entry.file_type() else {
                continue;
            };
            if kind.is_dir() {
                if !NOT_GITS.iter().any(|n| name == *n) {
                    stack.push(path);
                }
            } else if kind.is_file() && path.extension().is_some_and(|e| e == "lock") {
                let _ = std::fs::remove_file(&path);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write(root: &Path, rel: &str) {
        let path = root.join(rel);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, "x").unwrap();
    }

    #[test]
    fn a_copy_drops_the_originals_locks_and_worktrees_in_every_repository() {
        let dir = tempfile::tempdir().unwrap();
        let (src, dst) = (dir.path().join("src"), dir.path().join("dst"));
        for root in [&src, &dst] {
            write(root, ".git/index");
            write(root, ".git/index.lock");
            write(root, ".git/refs/heads/main.lock");
            write(root, ".git/modules/lib/index.lock");
            write(root, ".git/worktrees/other/HEAD");
            write(root, ".git/hooks/mine.lock");
            write(root, "api/.git/HEAD.lock");
            write(root, "yarn.lock");
        }
        settle(&src, &dst, &[src.clone(), src.join("api")]);

        for gone in [
            ".git/index.lock",
            ".git/refs/heads/main.lock",
            ".git/modules/lib/index.lock",
            ".git/worktrees",
            "api/.git/HEAD.lock",
        ] {
            assert!(!dst.join(gone).exists(), "{gone}");
            assert!(src.join(gone).exists(), "{gone} is still the original's");
        }
        for stays in [".git/index", ".git/hooks/mine.lock", "yarn.lock"] {
            assert!(dst.join(stays).exists(), "{stays}");
        }
    }

    #[cfg(unix)]
    #[test]
    fn a_linked_git_folder_is_left_alone() {
        let dir = tempfile::tempdir().unwrap();
        let (src, dst) = (dir.path().join("src"), dir.path().join("dst"));
        write(dir.path(), "shared/index.lock");
        write(dir.path(), "shared/worktrees/other/HEAD");
        for root in [&src, &dst] {
            std::fs::create_dir_all(root).unwrap();
            std::os::unix::fs::symlink(dir.path().join("shared"), root.join(".git")).unwrap();
        }
        settle(&src, &dst, &[src.clone()]);
        assert!(dir.path().join("shared/index.lock").exists());
        assert!(dir.path().join("shared/worktrees/other/HEAD").exists());
    }
}
