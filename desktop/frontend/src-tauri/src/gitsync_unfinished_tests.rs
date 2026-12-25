use super::*;
use crate::git::{git_out, git_out_env};
use crate::gitbringapply::{bring_ref, Landing};
use crate::gitsyncend::holds_only_ours;
use crate::gitworkstate::LPM_IDENTITY;

const SLUG: &str = "a0af5f07";

/// A copy as a first sync has it once the pack is in, and what it is to land.
struct Arriving {
    _dir: tempfile::TempDir,
    root: String,
    head: String,
    target: String,
}

impl Arriving {
    fn new() -> Self {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("web-sync");
        make_folder(&root).unwrap();
        init_repo(&root).unwrap();
        let root = root.to_string_lossy().to_string();
        git_out(&root, &["config", "core.autocrlf", "false"]).unwrap();
        let tree_with = |text: &str| {
            let index = crate::gitscratch::ScratchIndex::new(&root, "test").unwrap();
            for (name, text) in [("a.txt", text), ("sub/b.txt", "b\n")] {
                let file = dir.path().join("blob");
                std::fs::write(&file, text).unwrap();
                let file = file.to_string_lossy();
                let blob = git_out(&root, &["hash-object", "-w", "--no-filters", &file]).unwrap();
                let entry = format!("100644,{blob},{name}");
                index
                    .git(&["update-index", "--add", "--cacheinfo", &entry])
                    .unwrap();
            }
            index.git(&["write-tree"]).unwrap()
        };
        let commit = |tree: &str, parents: &[&str]| {
            crate::gitscratch::commit_tree(&root, tree, parents, "x").unwrap()
        };
        let head = commit(&tree_with("committed\n"), &[]);
        let target = commit(&tree_with("edited\n"), &[&head]);
        Arriving {
            _dir: dir,
            head,
            target,
            root,
        }
    }

    fn write(&self, file: &str, text: &str) {
        std::fs::write(Path::new(&self.root).join(file), text).unwrap();
    }

    fn read(&self, file: &str) -> String {
        std::fs::read_to_string(Path::new(&self.root).join(file)).unwrap()
    }

    fn land(&self) -> Result<Option<crate::gitkept::Replaced>, String> {
        let previous = landed_head(&self.root, SLUG);
        let req = Request {
            source_slug: SLUG.into(),
            source_root: String::new(),
            project: "web-sync".into(),
            follow: Some(Follow {
                previous_head: previous.clone(),
            }),
        };
        let landing = Landing::new(&self.root, "lpm/main", &self.target, &self.head, true);
        let (applied, replaced) =
            crate::gitbringrun::land(&landing.replacing(previous.as_deref()), &req)?;
        applied?;
        Ok(replaced)
    }

    fn is_whole(&self) -> bool {
        git_out(&self.root, &["rev-parse", "HEAD"]).unwrap() == self.head
            && self.read("a.txt") == "edited\n"
            && self.read("sub/b.txt") == "b\n"
            && crate::gitworkstate::holds_only_state(&self.root, &bring_ref(SLUG))
    }
}

#[test]
fn one_cut_short_while_writing_files_is_finished() {
    let copy = Arriving::new();
    git_out(&copy.root, &["update-ref", &bring_ref(SLUG), &copy.target]).unwrap();
    copy.write("a.txt", "edited\n");
    assert_eq!(copy.land(), Ok(None));
    assert!(copy.is_whole());
}

#[test]
fn one_cut_short_between_checking_out_and_unstaging_is_finished() {
    let mut copy = Arriving::new();
    git_out(&copy.root, &["update-ref", &bring_ref(SLUG), &copy.target]).unwrap();
    git_out(
        &copy.root,
        &["checkout", "-q", "-B", "lpm/main", &copy.target],
    )
    .unwrap();
    // The other machine packs its state again, in a commit of another time.
    let tree = git_out(
        &copy.root,
        &["rev-parse", &format!("{}^{{tree}}", copy.target)],
    )
    .unwrap();
    let args = ["commit-tree", &tree, "-p", &copy.head, "-m", "later"];
    copy.target = git_out_env(&copy.root, &args, &LPM_IDENTITY).unwrap();
    assert_eq!(copy.land(), Ok(None));
    assert!(copy.is_whole());
}

#[test]
fn a_folder_is_named_as_its_own_machine_writes_paths() {
    assert_eq!(folder_name("/srv/my\\app/web/"), "web");
    assert_eq!(folder_name("/srv/a\\b"), "a\\b");
    assert_eq!(folder_name(r"C:\Users\dana\web"), "web");
}

#[test]
fn a_file_put_there_meanwhile_stays() {
    let copy = Arriving::new();
    copy.write("mine.txt", "mine\n");
    assert!(!holds_only_ours(Path::new(&copy.root), SLUG));
    assert_eq!(copy.land(), Ok(None));
    assert_eq!(copy.read("mine.txt"), "mine\n");
    assert_eq!(copy.read("a.txt"), "edited\n");
}

