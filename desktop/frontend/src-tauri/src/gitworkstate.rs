// The one definition of "what this working tree currently holds", shared by both
// Macs so their states are directly comparable.
//
// A working state is HEAD plus every tracked edit, deletion and untracked-unignored
// file, reduced to a single tree id. The sending Mac reports it as a fingerprint
// (cheap: no pack, no commit) and the receiving Mac recomputes it the same way to
// answer the question that makes repeat syncing safe — is everything in this
// folder still exactly what the last transfer put there, or has the user typed
// since?
use crate::git::{git_out, git_out_env};
use crate::gitscratch::{git_dir, ScratchIndex};
use std::path::PathBuf;

/// A machine identity for the commits this module writes: the repo may have no
/// configured user, and these commits are transport or recovery artifacts that
/// never carry authorship.
pub(crate) const LPM_IDENTITY: [(&str, &str); 4] = [
    ("GIT_AUTHOR_NAME", "lpm"),
    ("GIT_AUTHOR_EMAIL", "lpm@localhost"),
    ("GIT_COMMITTER_NAME", "lpm"),
    ("GIT_COMMITTER_EMAIL", "lpm@localhost"),
];

pub(crate) fn head_sha(root: &str) -> Result<String, String> {
    git_out(root, &["rev-parse", "HEAD"])
}

/// The files here that `target` has too, with something else in them. Not one that
/// `landed`, an earlier go at the same landing, put here.
pub(crate) fn clashing_files(
    root: &str,
    target: &str,
    landed: &str,
) -> Result<Vec<String>, String> {
    let index = crate::gitscratch::ScratchIndex::new(root, "clashing")?;
    index.git(&["read-tree", "--empty"])?;
    index.git(&["-c", "core.safecrlf=false", "add", "-A", "--"])?;
    let here = index.git(&["write-tree"])?;
    let mut others = vec![tree_of(root, target)?];
    others.extend(tree_of(root, landed));
    let theirs = crate::gitkept::only_in(root, &here, &others)?;
    let incoming = crate::gitkept::hashes_in(root, target)?;
    let present = crate::gitkept::hashes_in(root, &here)?;
    Ok(theirs
        .into_iter()
        .filter(|path| incoming.contains_key(path) && present.contains_key(path))
        .collect())
}

pub(crate) fn tree_of(root: &str, rev: &str) -> Result<String, String> {
    git_out(root, &["rev-parse", &format!("{rev}^{{tree}}")])
}

/// The tree the working state would produce, built in a throwaway index so the
/// user's own staging area is never touched. Ignored files stay out — they are
/// machine-specific and never travel.
pub(crate) fn working_state_tree(root: &str, head: &str) -> Result<String, String> {
    let index = temp_index();
    let index_arg = index.to_string_lossy().to_string();
    let built = build_tree(root, head, &[("GIT_INDEX_FILE", index_arg.as_str())]);
    let _ = std::fs::remove_file(&index);
    built
}

/// [`working_state_tree`] from the repository's own index, so Git reads only the
/// files that changed since it last looked, as `git status` does, and not all of
/// them. For `lpm exec`, which wants one with every command; what decides whether a
/// synced folder may be written over stays with the one above.
pub(crate) fn quick_state_tree(root: &str, commit: &str) -> Result<String, String> {
    let built = git_dir(root).and_then(|dir| {
        let scratch = ScratchIndex::copied(root, &dir, "workstate")?;
        // Files Git was told not to look at, or that are in a conflict.
        let listed = scratch.git(&["ls-files", "-v"])?;
        if listed.lines().any(|file| !file.starts_with("H ")) {
            return Err("its index can't be used".into());
        }
        scratch.git(&["read-tree", "-i", "-m", commit])?;
        scratch.git(&["add", "-A", "--"])?;
        scratch.git(&["write-tree"])
    });
    built.or_else(|_| working_state_tree(root, commit))
}

fn build_tree(root: &str, head: &str, envs: &[(&str, &str)]) -> Result<String, String> {
    git_out_env(root, &["read-tree", head], envs)?;
    git_out_env(
        root,
        &["-c", "core.safecrlf=false", "add", "-A", "--"],
        envs,
    )?;
    git_out_env(root, &["write-tree"], envs)
}

fn temp_index() -> PathBuf {
    std::env::temp_dir().join(format!("lpm-workstate-{}", uuid::Uuid::new_v4()))
}

/// True when nothing in `root` is the user's own: either it is clean, or its
/// working state is byte-for-byte the state `anchor` records — what the last
/// transfer landed there. This is the whole basis for replacing a followed
/// project's contents without ever destroying local work, so every failure to
/// answer counts as "the user's" and blocks the write.
pub(crate) fn holds_only_state(root: &str, anchor: &str) -> bool {
    !crate::gitbringapply::is_dirty(root)
        || head_sha(root).is_ok_and(|head| matches_anchor(root, anchor, &head))
}

