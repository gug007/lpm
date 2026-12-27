use super::*;
use crate::agent_checkpoint_git::snapshot;
use crate::agent_checkpoint_git::tests::{repo_dir, write};

#[test]
fn says_what_happened_to_each_file() {
    // Windows allows no tab in a file's name.
    let odd = if cfg!(windows) {
        "a b/here é.txt"
    } else {
        "a b/tab\there é.txt"
    };
    let (_d, root, repo) = repo_dir();
    write(&root, "a.txt", "one\ntwo\n");
    write(&root, "gone.txt", "bye\n");
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "one\n2\n3\n");
    write(&root, odd, "x\n");
    write(&root, "a.b", "y\n");
    std::fs::write(std::path::Path::new(&root).join("pic.png"), [0u8, 1, 2]).unwrap();
    std::fs::remove_file(std::path::Path::new(&root).join("gone.txt")).unwrap();
    let end = snapshot(&root, &repo, Some(&start)).unwrap();

    let file = |path: &str, added, removed| Changed {
        path: path.into(),
        added,
        removed,
        ..Changed::default()
    };
    let made = |path: &str, added| Changed {
        created: true,
        ..file(path, added, 0)
    };
    assert_eq!(
        changed(&root, &start.commit, &end.commit).unwrap(),
        vec![
            made(odd, 1),
            made("a.b", 1),
            file("a.txt", 2, 1),
            Changed {
                deleted: true,
                ..file("gone.txt", 0, 1)
            },
            made("pic.png", 0),
        ]
    );
    assert!(changed(&root, &end.commit, &end.commit).unwrap().is_empty());
}
