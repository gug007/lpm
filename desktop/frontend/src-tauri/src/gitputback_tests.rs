use super::*;
use crate::git::git_out_env;
use crate::gitbring::{Follow as FollowContext, Request};
use crate::gitbringapply::Landing;
use crate::gitworkstate::{head_sha, working_state_tree, LPM_IDENTITY};

const SLUG: &str = "a0af5f07";

struct Pair {
    _dir: tempfile::TempDir,
    sender: String,
    copy: String,
    landed_head: Option<String>,
}

fn path(root: &str, file: &str) -> std::path::PathBuf {
    Path::new(root).join(file)
}

fn write(root: &str, file: &str, bytes: &[u8]) {
    let at = path(root, file);
    std::fs::create_dir_all(at.parent().unwrap()).unwrap();
    std::fs::write(at, bytes).unwrap();
}

fn git(root: &str, args: &[&str]) -> String {
    git_out_env(root, args, &LPM_IDENTITY).unwrap()
}

fn commit(root: &str, message: &str) {
    git(root, &["add", "-A"]);
    git(root, &["commit", "-q", "-m", message]);
}

fn status(root: &str) -> Vec<String> {
    let args = ["status", "--porcelain", "-uall"];
    let out = git_command(root, &args, &[]).output().unwrap();
    String::from_utf8(out.stdout)
        .unwrap()
        .lines()
        .map(str::to_string)
        .collect()
}

impl Pair {
    fn new() -> Self {
        Self::with_autocrlf("false")
    }

    fn with_autocrlf(autocrlf: &str) -> Self {
        let dir = tempfile::tempdir().unwrap();
        let at = |name: &str| dir.path().join(name).to_string_lossy().to_string();
        let (sender, copy) = (at("sender"), at("copy with space"));
        for root in [&sender, &copy] {
            std::fs::create_dir(root).unwrap();
            git(root, &["init", "-q", "-b", "main"]);
        }
        git(&sender, &["config", "core.autocrlf", "false"]);
        git(&copy, &["config", "core.autocrlf", autocrlf]);
        write(&sender, ".gitignore", b"*.log\n");
        write(&sender, "a.txt", b"one\ntwo\n");
        write(&sender, "b.txt", b"bee\n");
        write(&sender, "src/deep/c.txt", b"sea\n");
        write(&sender, "logo.png", b"\x89PNG\r\n\x1a\n\x00\xff\x00");
        commit(&sender, "first");
        let mut pair = Pair {
            _dir: dir,
            sender,
            copy,
            landed_head: None,
        };
        assert!(pair.sync().is_none(), "a first landing replaces nothing");
        pair
    }

    fn try_sync(&mut self) -> Result<Option<Replaced>, String> {
        let head = head_sha(&self.sender).unwrap();
        let tree = working_state_tree(&self.sender, &head).unwrap();
        let target = git(
            &self.sender,
            &["commit-tree", &tree, "-p", &head, "-m", "s"],
        );
        let incoming = format!("+{target}:refs/test/incoming");
        git(
            &self.copy,
            &["fetch", "-q", "--no-tags", &self.sender, &incoming],
        );
        let req = Request {
            source_slug: SLUG.into(),
            source_root: String::new(),
            project: "copy".into(),
            follow: Some(FollowContext {
                previous_head: self.landed_head.clone(),
            }),
        };
        let landing = Landing::new(&self.copy, "lpm/main", &target, &head, true);
        let (applied, replaced) =
            crate::gitbringrun::land(&landing.replacing(self.landed_head.as_deref()), &req)?;
        applied?;
        self.landed_head = Some(head);
        Ok(replaced)
    }

    fn sync(&mut self) -> Option<Replaced> {
        self.try_sync().unwrap()
    }

    /// The other machine moves on, and its version lands here.
    fn replaced_by(&mut self, text: &str) -> Replaced {
        write(&self.sender, "a.txt", text.as_bytes());
        self.sync().expect("local changes were replaced")
    }

    fn back(&self, id: &str, swap: bool) -> PutBack {
        put_back(&self.copy, id, swap).unwrap().0
    }

    fn read(&self, file: &str) -> Vec<u8> {
        std::fs::read(path(&self.copy, file)).unwrap()
    }

    fn has(&self, file: &str) -> bool {
        path(&self.copy, file).exists()
    }
}

