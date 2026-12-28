use super::*;
use crate::agent_checkpoint_git::tests::{read, repo_dir, undo, write};
use crate::agent_checkpoint_git::{changed_files, snapshot};
use std::path::Path;

#[test]
fn a_patch_of_many_files_is_whole() {
    let (_d, root, repo) = repo_dir();
    let start = snapshot(&root, &repo, None).unwrap();
    let count = 201;
    for n in 0..count {
        write(&root, &format!("many/{n}.txt"), "new\n");
    }
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    undo(&root, &repo, &end, &start, false).unwrap();
    assert!(!Path::new(&root).join("many").exists());
}

#[test]
fn a_name_that_isnt_utf8_or_starts_with_a_space_is_its_own_file() {
    let (_d, root, _repo) = repo_dir();
    let names: [&[u8]; 4] = [
        b"\xc4\xe3\xba\xc3.txt",
        b" notes.txt",
        b"abc.txt",
        b"caf\xe9 [1].txt",
    ];
    let tree = |body: &str| {
        let hash = ["hash-object", "-w", "--stdin"];
        let sha = run(&root, &hash, Some(body.as_bytes())).unwrap();
        let mut entries = Vec::new();
        for name in names {
            entries.extend([b"100644 blob ", sha.trim_ascii(), b"\t", name, b"\0"].concat());
        }
        let tree = run(&root, &["mktree", "-z"], Some(&entries)).unwrap();
        String::from_utf8(tree).unwrap().trim().to_string()
    };
    let (from, to) = (tree("one\n"), tree("two\n"));
    let files = changed_files(&root, &from, &to).unwrap();
    assert_eq!(files.len(), 4);
    for file in &files {
        let patch = patch(&root, &from, &to, std::slice::from_ref(file)).unwrap();
        let patch = String::from_utf8_lossy(&patch);
        assert_eq!(patch.matches("+two").count(), 1, "{file:?}");
    }
    let whole = patch(&root, &from, &to, &files).unwrap();
    assert_eq!(String::from_utf8_lossy(&whole).matches("+two").count(), 4);
}

#[test]
fn a_patch_of_some_files_deletes_and_makes_them_too() {
    let (_d, root, repo) = repo_dir();
    let start = snapshot(&root, &repo, None).unwrap();
    std::fs::remove_file(Path::new(&root).join("a.txt")).unwrap();
    write(&root, "a.txt/inside.txt", "new\n");
    write(&root, "b.txt", "changed\n");
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    let files = ["a.txt".to_string(), "a.txt/inside.txt".to_string()];
    let patch = patch(&root, &end.commit, &start.commit, &files).unwrap();
    apply(&root, &repo, &patch).unwrap();
    assert_eq!(read(&root, "a.txt").as_deref(), Some("a\n"));
    assert_eq!(read(&root, "b.txt").as_deref(), Some("changed\n"));
}