#[test]
fn a_file_the_project_has_too_is_not_written_over() {
    let copy = Arriving::new();
    copy.write("a.txt", "mine\n");
    let refused = copy.land().unwrap_err();
    assert!(refused.contains("a.txt"), "{refused}");
    assert_eq!(copy.read("a.txt"), "mine\n");
    copy.write("a.txt", "edited\n");
    assert_eq!(copy.land(), Ok(None), "the same file is no clash");
}

/// What becomes of the folder, with a Trash that only notes what it is given.
fn let_go(copy: &Arriving) -> (&'static str, bool) {
    let mut trashed = false;
    let left = crate::gitsyncend::let_go(Path::new(&copy.root), SLUG, |_| {
        trashed = true;
        Ok(())
    });
    let there = Path::new(&copy.root).exists();
    match (left, trashed) {
        (None, false) => ("deleted", there),
        (Some(_), true) => ("trashed", there),
        (Some(_), false) => ("left alone", there),
        (None, true) => ("trashed unsaid", there),
    }
}

const DELETED: (&str, bool) = ("deleted", false);
/// The noting Trash leaves it where it is.
const TRASHED: (&str, bool) = ("trashed", true);

fn landed() -> Arriving {
    let copy = Arriving::new();
    copy.land().unwrap();
    copy
}

impl Arriving {
    fn git(&self, args: &[&str]) -> String {
        git_out_env(&self.root, args, &LPM_IDENTITY).unwrap()
    }
}

#[test]
fn a_copy_nothing_arrived_in_is_deleted() {
    assert_eq!(let_go(&Arriving::new()), DELETED);
}

#[test]
fn a_copy_as_it_landed_is_deleted() {
    assert_eq!(let_go(&landed()), DELETED);
}

#[test]
fn a_copy_as_it_landed_with_nothing_uncommitted_is_deleted() {
    let mut copy = Arriving::new();
    copy.target = copy.head.clone();
    let landing = Landing::new(&copy.root, "lpm/main", &copy.head, &copy.head, false);
    git_out(&copy.root, &["update-ref", &bring_ref(SLUG), &copy.head]).unwrap();
    crate::gitbringapply::apply_state(&landing.replacing(None)).unwrap();
    assert!(!crate::gitbringapply::is_dirty(&copy.root));
    assert_eq!(let_go(&copy), DELETED);
}

#[test]
fn an_edit_to_a_file_the_sync_brought_is_not_deleted() {
    let copy = landed();
    copy.write("sub/b.txt", "mine\n");
    assert_eq!(let_go(&copy), TRASHED);
}

#[test]
fn an_edit_git_does_not_see_is_not_deleted() {
    let copy = landed();
    copy.git(&["config", "core.autocrlf", "input"]);
    copy.write("sub/b.txt", "b\r\n");
    let tree = crate::gitkept::state(&copy.root).unwrap().tree;
    let target = crate::gitworkstate::tree_of(&copy.root, &copy.target).unwrap();
    assert_eq!(tree, target, "it would pass for what landed");
    assert_eq!(let_go(&copy), TRASHED);
}

#[test]
fn a_file_taken_out_is_not_deleted_with_the_rest() {
    let copy = landed();
    std::fs::remove_file(Path::new(&copy.root).join("sub/b.txt")).unwrap();
    assert_eq!(let_go(&copy), TRASHED);
}

#[test]
fn something_staged_and_undone_on_disk_is_not_deleted() {
    let copy = landed();
    copy.write("sub/b.txt", "mine\n");
    copy.git(&["add", "sub/b.txt"]);
    copy.write("sub/b.txt", "b\n");
    assert_eq!(let_go(&copy), TRASHED);
}

#[test]
fn something_staged_before_anything_landed_is_not_deleted() {
    let copy = Arriving::new();
    copy.write("mine.txt", "mine\n");
    copy.git(&["add", "mine.txt"]);
    std::fs::remove_file(Path::new(&copy.root).join("mine.txt")).unwrap();
    assert_eq!(let_go(&copy), TRASHED);
}

#[test]
fn a_commit_with_a_clean_tree_is_not_deleted() {
    let copy = landed();
    copy.write("sub/b.txt", "mine\n");
    copy.git(&["add", "-A"]);
    copy.git(&["commit", "-q", "-m", "mine"]);
    assert!(!crate::gitbringapply::is_dirty(&copy.root));
    assert_eq!(let_go(&copy), TRASHED);
}

