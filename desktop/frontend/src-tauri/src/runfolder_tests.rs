use super::*;
use crate::git::git_out_env;
use crate::gitbringhost as packing;
use crate::gitworkstate::LPM_IDENTITY;
use std::fs;

fn write(root: &Path, rel: &str, text: &str) {
    let path = root.join(rel);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, text).unwrap();
}

fn read(root: &Path, rel: &str) -> String {
    fs::read_to_string(root.join(rel)).unwrap()
}

fn commit(root: &Path, message: &str) {
    let cwd = root.to_string_lossy();
    git_out(&cwd, &["add", "-A"]).unwrap();
    git_out_env(&cwd, &["commit", "-q", "-m", message], &LPM_IDENTITY).unwrap();
}

fn project(at: &Path) -> String {
    fs::create_dir_all(at).unwrap();
    let cwd = at.to_string_lossy().into_owned();
    git_out(&cwd, &["init", "-q", "-b", "main"]).unwrap();
    git_out(&cwd, &["config", "core.autocrlf", "false"]).unwrap();
    write(at, ".gitignore", "build/\n");
    write(at, "src/a.txt", "one\n");
    write(at, "src/b.txt", "steady\n");
    commit(at, "first");
    cwd
}

/// What the sender does: the state of `from`, packed against what `to` has.
fn send(from: &str, to: &str) -> (Sent, PathBuf) {
    let head = crate::gitworkstate::head_sha(from).unwrap();
    let sent = Sent {
        snapshot: packing::snapshot(from, &head).unwrap().sha,
        head,
    };
    let have = serde_json::json!(haves(to));
    let known = packing::filter_haves(from, Some(&have));
    let pack = packing::pack(from, sent.target(), &known).unwrap();
    (sent, pack)
}

fn land_from(from: &str, folder: &Path) -> Sent {
    let to = folder.to_string_lossy().into_owned();
    let (sent, pack) = send(from, &to);
    land(&to, Some(&pack), &sent).unwrap();
    let _ = fs::remove_file(pack);
    sent
}

#[test]
fn a_folder_takes_exactly_what_the_sender_holds_uncommitted_work_included() {
    let dir = tempfile::tempdir().unwrap();
    let here = dir.path().join("here");
    let root = project(&here);
    write(&here, "src/a.txt", "two\n");
    write(&here, "src/new.txt", "new\n");
    write(&here, "build/out.bin", "mine");
    let there = dir.path().join("runs/k/app");
    prepare(&there, Some("git@example.com:me/app.git"), || None).unwrap();
    land_from(&root, &there);

    assert_eq!(read(&there, "src/a.txt"), "two\n");
    assert_eq!(read(&there, "src/new.txt"), "new\n");
    assert!(!there.join("build").exists(), "ignored files stay behind");
    let cwd = there.to_string_lossy();
    let head = git_out(&cwd, &["rev-parse", "HEAD"]).unwrap();
    assert_eq!(head, git_out(&root, &["rev-parse", "HEAD"]).unwrap());
    let status = git_out(&cwd, &["status", "--porcelain"]).unwrap();
    assert!(status.contains("src/a.txt") && status.contains("?? src/new.txt"));
    assert_eq!(
        git_out(&cwd, &["remote", "get-url", "origin"]).unwrap(),
        "git@example.com:me/app.git"
    );
    // The sender's own index and files are as they were.
    assert!(git_out(&root, &["diff", "--cached", "--name-only"])
        .unwrap()
        .is_empty());
}