const BACK: PutBack = PutBack::Done {
    swapped: None,
    off_branch: None,
};

fn blocked_by(outcome: PutBack) -> Vec<String> {
    match outcome {
        PutBack::InTheWay { files, .. } => files,
        done => panic!("nothing was in the way: {done:?}"),
    }
}

#[test]
fn edits_new_files_and_deletions_come_back_staged_as_they_were() {
    let mut p = Pair::new();
    write(&p.copy, "a.txt", b"staged\n");
    write(&p.copy, "staged-new.txt", b"new\n");
    git(&p.copy, &["add", "a.txt", "staged-new.txt"]);
    write(&p.copy, "a.txt", b"staged, then edited\n");
    write(&p.copy, "notes/my file.md", b"mine\n");
    write(&p.copy, "logo.png", b"\x00\x01\r\n\xfe\x00mine");
    std::fs::remove_file(path(&p.copy, "b.txt")).unwrap();
    git(&p.copy, &["rm", "-q", "src/deep/c.txt"]);
    let before = status(&p.copy);

    let saved = p.replaced_by("theirs\n");
    assert_eq!(saved.count, 6);
    assert_eq!(p.read("a.txt"), b"theirs\n");
    assert!(!p.has("notes"), "the folder went with its file");
    assert!(p.has("b.txt") && p.has("src/deep/c.txt"));

    assert_eq!(p.back(&saved.id, false), BACK);
    assert_eq!(status(&p.copy), before);
    assert_eq!(p.read("a.txt"), b"staged, then edited\n");
    assert_eq!(git(&p.copy, &["show", ":a.txt"]), "staged");
    assert_eq!(p.read("notes/my file.md"), b"mine\n");
    assert_eq!(p.read("logo.png"), b"\x00\x01\r\n\xfe\x00mine");
    assert!(!p.has("b.txt") && !p.has("src"));
}

#[test]
fn putting_back_twice_changes_nothing_more() {
    let mut p = Pair::new();
    write(&p.copy, "a.txt", b"mine\n");
    let saved = p.replaced_by("theirs\n");
    assert_eq!(p.back(&saved.id, false), BACK);
    let kept_before = kept::all(&p.copy, SLUG).len();
    assert_eq!(p.back(&saved.id, false), BACK);
    assert_eq!(p.back(&saved.id, true), BACK);
    assert_eq!(p.read("a.txt"), b"mine\n");
    assert_eq!(kept::all(&p.copy, SLUG).len(), kept_before);
}

#[test]
fn a_later_sync_is_no_obstacle() {
    let mut p = Pair::new();
    write(&p.copy, "mine.txt", b"mine\n");
    let saved = p.replaced_by("theirs\n");
    write(&p.sender, "more.txt", b"theirs too\n");
    commit(&p.sender, "second");
    assert!(p.sync().is_none(), "nothing local was there to replace");
    assert_eq!(p.back(&saved.id, false), BACK);
    assert!(p.has("mine.txt") && !p.has("more.txt"));
}

#[test]
fn changes_made_since_are_never_overwritten_silently() {
    let mut p = Pair::new();
    write(&p.copy, "a.txt", b"mine\n");
    let saved = p.replaced_by("theirs\n");
    write(&p.copy, "a.txt", b"newer\n");
    write(&p.copy, "fresh.txt", b"fresh\n");
    let before = status(&p.copy);

    assert_eq!(blocked_by(p.back(&saved.id, false)), ["a.txt", "fresh.txt"]);
    assert_eq!(status(&p.copy), before, "nothing was touched");
    assert_eq!(p.read("a.txt"), b"newer\n");

    let PutBack::Done {
        swapped: Some(newer),
        ..
    } = p.back(&saved.id, true)
    else {
        panic!("the newer changes were not kept");
    };
    assert_eq!(p.read("a.txt"), b"mine\n");
    assert!(!p.has("fresh.txt"));

    assert_eq!(p.back(&newer.id, false), BACK, "both versions are kept");
    assert_eq!(p.read("a.txt"), b"newer\n");
    assert_eq!(p.read("fresh.txt"), b"fresh\n");
}

