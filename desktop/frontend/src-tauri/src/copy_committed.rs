//! "Committed work only": a new copy is put back to its last commit.
use crate::copy_worktrees;
use crate::git::git_out;
use std::path::{Path, PathBuf};

/// Drops the uncommitted work from the copy at `root`, whose repositories are
/// `repos`: from the project's own and its submodules, or from each of them when the
/// project is a folder of repositories.
pub(crate) fn reset(root: &Path, repos: &[PathBuf]) -> Result<(), String> {
    let whole = root.join(".git").exists();
    if whole {
        reset_one(root)?;
    }
    let submodule = |repo: &Path| repo.join(".git").is_file();
    let worktree = |repo: &Path| copy_worktrees::repository(repo).is_some();
    let inside = repos.iter().filter(|repo| *repo != root && !worktree(repo));
    let (mut own, mut shared) = (Vec::new(), false);
    for repo in inside.filter(|repo| !whole || submodule(repo)) {
        if is_its_own(root, repo) {
            // One without a commit has nothing to go back to.
            own.extend(has_commit(repo).then_some(repo));
        } else {
            shared = true;
        }
    }
    for repo in &own {
        reset_one(repo).map_err(|e| format!("{}: {e}", repo.display()))?;
    }
    // Back on the commits the project's last one names. One whose commit was never
    // fetched stays where it is.
    if whole && !own.is_empty() && !shared {
        let args = [
            "submodule",
            "update",
            "--checkout",
            "--force",
            "--recursive",
            "--no-fetch",
        ];
        let _ = git_out(&root.to_string_lossy(), &args);
    }
    Ok(())
}

fn reset_one(repo: &Path) -> Result<(), String> {
    let cwd = repo.to_string_lossy();
    git_out(&cwd, &["reset", "--hard", "HEAD"]).map_err(|e| format!("reset: {e}"))?;
    git_out(&cwd, &["clean", "-fd"]).map_err(|e| format!("clean: {e}"))?;
    Ok(())
}

fn has_commit(repo: &Path) -> bool {
    git_out(
        &repo.to_string_lossy(),
        &["rev-parse", "--verify", "--quiet", "HEAD"],
    )
    .is_ok()
}

/// Whether Git in `repo`, a folder of the copy at `root`, works on the files there and
/// keeps all it knows inside the copy. A `.git` that points elsewhere leads to the
/// original, whose uncommitted or staged work a reset would then drop.
fn is_its_own(root: &Path, repo: &Path) -> bool {
    let ask = |what: &str| {
        let answer = git_out(&repo.to_string_lossy(), &["rev-parse", what]).ok()?;
        dunce::canonicalize(answer.trim()).ok()
    };
    let real = |path: &Path| dunce::canonicalize(path).ok();
    let its_files = ask("--show-toplevel").is_some_and(|top| real(repo) == Some(top));
    let its_git = ask("--absolute-git-dir").zip(real(root));
    its_files && its_git.is_some_and(|(git, root)| git.starts_with(root))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn init(repo: &Path) {
        std::fs::create_dir_all(repo).unwrap();
        git_out(&repo.to_string_lossy(), &["init"]).unwrap();
    }

    #[test]
    fn a_repository_linked_to_another_folder_is_not_its_own() {
        let dir = tempfile::tempdir().unwrap();
        let (original, copy) = (dir.path().join("original"), dir.path().join("copy"));
        init(&original);
        std::fs::create_dir_all(&copy).unwrap();
        let git = original.join(".git");
        let worktree = original.to_string_lossy().into_owned();
        git_out(&worktree, &["config", "core.worktree", &worktree]).unwrap();
        std::fs::write(copy.join(".git"), format!("gitdir: {}\n", git.display())).unwrap();

        assert!(is_its_own(&original, &original));
        assert!(!is_its_own(&copy, &copy));
    }

    #[test]
    fn a_repository_inside_a_folder_that_is_none_is_its_own() {
        let dir = tempfile::tempdir().unwrap();
        init(&dir.path().join("api"));
        assert!(is_its_own(dir.path(), &dir.path().join("api")));
        assert!(!is_its_own(dir.path(), dir.path()));
    }

    #[test]
    fn a_worktree_of_the_original_is_not_the_copys_own() {
        let dir = tempfile::tempdir().unwrap();
        let (original, copy) = (dir.path().join("original"), dir.path().join("copy"));
        init(&original);
        let git = original.join(".git/worktrees/nested");
        std::fs::create_dir_all(&git).unwrap();
        std::fs::write(git.join("HEAD"), "ref: refs/heads/nested\n").unwrap();
        std::fs::write(git.join("commondir"), "../..\n").unwrap();
        let nested = copy.join("nested");
        std::fs::create_dir_all(&nested).unwrap();
        let link = nested.join(".git");
        std::fs::write(&link, format!("gitdir: {}\n", git.display())).unwrap();
        std::fs::write(git.join("gitdir"), format!("{}\n", link.display())).unwrap();

        let git_sees = git_out(&nested.to_string_lossy(), &["rev-parse", "--show-toplevel"]);
        assert!(
            git_sees.is_ok(),
            "Git itself would work there: {git_sees:?}"
        );
        assert!(!is_its_own(&copy, &nested));
    }
}
