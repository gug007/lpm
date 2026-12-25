use super::*;
use crate::git::git_out_env;
use crate::gitworkstate::LPM_IDENTITY;

const SLUG: &str = "a0af5f07";

fn repo() -> (tempfile::TempDir, String) {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().to_string_lossy().to_string();
    git_out(&root, &["init", "-q", "-b", "main"]).unwrap();
    git_out(&root, &["config", "core.autocrlf", "false"]).unwrap();
    std::fs::write(dir.path().join("a.txt"), "one\n").unwrap();
    git_out(&root, &["add", "-A"]).unwrap();
    git_out_env(&root, &["commit", "-q", "-m", "first"], &LPM_IDENTITY).unwrap();
    (dir, root)
}

fn keep_edit(root: &str, file: &str, text: &str) -> String {
    let path = std::path::Path::new(root).join(file);
    std::fs::write(&path, text).unwrap();
    let id = keep(root, SLUG).unwrap().id;
    git_out(root, &["checkout", "--", "."]).unwrap();
    if file != "a.txt" {
        std::fs::remove_file(path).unwrap();
    }
    id
}

fn ids(root: &str) -> Vec<String> {
    all(root, SLUG).into_iter().map(|k| k.id).collect()
}

#[test]
fn what_is_read_back_is_what_was_kept() {
    let (dir, root) = repo();
    std::fs::write(dir.path().join("a.txt"), "staged\n").unwrap();
    git_out(&root, &["add", "a.txt"]).unwrap();
    std::fs::write(dir.path().join("a.txt"), "edited\n").unwrap();
    std::fs::write(dir.path().join("new.txt"), "new\n").unwrap();
    let kept = keep(&root, SLUG).unwrap();
    let read = find(&root, &kept.id).unwrap();
    assert_eq!(read.state, kept.state);
    assert_eq!(read.state.branch.as_deref(), Some("main"));
    assert_eq!(read.raw, kept.raw);
    assert_eq!(read.files, ["a.txt", "new.txt"]);
    assert_eq!(keep(&root, SLUG).unwrap().id, kept.id, "kept already");
    assert_eq!(git_out(&root, &["show", ":a.txt"]).unwrap(), "staged");
}

#[test]
fn a_file_a_tool_keeps_rewriting_cannot_push_out_an_edit() {
    let (_dir, root) = repo();
    let edit = keep_edit(&root, "notes.md", "mine\n");
    for n in 0..KEEP_ALL + 3 {
        keep_edit(&root, "a.txt", &format!("generated {n}\n"));
    }
    let left = ids(&root);
    assert_eq!(left.len(), KEEP_ALIKE + 1);
    assert_eq!(left.last(), Some(&edit));
}

#[test]
fn only_so_many_stay() {
    let (_dir, root) = repo();
    let kept: Vec<String> = (0..KEEP_ALL + 2)
        .map(|n| keep_edit(&root, &format!("f{n}.txt"), "x\n"))
        .collect();
    let mut newest: Vec<String> = kept[2..].to_vec();
    newest.reverse();
    assert_eq!(ids(&root), newest);
}

#[test]
fn an_old_one_goes_once_another_is_kept() {
    let (_dir, root) = repo();
    let id = keep_edit(&root, "a.txt", "old\n");
    let old = (id.parse::<u64>().unwrap() - KEEP_MS - 1000).to_string();
    let commit = git_out(&root, &["rev-parse", &ref_name(SLUG, &id)]).unwrap();
    git_out(&root, &["update-ref", &ref_name(SLUG, &old), &commit]).unwrap();
    git_out(&root, &["update-ref", "-d", &ref_name(SLUG, &id)]).unwrap();
    assert_eq!(ids(&root), [old]);
    let newer = keep_edit(&root, "b.txt", "new\n");
    assert_eq!(ids(&root), [newer]);
}

#[test]
fn what_an_earlier_lpm_kept_stays() {
    let (_dir, root) = repo();
    let head = head_sha(&root).unwrap();
    let tree = tree_of(&root, "HEAD").unwrap();
    let old = commit_tree(&root, &tree, &[&head], "lpm: discarded local changes").unwrap();
    git_out(&root, &["update-ref", &old_ref(SLUG), &old]).unwrap();
    keep_edit(&root, "a.txt", "mine\n");
    let kept = all(&root, SLUG);
    assert_eq!(kept.len(), 2);
    assert_eq!((&kept[1].state.head, &kept[1].state.tree), (&head, &tree));
    assert_eq!(kept[1].state.staged.as_ref(), Some(&tree));
}

#[test]
fn a_conflict_half_solved_is_kept_as_it_stands() {
    let (dir, root) = repo();
    let git = |args: &[&str]| git_out_env(&root, args, &LPM_IDENTITY);
    git(&["switch", "-q", "-c", "other"]).unwrap();
    std::fs::write(dir.path().join("a.txt"), "other\n").unwrap();
    git(&["commit", "-qam", "other"]).unwrap();
    git(&["switch", "-q", "main"]).unwrap();
    std::fs::write(dir.path().join("a.txt"), "main\n").unwrap();
    git(&["commit", "-qam", "main"]).unwrap();
    assert!(git(&["merge", "other"]).is_err());
    let kept = keep(&root, SLUG).unwrap();
    assert_eq!(kept.state.staged, None);
    let shown = git(&["show", &format!("{}:a.txt", kept.state.tree)]).unwrap();
    assert!(shown.contains("<<<<<<<"));
}
