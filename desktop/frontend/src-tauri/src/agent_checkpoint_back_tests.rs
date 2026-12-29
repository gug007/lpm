use super::*;
use crate::agent_checkpoint_git::snapshot;
use crate::agent_checkpoint_restore::tests::{read, setup, write};

const FILES: [&str; 3] = ["a.txt", "b.txt", "src/app.txt"];

/// Two saved copies of `FILES`, "before" and "after", with the first on disk.
fn copies(root: &str, repo: &Repo) -> (String, String) {
    let save = |body: &str| {
        for file in FILES {
            write(root, file, body);
        }
        snapshot(root, repo, None).unwrap().commit
    };
    let after = save("after\n");
    (save("before\n"), after)
}

fn on_disk(root: &str) -> [Option<String>; 3] {
    FILES.map(|file| read(root, file))
}

#[test]
fn an_edit_that_keeps_git_from_writing_stays() {
    let (_d, root, repo) = setup();
    let (before, after) = copies(&root, &repo);
    write(&root, "a.txt", "edited meanwhile\n");
    let said = put(&root, &repo, &before, &after).unwrap_err();
    assert_eq!(said, format!("{CHANGED_MEANWHILE} {}.", &before[..10]));
    let want = ["edited meanwhile\n", "before\n", "before\n"];
    assert_eq!(on_disk(&root), want.map(|body| Some(body.into())));
}

#[test]
fn only_what_a_failed_write_did_is_taken_back() {
    let (_d, root, repo) = setup();
    let (before, after) = copies(&root, &repo);
    let tried = || stopped(&root, &repo, &before, &after, "why".into());
    write(&root, "a.txt", "after\n");
    std::fs::remove_file(format!("{root}/b.txt")).unwrap();
    assert_eq!(tried(), "why");
    assert_eq!(on_disk(&root), FILES.map(|_| Some("before\n".into())));

    write(&root, "a.txt", "after\n");
    std::fs::remove_file(format!("{root}/b.txt")).unwrap();
    write(&root, "src/app.txt", "edited meanwhile\n");
    assert!(tried().starts_with(CHANGED_MEANWHILE));
    let want = ["before\n", "before\n", "edited meanwhile\n"];
    assert_eq!(on_disk(&root), want.map(|body| Some(body.into())));
}