#[test]
fn a_commit_on_another_branch_is_not_deleted() {
    let copy = landed();
    let tree = copy.git(&["rev-parse", "HEAD^{tree}"]);
    let commit = copy.git(&["commit-tree", &tree, "-p", "HEAD", "-m", "mine"]);
    copy.git(&["branch", "mine", &commit]);
    assert_eq!(let_go(&copy), TRASHED);
}

#[test]
fn a_stash_is_not_deleted() {
    let copy = landed();
    copy.write("sub/b.txt", "mine\n");
    copy.git(&["stash", "push", "-q", "--", "sub/b.txt"]);
    assert!(copy.is_whole(), "nothing of it shows in the files");
    assert_eq!(let_go(&copy), TRASHED);
}

#[test]
fn a_worktree_of_the_copy_keeps_its_repository() {
    let copy = landed();
    let elsewhere = tempfile::tempdir().unwrap();
    let path = elsewhere.path().join("wt").to_string_lossy().to_string();
    copy.git(&["worktree", "add", "-q", "--detach", &path]);
    assert_eq!(let_go(&copy), TRASHED);
}

#[test]
fn an_ignored_file_is_not_deleted() {
    let copy = landed();
    let exclude = Path::new(&copy.root).join(".git/info/exclude");
    std::fs::create_dir_all(exclude.parent().unwrap()).unwrap();
    std::fs::write(exclude, ".env\n").unwrap();
    copy.write(".env", "KEY=mine\n");
    assert!(copy.is_whole(), "Git doesn't count it");
    assert_eq!(let_go(&copy), TRASHED);
}

#[test]
fn a_file_put_there_before_anything_landed_is_not_deleted() {
    let copy = Arriving::new();
    copy.write("mine.txt", "mine\n");
    assert_eq!(let_go(&copy), TRASHED);
}

#[test]
fn a_repository_that_cannot_be_read_is_not_deleted() {
    let copy = landed();
    std::fs::write(Path::new(&copy.root).join(".git/index"), "broken").unwrap();
    assert_eq!(let_go(&copy), TRASHED);
}

#[test]
fn a_failure_after_landing_keeps_a_copy_worked_in() {
    let keeps = |copy: &Arriving, error: &str| {
        crate::gitsyncend::is_worth_keeping(error, Some(Path::new(&copy.root)), SLUG)
    };
    let copy = landed();
    assert!(!keeps(&copy, "disk full"));
    assert!(keeps(&copy, crate::peerclient::PEER_UNKNOWN));
    copy.write("sub/b.txt", "mine\n");
    assert!(keeps(&copy, "disk full"));
}

#[test]
fn a_project_that_took_the_name_meanwhile_is_not_forgotten() {
    let root = Path::new("/work/web-sync");
    let at = |folder: &str, remote| crate::gitsyncend::is_at(Ok((folder.into(), remote)), root);
    assert!(at("/work/web-sync", false));
    assert!(!at("/work/mine", false));
    assert!(!at("/work/web-sync", true));
    assert!(!crate::gitsyncend::is_at(
        Err("no such project".into()),
        root
    ));
}

#[test]
fn where_there_is_no_trash_the_folder_stays_and_says_so() {
    let copy = landed();
    copy.write("a.txt", "mine\n");
    let root = Path::new(&copy.root);
    let left = crate::gitsyncend::let_go(root, SLUG, |_| Err("No Trash here.".into()));
    let said = serde_json::to_value(left.unwrap()).unwrap();
    assert_eq!(said["trashed"], false);
    assert_eq!(said["reason"], "No Trash here.");
    assert!(said["path"].as_str().unwrap().ends_with("web-sync"));
    assert_eq!(copy.read("a.txt"), "mine\n");
}

#[test]
fn a_folder_put_in_its_place_is_left_alone() {
    let copy = Arriving::new();
    copy.write("a.txt", "theirs\n");
    copy.git(&["add", "-A"]);
    copy.git(&["commit", "-q", "-m", "theirs"]);
    assert_eq!(let_go(&copy), ("left alone", true));
    std::fs::remove_dir_all(Path::new(&copy.root).join(".git")).unwrap();
    assert_eq!(let_go(&copy), ("left alone", true));
    std::fs::remove_dir_all(&copy.root).unwrap();
    assert_eq!(let_go(&copy), DELETED, "gone already");
}

#[test]
fn a_folder_already_there_is_never_taken_for_a_new_copy() {
    let dir = tempfile::tempdir().unwrap();
    let theirs = dir.path().join("web-sync");
    std::fs::create_dir(&theirs).unwrap();
    std::fs::write(theirs.join("a.txt"), "theirs\n").unwrap();
    assert!(make_folder(&theirs).is_err());
    assert_eq!(
        std::fs::read_to_string(theirs.join("a.txt")).unwrap(),
        "theirs\n"
    );
    assert_ne!(free_name("web", dir.path(), |_| false).unwrap(), "web-sync");
}
