use super::*;
use std::fs;

struct Repo {
    dir: tempfile::TempDir,
    root: String,
}

impl Repo {
    fn new() -> Repo {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().to_string_lossy().to_string();
        let repo = Repo { dir, root };
        repo.git(&["init", "-q", "-b", "main"]);
        repo.git(&["config", "core.autocrlf", "false"]);
        for name in ["a.txt", "b.txt", "sub/c.txt"] {
            repo.write(name, "one\n");
        }
        repo.write(".gitignore", "*.log\n");
        repo.git(&["add", "-A"]);
        repo.git(&["commit", "-q", "-m", "first"]);
        repo
    }

    fn git(&self, args: &[&str]) -> String {
        git_out_env(&self.root, args, &LPM_IDENTITY).unwrap()
    }

    fn write(&self, name: &str, text: &str) {
        let path = self.dir.path().join(name);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text).unwrap();
    }

    fn index(&self) -> Vec<u8> {
        fs::read(self.dir.path().join(".git/index")).unwrap()
    }

    /// Both ways of reading the state agree, and leave the user's index alone.
    fn agrees(&self, when: &str) -> String {
        let before = self.index();
        let quick = quick_state_tree(&self.root, "HEAD").unwrap();
        assert_eq!(self.index(), before, "{when}: the index was touched");
        let full = working_state_tree(&self.root, "HEAD").unwrap();
        assert_eq!(quick, full, "{when}");
        quick
    }
}

#[test]
fn the_quick_state_is_the_full_one() {
    let repo = Repo::new();
    assert_eq!(repo.agrees("clean"), tree_of(&repo.root, "HEAD").unwrap());
    repo.write("a.txt", "two\n");
    repo.write("new.txt", "new\n");
    repo.write("noise.log", "ignored\n");
    repo.agrees("edited, with new files");
    repo.git(&["add", "a.txt"]);
    repo.write("a.txt", "three\n");
    repo.agrees("staged, then edited again");
    fs::remove_file(repo.dir.path().join("b.txt")).unwrap();
    repo.agrees("deleted");
    repo.git(&["add", "-f", "noise.log"]);
    repo.agrees("an ignored file staged");
    repo.git(&["rm", "-q", "--cached", "sub/c.txt"]);
    repo.agrees("taken out of the index only");
    repo.git(&["add", "-N", "new.txt"]);
    repo.agrees("only meant to be added");
}

#[test]
fn an_edit_of_the_same_size_right_after_git_looked_is_seen() {
    let repo = Repo::new();
    for text in ["two\n", "six\n", "ten\n"] {
        repo.write("a.txt", text);
        let tree = repo.agrees(text);
        let read = repo.git(&["show", &format!("{tree}:a.txt")]);
        assert_eq!(read, text.trim());
        repo.git(&["add", "a.txt"]);
    }
}

#[test]
fn files_git_was_told_to_skip_are_read_all_the_same() {
    for flag in ["--assume-unchanged", "--skip-worktree"] {
        let repo = Repo::new();
        repo.git(&["update-index", flag, "a.txt"]);
        repo.write("a.txt", "two\n");
        let tree = repo.agrees(flag);
        assert_eq!(repo.git(&["show", &format!("{tree}:a.txt")]), "two");
    }
}

#[test]
fn a_conflict_reads_as_the_files_are() {
    let repo = Repo::new();
    repo.git(&["checkout", "-q", "-b", "other"]);
    repo.write("a.txt", "theirs\n");
    repo.git(&["commit", "-q", "-am", "theirs"]);
    repo.git(&["checkout", "-q", "main"]);
    repo.write("a.txt", "ours\n");
    repo.git(&["commit", "-q", "-am", "ours"]);
    assert!(git_out_env(&repo.root, &["merge", "-q", "other"], &LPM_IDENTITY).is_err());
    repo.agrees("in a conflict");
}

#[test]
fn a_linked_worktree_has_an_index_of_its_own() {
    let repo = Repo::new();
    let place = tempfile::tempdir().unwrap();
    let tree = place.path().join("linked");
    let root = tree.to_string_lossy().to_string();
    repo.git(&["worktree", "add", "-q", &root, "-b", "linked"]);
    fs::write(tree.join("a.txt"), "two\n").unwrap();
    let quick = quick_state_tree(&root, "HEAD").unwrap();
    assert_eq!(quick, working_state_tree(&root, "HEAD").unwrap());
    assert_ne!(quick, tree_of(&root, "HEAD").unwrap());
}

#[test]
fn it_can_start_from_another_commit_than_the_one_checked_out() {
    let repo = Repo::new();
    let first = repo.git(&["rev-parse", "HEAD"]);
    repo.write("a.txt", "two\n");
    repo.git(&["rm", "-q", "b.txt"]);
    repo.git(&["commit", "-q", "-am", "second"]);
    repo.write("sub/c.txt", "two\n");
    assert_eq!(
        quick_state_tree(&repo.root, &first).unwrap(),
        working_state_tree(&repo.root, &first).unwrap()
    );
}