#[test]
fn the_next_run_rewrites_only_what_differs_and_keeps_what_git_ignores() {
    let dir = tempfile::tempdir().unwrap();
    let here = dir.path().join("here");
    let root = project(&here);
    write(&here, "src/a.txt", "two\n");
    write(&here, "src/gone.txt", "soon gone\n");
    let there = dir.path().join("runs/k/app");
    prepare(&there, None, || None).unwrap();
    land_from(&root, &there);
    let written = |rel: &str| fs::metadata(there.join(rel)).unwrap().modified().unwrap();
    let (a, b) = (written("src/a.txt"), written("src/b.txt"));

    // The run builds, formats a file it was sent and leaves a stray one.
    write(&there, "build/cache.bin", "cached");
    write(&there, "stray.txt", "left over\n");
    write(&there, "src/new.txt", "made there\n");
    std::thread::sleep(Duration::from_millis(1100));
    write(&here, "src/new.txt", "mine\n");
    fs::remove_file(here.join("src/gone.txt")).unwrap();
    land_from(&root, &there);

    assert_eq!(
        written("src/a.txt"),
        a,
        "an uncommitted file that is the same"
    );
    assert_eq!(written("src/b.txt"), b, "a committed file that is the same");
    assert_eq!(read(&there, "src/new.txt"), "mine\n");
    assert_eq!(read(&there, "build/cache.bin"), "cached");
    assert!(!there.join("stray.txt").exists());
    assert!(!there.join("src/gone.txt").exists());
}

#[test]
fn a_folder_starts_from_a_project_of_the_same_repository() {
    let dir = tempfile::tempdir().unwrap();
    let here = dir.path().join("here");
    let root = project(&here);
    let mine = dir.path().join("their-own");
    git_out(
        &root,
        &["clone", "-q", "--", &root, &mine.to_string_lossy()],
    )
    .unwrap();
    write(&mine, "src/a.txt", "their own edit\n");
    write(&here, "src/a.txt", "sent\n");
    let there = dir.path().join("runs/k/app");
    prepare(&there, None, || Some(mine.clone())).unwrap();
    let cwd = there.to_string_lossy().into_owned();
    let first = git_out(&root, &["rev-parse", "HEAD"]).unwrap();
    assert!(haves(&cwd).contains(&first), "nothing it has is sent again");
    assert!(
        git_out(&cwd, &["remote"]).unwrap().is_empty(),
        "a push can't reach the project it was cloned from"
    );
    land_from(&root, &there);
    assert_eq!(read(&there, "src/a.txt"), "sent\n");
    assert_eq!(read(&mine, "src/a.txt"), "their own edit\n");
}

#[test]
fn switching_between_copies_of_a_project_lands_each_ones_own_code() {
    let dir = tempfile::tempdir().unwrap();
    let here = dir.path().join("here");
    let root = project(&here);
    let copy = dir.path().join("copy");
    git_out(
        &root,
        &["clone", "-q", "--", &root, &copy.to_string_lossy()],
    )
    .unwrap();
    write(&here, "src/a.txt", "from the project\n");
    write(&copy, "src/c.txt", "only in the copy\n");
    commit(&copy, "more");
    let there = dir.path().join("runs/k/app");
    prepare(&there, None, || None).unwrap();
    land_from(&root, &there);
    land_from(&copy.to_string_lossy(), &there);
    assert_eq!(read(&there, "src/a.txt"), "one\n");
    assert_eq!(read(&there, "src/c.txt"), "only in the copy\n");
    land_from(&root, &there);
    assert_eq!(read(&there, "src/a.txt"), "from the project\n");
    assert!(!there.join("src/c.txt").exists());
}

#[test]
fn a_lock_a_stopped_git_left_does_not_block_the_next_run() {
    let dir = tempfile::tempdir().unwrap();
    let root = project(&dir.path().join("here"));
    let there = dir.path().join("runs/k/app");
    prepare(&there, None, || None).unwrap();
    land_from(&root, &there);
    fs::write(there.join(".git/index.lock"), "").unwrap();
    land_from(&root, &there);
}