#[test]
fn a_file_deleted_or_staged_since_is_in_the_way_too() {
    let mut p = Pair::new();
    write(&p.copy, "a.txt", b"mine\n");
    let saved = p.replaced_by("theirs\n");
    std::fs::remove_file(path(&p.copy, "b.txt")).unwrap();
    assert_eq!(blocked_by(p.back(&saved.id, false)), ["b.txt"]);

    write(&p.copy, "b.txt", b"staged only\n");
    git(&p.copy, &["add", "b.txt"]);
    write(&p.copy, "b.txt", b"bee\n");
    assert_eq!(blocked_by(p.back(&saved.id, false)), ["b.txt"]);
}

#[test]
fn commits_made_since_are_in_the_way_and_survive_a_swap() {
    let mut p = Pair::new();
    write(&p.copy, "a.txt", b"mine\n");
    let saved = p.replaced_by("theirs\n");
    write(&p.copy, "work.txt", b"work\n");
    commit(&p.copy, "my commit");
    let mine = head_sha(&p.copy).unwrap();
    assert!(matches!(
        p.back(&saved.id, false),
        PutBack::InTheWay { commits: true, .. }
    ));
    assert_eq!(head_sha(&p.copy).unwrap(), mine);

    let PutBack::Done {
        swapped: Some(newer),
        ..
    } = p.back(&saved.id, true)
    else {
        panic!("the commit was not kept");
    };
    assert_eq!(p.read("a.txt"), b"mine\n");
    assert_eq!(p.back(&newer.id, false), BACK);
    assert_eq!(head_sha(&p.copy).unwrap(), mine);
    assert_eq!(
        git(&p.copy, &["symbolic-ref", "--short", "HEAD"]),
        "lpm/main"
    );
}

#[test]
fn a_second_replacement_leaves_the_first_one_kept() {
    let mut p = Pair::new();
    write(&p.copy, "first.txt", b"first\n");
    let first = p.replaced_by("theirs\n");
    write(&p.copy, "second.txt", b"second\n");
    let second = p.replaced_by("theirs again\n");
    assert_ne!(first.id, second.id);

    assert_eq!(p.back(&first.id, false), BACK);
    assert!(p.has("first.txt") && !p.has("second.txt"));
    assert_eq!(
        p.back(&second.id, false),
        BACK,
        "the first is kept, so not lost"
    );
    assert!(!p.has("first.txt") && p.has("second.txt"));
}

#[test]
fn the_branch_it_was_on_is_checked_out_again() {
    let mut p = Pair::new();
    git(&p.copy, &["switch", "-q", "-c", "feature/mine"]);
    write(&p.copy, "work.txt", b"work\n");
    commit(&p.copy, "on my branch");
    let tip = head_sha(&p.copy).unwrap();
    write(&p.copy, "a.txt", b"edited\n");
    let saved = p.replaced_by("theirs\n");
    assert_eq!(
        git(&p.copy, &["symbolic-ref", "--short", "HEAD"]),
        "lpm/main"
    );

    assert_eq!(p.back(&saved.id, false), BACK);
    assert_eq!(
        git(&p.copy, &["symbolic-ref", "--short", "HEAD"]),
        "feature/mine"
    );
    assert_eq!(head_sha(&p.copy).unwrap(), tip);
    assert_eq!(status(&p.copy), [" M a.txt"]);
}

#[test]
fn a_branch_that_moved_on_keeps_its_commits() {
    let mut p = Pair::new();
    git(&p.copy, &["switch", "-q", "-c", "feature"]);
    let tip = head_sha(&p.copy).unwrap();
    write(&p.copy, "a.txt", b"edited\n");
    let saved = p.replaced_by("theirs\n");
    let tree = git(&p.copy, &["rev-parse", "feature^{tree}"]);
    let moved = git(&p.copy, &["commit-tree", &tree, "-p", &tip, "-m", "later"]);
    git(&p.copy, &["update-ref", "refs/heads/feature", &moved]);

    let outcome = p.back(&saved.id, false);
    assert_eq!(
        outcome,
        PutBack::Done {
            swapped: None,
            off_branch: Some("feature".into())
        }
    );
    assert_eq!(p.read("a.txt"), b"edited\n");
    assert_eq!(git(&p.copy, &["rev-parse", "feature"]), moved);
    assert_eq!(p.back(&saved.id, false), outcome, "still harmless twice");
}

