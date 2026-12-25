//! A folder whose repository Git couldn't read. It must not pass for a folder with
//! no repository, which has no work to lose.
use crate::git::GitStatus;
use std::io::ErrorKind;
use std::path::Path;

/// The status of a folder `git status` failed in.
pub(crate) fn status(cwd: &str) -> GitStatus {
    GitStatus {
        unreadable: has_repository(Path::new(cwd)),
        ..Default::default()
    }
}

fn has_repository(folder: &Path) -> bool {
    folder.is_dir()
        && folder
            .ancestors()
            .any(|dir| match std::fs::symlink_metadata(dir.join(".git")) {
                Ok(_) => true,
                Err(e) => e.kind() == ErrorKind::PermissionDenied,
            })
}

#[cfg(test)]
mod tests {
    use crate::git::{git_status, git_status_and_files};

    #[test]
    fn a_repository_git_fails_on_is_told_from_a_folder_without_one() {
        let dir = tempfile::tempdir().unwrap();
        let cwd = dir.path().to_string_lossy().into_owned();
        assert!(!git_status(cwd.clone()).unreadable, "no repository");
        let gone = dir.path().join("gone").to_string_lossy().into_owned();
        assert!(!git_status(gone).unreadable, "no folder");

        // A worktree whose repository was moved away.
        std::fs::write(dir.path().join(".git"), "gitdir: /nowhere/.git/worktrees/a").unwrap();
        std::fs::create_dir(dir.path().join("app")).unwrap();
        for folder in [cwd.clone(), format!("{cwd}/app")] {
            let status = git_status(folder.clone());
            assert!(status.unreadable && !status.is_git_repo, "{folder}");
            assert!(git_status_and_files(&folder).0.unreadable, "{folder}");
        }
        let sent = serde_json::to_value(git_status(cwd)).unwrap();
        assert_eq!(sent["unreadable"], true);
    }

    #[test]
    fn a_repository_that_can_be_read_doesnt_mention_it() {
        let dir = tempfile::tempdir().unwrap();
        let cwd = dir.path().to_string_lossy().into_owned();
        crate::git::git_out(&cwd, &["init", "--quiet"]).unwrap();
        let sent = serde_json::to_value(git_status(cwd)).unwrap();
        assert_eq!(sent["isGitRepo"], true);
        assert!(sent.get("unreadable").is_none());
    }
}