#[test]
fn what_a_run_changed_is_told_from_what_it_was_sent() {
    let dir = tempfile::tempdir().unwrap();
    let here = dir.path().join("here");
    let root = project(&here);
    write(&here, "src/new.txt", "sent uncommitted\n");
    let there = dir.path().join("runs/k/app");
    prepare(&there, None, || None).unwrap();
    let sent = land_from(&root, &there);
    let cwd = there.to_string_lossy();
    assert!(changed_since(&cwd, sent.target()).unwrap().is_empty());
    write(&there, "src/a.txt", "formatted\n");
    write(&there, "report/index.html", "<p>");
    write(&there, "build/out.bin", "ignored");
    fs::remove_file(there.join("src/b.txt")).unwrap();
    assert_eq!(
        changed_since(&cwd, sent.target()).unwrap(),
        ["report/index.html", "src/a.txt", "src/b.txt"]
    );
}

#[test]
fn an_id_that_is_not_one_is_refused() {
    let dir = tempfile::tempdir().unwrap();
    let root = project(&dir.path().join("here"));
    let bad = Sent {
        head: "--upload-pack=x".into(),
        snapshot: None,
    };
    assert!(land(&root, None, &bad).is_err());
}

#[test]
fn each_computer_and_repository_has_a_folder_named_after_the_project() {
    let base = Path::new("/cache/runs");
    let a = locate(base, "mac-1", "github.com/me/app", "app");
    assert_eq!(a, locate(base, "mac-1", "github.com/me/app", "app"));
    assert_ne!(a, locate(base, "mac-2", "github.com/me/app", "app"));
    assert_ne!(a, locate(base, "mac-1", "github.com/me/web", "app"));
    assert!(a.ends_with("app") && a.starts_with(base));
    let odd = locate(base, "m", "r", "../my app:2");
    assert!(odd.ends_with("my-app-2"), "{}", odd.display());
    assert!(locate(base, "m", "r", "..").ends_with("project"));
}

#[test]
fn only_folders_nothing_used_for_a_month_are_removed() {
    let dir = tempfile::tempdir().unwrap();
    let (old, new) = (dir.path().join("old/app"), dir.path().join("new/app"));
    for folder in [&old, &new] {
        fs::create_dir_all(folder).unwrap();
        touch(folder);
    }
    let long_ago = SystemTime::now() - KEEP_UNUSED - Duration::from_secs(60);
    fs::File::options()
        .write(true)
        .open(dir.path().join("old").join(USED))
        .unwrap()
        .set_modified(long_ago)
        .unwrap();
    reap(dir.path());
    assert!(!old.exists());
    assert!(new.exists());
}

fn make(base: &Path, id: &str, files: &[&str]) {
    for file in files {
        let path = base.join(id).join(file);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, "x").unwrap();
    }
}

#[test]
fn only_a_run_folder_is_found_and_named_after_its_project() {
    let base = tempfile::tempdir().unwrap();
    let base = base.path();
    make(base, "0123456789ab", &["used", "web-app/package.json"]);
    make(base, "ba9876543210", &["used"]);
    make(base, "notes", &["mine/a.txt"]);
    for id in ["notes", "..", "../notes"] {
        assert_eq!(find(base, id), None);
    }
    assert_eq!(all(base), [("0123456789ab".into(), "web-app".into())]);
}

#[test]
fn removes_the_run_and_what_an_earlier_delete_left() {
    let left = |base: &Path| {
        let mut names: Vec<_> = std::fs::read_dir(base)
            .unwrap()
            .map(|e| e.unwrap().file_name().into_string().unwrap())
            .collect();
        names.sort();
        names
    };
    let base = tempfile::tempdir().unwrap();
    let base = base.path();
    make(base, "0123456789ab", &["used", "web-app/target/bin"]);
    make(base, "ba9876543210", &["used", "api/main.go"]);
    make(base, "gone-before", &["web-app/target/bin"]);
    remove(base, &base.join("0123456789ab")).unwrap();
    assert_eq!(left(base), ["ba9876543210"]);

    make(base, "gone-later", &["web-app/target/bin"]);
    reap(base);
    assert_eq!(left(base), ["ba9876543210"]);
}