#[test]
fn commits_on_no_branch_are_kept_when_a_sync_replaces_them() {
    let mut p = Pair::new();
    git(&p.copy, &["switch", "-q", "--detach"]);
    write(&p.copy, "work.txt", b"work\n");
    commit(&p.copy, "loose");
    let loose = head_sha(&p.copy).unwrap();
    let saved = p.replaced_by("theirs\n");
    assert_eq!(p.back(&saved.id, false), BACK);
    assert_eq!(head_sha(&p.copy).unwrap(), loose);
    assert!(git_out(&p.copy, &["symbolic-ref", "-q", "HEAD"]).is_err());
}

#[test]
fn ignored_files_are_left_alone_both_ways() {
    let mut p = Pair::new();
    write(&p.copy, "debug.log", b"ignored\n");
    write(&p.copy, "a.txt", b"mine\n");
    let saved = p.replaced_by("theirs\n");
    assert_eq!(p.read("debug.log"), b"ignored\n");
    assert_eq!(p.back(&saved.id, false), BACK);
    assert_eq!(p.read("debug.log"), b"ignored\n");
}

#[test]
fn a_file_only_the_users_own_rules_ignored_is_not_deleted() {
    let mut p = Pair::new();
    write(&p.copy, ".gitignore", b"*.log\nsecret.env\n");
    write(&p.copy, "secret.env", b"TOKEN=1\n");
    let saved = p.replaced_by("theirs\n");
    assert_eq!(p.read(".gitignore"), b"*.log\n");
    assert_eq!(p.read("secret.env"), b"TOKEN=1\n");
    // Untracked now, so it counts as something done here since: kept, not lost.
    assert_eq!(blocked_by(p.back(&saved.id, false)), ["secret.env"]);
    let next = p.replaced_by("theirs again\n");
    assert_eq!(next.files, ["secret.env"]);
    assert_eq!(p.back(&next.id, false), BACK);
    assert_eq!(p.read("secret.env"), b"TOKEN=1\n");
}

#[test]
fn an_ignored_file_where_a_saved_one_goes_stops_it_for_good() {
    let mut p = Pair::new();
    write(&p.copy, "out.dat", b"mine\n");
    write(&p.sender, ".gitignore", b"*.log\n*.dat\n");
    let saved = p.replaced_by("theirs\n");
    write(&p.copy, "out.dat", b"made since, and ignored\n");
    for swap in [false, true] {
        assert_eq!(
            p.back(&saved.id, swap),
            PutBack::InTheWay {
                files: vec!["out.dat".into()],
                count: 1,
                commits: false,
                ignored: true
            }
        );
        assert_eq!(p.read("out.dat"), b"made since, and ignored\n");
    }
    std::fs::remove_file(path(&p.copy, "out.dat")).unwrap();
    assert_eq!(p.back(&saved.id, false), BACK);
    assert_eq!(p.read("out.dat"), b"mine\n");
}

#[test]
fn line_endings_come_back_byte_for_byte() {
    let mut p = Pair::with_autocrlf("true");
    assert_eq!(p.read("a.txt"), b"one\r\ntwo\r\n");
    write(&p.copy, "a.txt", b"mine\r\ntwo\r\n");
    write(&p.copy, "unix.sh", b"#!/bin/sh\necho hi\n");
    write(&p.copy, "mixed.txt", b"one\r\ntwo\nthree\r\n");
    let saved = p.replaced_by("theirs\n");
    assert_eq!(p.back(&saved.id, false), BACK);
    assert_eq!(p.read("a.txt"), b"mine\r\ntwo\r\n");
    assert_eq!(p.read("unix.sh"), b"#!/bin/sh\necho hi\n");
    assert_eq!(p.read("mixed.txt"), b"one\r\ntwo\nthree\r\n");
    assert_eq!(p.back(&saved.id, false), BACK);
}

#[test]
fn a_git_that_refuses_mixed_line_endings_still_keeps_them() {
    let mut p = Pair::with_autocrlf("true");
    git(&p.copy, &["config", "core.safecrlf", "true"]);
    write(&p.copy, "unix.sh", b"echo hi\n");
    let saved = p.replaced_by("theirs\n");
    assert_eq!(p.back(&saved.id, false), BACK);
    assert_eq!(p.read("unix.sh"), b"echo hi\n");
}

