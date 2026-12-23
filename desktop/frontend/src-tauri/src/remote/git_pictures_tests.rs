use super::*;
use crate::git::git_out;
use crate::gitimages::tests::png;

/// `logo.png` committed twice, the second time on `feat`, then changed on disk.
fn repo() -> (tempfile::TempDir, String) {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().to_string_lossy().into_owned();
    let git = |args: &[&str]| git_out(&root, args).unwrap();
    let save = |bytes: &[u8]| std::fs::write(dir.path().join("logo.png"), bytes).unwrap();
    git(&["init", "-q", "-b", "main"]);
    git(&["config", "user.name", "Test"]);
    git(&["config", "user.email", "test@example.com"]);
    save(&png(1, 100));
    git(&["add", "-A"]);
    git(&["commit", "-q", "-m", "first"]);
    git(&["checkout", "-q", "-b", "feat"]);
    save(&png(2, 200));
    git(&["commit", "-q", "-am", "second"]);
    save(&png(3, 300));
    (dir, root)
}

fn bytes(reply: &Value) -> Vec<u8> {
    assert_eq!(reply["ok"], true, "{reply}");
    B64.decode(reply["data"].as_str().unwrap()).unwrap()
}

#[test]
fn each_review_reads_its_own_two_versions() {
    let (_dir, root) = repo();
    let read = |git: Value| bytes(&piece(&root, "logo.png", &git, 0, 1024));
    assert_eq!(
        read(json!({ "from": "working", "side": "old" })),
        png(2, 200)
    );
    assert_eq!(
        read(json!({ "from": "working", "side": "new" })),
        png(3, 300)
    );
    assert_eq!(
        read(json!({ "from": "branch", "side": "old" })),
        png(1, 100)
    );
    assert_eq!(
        read(json!({ "from": "branch", "side": "new" })),
        png(2, 200)
    );
    let commit = git_out(&root, &["rev-parse", "HEAD"]).unwrap();
    let at = |side: &str| json!({ "from": "commit", "side": side, "commit": commit });
    assert_eq!(read(at("old")), png(1, 100));
    assert_eq!(read(at("new")), png(2, 200));
    let first = git_out(&root, &["rev-parse", "main"]).unwrap();
    let turn = |side: &str| json!({ "from": "turn", "side": side, "base": first, "head": commit });
    assert_eq!(read(turn("old")), png(1, 100));
    assert_eq!(read(turn("new")), png(2, 200));
}

#[test]
fn a_version_that_isnt_there_is_missing_and_a_bad_question_isnt() {
    let (_dir, root) = repo();
    let first = git_out(&root, &["rev-parse", "main"]).unwrap();
    let gone = piece(
        &root,
        "logo.png",
        &json!({ "from": "commit", "side": "old", "commit": first }),
        0,
        9,
    );
    assert_eq!(
        (&gone["ok"], &gone["missing"]),
        (&json!(false), &json!(true))
    );
    for git in [
        json!({ "from": "elsewhere", "side": "old" }),
        json!({ "from": "commit", "side": "old", "commit": "--help" }),
        json!({ "from": "pr", "side": "old" }),
        json!({ "from": "turn", "side": "old", "base": "--help", "head": "HEAD" }),
    ] {
        let reply = piece(&root, "logo.png", &git, 0, 9);
        assert_eq!(
            (&reply["ok"], &reply["missing"]),
            (&json!(false), &json!(false)),
            "{git}"
        );
    }
}

#[test]
fn the_pieces_of_a_picture_are_of_the_one_it_started_with() {
    let (dir, root) = repo();
    let git = json!({ "from": "working", "side": "new" });
    let first = piece(&root, "logo.png", &git, 0, 200);
    std::fs::write(dir.path().join("logo.png"), png(9, 300)).unwrap();
    let rest = piece(&root, "logo.png", &git, 200, 200);
    assert_eq!([bytes(&first), bytes(&rest)].concat(), png(3, 300));
    assert_eq!(first["mtime"], rest["mtime"]);
    assert_eq!(first["size"], 300);
    let next = piece(&root, "logo.png", &git, 0, 400);
    assert_eq!(bytes(&next), png(9, 300));
    assert_ne!(next["mtime"], first["mtime"]);
}

#[test]
fn a_picture_past_what_a_phone_takes_says_how_big_it_is() {
    assert_eq!(
        picture(Version::TooLarge(12 * 1024 * 1024 + 5)).unwrap_err(),
        "Too large to show here (13 MB)"
    );
    assert!(picture(Version::NotDownloaded)
        .unwrap_err()
        .contains("Git LFS"));
    assert!(picture(Version::Absent).unwrap().is_none());
}