/// Whether the folder at `head` holds the very state `anchor` records.
pub(crate) fn matches_anchor(root: &str, anchor: &str, head: &str) -> bool {
    match (working_state_tree(root, head), tree_of(root, anchor)) {
        (Ok(current), Ok(anchored)) => current == anchored,
        _ => false,
    }
}

#[cfg(test)]
#[path = "gitworkstate_quick_tests.rs"]
mod quick_tests;

#[cfg(test)]
mod tests {
    use super::*;

    fn repo() -> (tempfile::TempDir, String) {
        let dir = tempfile::tempdir().unwrap();
        let cwd = dir.path().to_string_lossy().to_string();
        git_out(&cwd, &["init", "-q", "-b", "main"]).unwrap();
        // Git for Windows defaults to autocrlf=true, which checks out CRLF.
        git_out(&cwd, &["config", "core.autocrlf", "false"]).unwrap();
        std::fs::write(dir.path().join("a.txt"), "one\n").unwrap();
        git_out(&cwd, &["add", "-A"]).unwrap();
        git_out_env(&cwd, &["commit", "-q", "-m", "first"], &LPM_IDENTITY).unwrap();
        (dir, cwd)
    }

    #[test]
    fn a_clean_tree_reports_heads_own_tree() {
        let (_d, cwd) = repo();
        let head = head_sha(&cwd).unwrap();
        assert_eq!(
            working_state_tree(&cwd, &head).unwrap(),
            tree_of(&cwd, &head).unwrap()
        );
    }

    #[test]
    fn edits_and_untracked_files_change_the_tree_but_ignored_ones_do_not() {
        let (d, cwd) = repo();
        let head = head_sha(&cwd).unwrap();
        let clean = working_state_tree(&cwd, &head).unwrap();

        std::fs::write(d.path().join(".gitignore"), "secret.env\n").unwrap();
        std::fs::write(d.path().join("a.txt"), "two\n").unwrap();
        let edited = working_state_tree(&cwd, &head).unwrap();
        assert_ne!(edited, clean);

        std::fs::write(d.path().join("secret.env"), "TOKEN=1\n").unwrap();
        assert_eq!(working_state_tree(&cwd, &head).unwrap(), edited);
        // The user's real index stays empty throughout.
        assert!(git_out(&cwd, &["diff", "--cached", "--name-only"])
            .unwrap()
            .is_empty());
    }

    #[test]
    fn a_clean_folder_holds_nothing_of_the_users_own() {
        let (_d, cwd) = repo();
        assert!(holds_only_state(&cwd, "refs/lpm/absent"));
    }

    #[test]
    fn a_dirty_folder_matching_the_anchor_is_still_only_the_landed_state() {
        let (d, cwd) = repo();
        std::fs::write(d.path().join("a.txt"), "landed\n").unwrap();
        let head = head_sha(&cwd).unwrap();
        let tree = working_state_tree(&cwd, &head).unwrap();
        // commit-tree writes a commit, so it needs an identity like any other —
        // without one this borrows the machine's global git config and fails
        // wherever there isn't one (a bare CI runner, a fresh checkout).
        let anchor = git_out_env(
            &cwd,
            &["commit-tree", &tree, "-p", &head, "-m", "landed"],
            &LPM_IDENTITY,
        )
        .unwrap();
        git_out(&cwd, &["update-ref", "refs/lpm/from-test", &anchor]).unwrap();

        assert!(holds_only_state(&cwd, "refs/lpm/from-test"));

        std::fs::write(d.path().join("a.txt"), "mine\n").unwrap();
        assert!(!holds_only_state(&cwd, "refs/lpm/from-test"));
    }

    #[test]
    fn an_untracked_file_of_the_users_own_counts_as_theirs() {
        let (d, cwd) = repo();
        let head = head_sha(&cwd).unwrap();
        let tree = working_state_tree(&cwd, &head).unwrap();
        // commit-tree writes a commit, so it needs an identity like any other —
        // without one this borrows the machine's global git config and fails
        // wherever there isn't one (a bare CI runner, a fresh checkout).
        let anchor = git_out_env(
            &cwd,
            &["commit-tree", &tree, "-p", &head, "-m", "landed"],
            &LPM_IDENTITY,
        )
        .unwrap();
        git_out(&cwd, &["update-ref", "refs/lpm/from-test", &anchor]).unwrap();

        std::fs::write(d.path().join("notes.md"), "mine\n").unwrap();
        assert!(!holds_only_state(&cwd, "refs/lpm/from-test"));
    }

    #[test]
    fn a_missing_anchor_over_a_dirty_folder_blocks_the_write() {
        let (d, cwd) = repo();
        std::fs::write(d.path().join("a.txt"), "mine\n").unwrap();
        assert!(!holds_only_state(&cwd, "refs/lpm/absent"));
    }
}