#[test]
fn names_that_read_as_something_else_come_back() {
    let mut p = Pair::new();
    let names = [" leading.txt", "[ab].txt", "-dash.txt", "päth/ünï.txt"];
    for name in names {
        write(&p.copy, name, name.as_bytes());
    }
    let saved = p.replaced_by("theirs\n");
    assert!(names.iter().all(|name| !p.has(name)));
    assert_eq!(p.back(&saved.id, false), BACK);
    for name in names {
        assert_eq!(p.read(name), name.as_bytes(), "{name}");
    }
}

#[cfg(unix)]
#[test]
fn a_link_and_an_executable_come_back_as_such() {
    use std::os::unix::fs::PermissionsExt;
    let mut p = Pair::new();
    write(&p.copy, "run.sh", b"#!/bin/sh\n");
    std::fs::set_permissions(
        path(&p.copy, "run.sh"),
        std::fs::Permissions::from_mode(0o755),
    )
    .unwrap();
    std::os::unix::fs::symlink("a.txt", path(&p.copy, "link")).unwrap();
    let saved = p.replaced_by("theirs\n");
    assert_eq!(p.back(&saved.id, false), BACK);
    let mode = std::fs::metadata(path(&p.copy, "run.sh")).unwrap();
    assert_ne!(mode.permissions().mode() & 0o100, 0);
    assert_eq!(
        std::fs::read_link(path(&p.copy, "link")).unwrap(),
        Path::new("a.txt")
    );
}

#[test]
fn it_waits_for_nothing_while_git_is_busy_there() {
    let mut p = Pair::new();
    write(&p.copy, "a.txt", b"mine\n");
    let saved = p.replaced_by("theirs\n");
    write(&p.copy, ".git/index.lock", b"");
    assert!(put_back(&p.copy, &saved.id, false).is_err());
    assert_eq!(p.read("a.txt"), b"theirs\n");
    std::fs::remove_file(path(&p.copy, ".git/index.lock")).unwrap();
    assert_eq!(p.back(&saved.id, false), BACK);
}

#[test]
fn one_no_longer_kept_says_so() {
    let p = Pair::new();
    for id in ["1", "", "*", "../x"] {
        let err = put_back(&p.copy, id, false).err().unwrap();
        assert_eq!(err, "These changes are no longer kept.");
    }
}

#[test]
fn one_cut_short_can_be_put_back_again() {
    let mut p = Pair::new();
    write(&p.copy, "a.txt", b"mine\n");
    write(&p.copy, "new.txt", b"new\n");
    let saved = p.replaced_by("theirs\n");
    // As if it ended after writing one of the files.
    write(&p.copy, "new.txt", b"new\n");
    assert_eq!(p.back(&saved.id, false), BACK);
    assert_eq!(p.read("a.txt"), b"mine\n");
    assert_eq!(status(&p.copy), [" M a.txt", "?? new.txt"]);
}

#[test]
fn a_resumed_sync_takes_over_again_and_keeps_them_once_more() {
    let mut p = Pair::new();
    write(&p.copy, "a.txt", b"mine\n");
    let saved = p.replaced_by("theirs\n");
    commit(&p.sender, "second");
    p.sync();
    let (_, kept) = put_back(&p.copy, &saved.id, false).unwrap();
    let mut follow = store::Follow::new("copy".into(), SLUG.into(), "/x".into());
    follow.last_head = p.landed_head.clone();
    follow.last_tree = Some("tree".into());
    note_put_back(&mut follow, &kept);
    assert_eq!(follow.last_tree, None, "so the same state is brought again");
    p.landed_head = follow.last_head;
    let again = p.sync().unwrap();
    assert_eq!(again.id, saved.id, "the same changes are kept once");
    assert_eq!(p.read("a.txt"), b"theirs\n");
}

#[test]
fn a_refused_landing_sets_nothing_aside() {
    let mut p = Pair::new();
    write(&p.copy, "work.txt", b"work\n");
    commit(&p.copy, "on the synced branch");
    write(&p.sender, "a.txt", b"theirs\n");
    for _ in 0..2 {
        assert!(p.try_sync().unwrap_err().contains("commits of its own"));
    }
    assert!(kept::all(&p.copy, SLUG).is_empty());
    assert!(p.has("work.txt"));
}
