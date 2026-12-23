use super::*;
use crate::git::git_changed_files;
use crate::githook::{git_commit_checked, git_commit_parts};
use crate::gitsecrets::git_scan_secrets;
use std::path::{Path, PathBuf};

struct Repo {
    _dir: tempfile::TempDir,
    root: String,
}

impl Repo {
    fn new() -> Self {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("repo").to_string_lossy().to_string();
        std::fs::create_dir(&root).unwrap();
        let repo = Self { _dir: dir, root };
        repo.git(&["init", "-q", "-b", "main"]);
        repo.git(&["config", "user.name", "Test"]);
        repo.git(&["config", "user.email", "test@example.com"]);
        repo.git(&["config", "commit.gpgsign", "false"]);
        repo.git(&["config", "core.autocrlf", "false"]);
        repo
    }

    fn git(&self, args: &[&str]) -> String {
        git_out(&self.root, args).unwrap()
    }

    fn at(&self, file: &str) -> PathBuf {
        Path::new(&self.root).join(file)
    }

    fn write(&self, file: &str, body: impl AsRef<[u8]>) {
        let path = self.at(file);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, body).unwrap();
    }

    fn read(&self, file: &str) -> Vec<u8> {
        std::fs::read(self.at(file)).unwrap()
    }

    /// Commits `before`, then leaves `after` in the working copy.
    fn changed(&self, file: &str, before: impl AsRef<[u8]>, after: impl AsRef<[u8]>) {
        self.write(file, before);
        self.git(&["add", "--", file]);
        self.git(&["commit", "-q", "-m", "first"]);
        self.write(file, after);
    }

    fn parts(&self, file: &str) -> Option<FileParts> {
        git_file_parts(self.root.clone(), file.to_string()).unwrap()
    }

    fn pick(&self, file: &str, parts: &[usize]) -> PickedParts {
        PickedParts {
            path: file.to_string(),
            stamp: self.parts(file).unwrap().stamp,
            parts: parts.to_vec(),
        }
    }

    fn commit(&self, files: &[&str], parts: Vec<PickedParts>) -> Result<(), String> {
        let files = files.iter().map(|f| f.to_string()).collect();
        git_commit_parts(self.root.clone(), "part".into(), files, parts, None, false).map(|hook| {
            assert!(hook.is_none(), "{:?}", hook.map(|h| h.output));
        })
    }

    /// A committed file, in bytes.
    fn head(&self, file: &str) -> Vec<u8> {
        run(
            &self.root,
            &["cat-file", "blob", &format!("HEAD:{file}")],
            None,
        )
        .unwrap()
    }

    fn hook(&self, name: &str, script: &str) {
        let path = self.at(".git/hooks").join(name);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(&path, format!("#!/bin/sh\n{script}")).unwrap();
        crate::fsperm::set_mode(&path, 0o755).unwrap();
    }
}

fn numbered(lines: std::ops::RangeInclusive<usize>) -> String {
    lines.map(|n| format!("line {n}\n")).collect()
}

/// Twenty lines with the second and the fifteenth changed.
fn two_changes() -> (String, String) {
    let before = numbered(1..=20);
    let after = before
        .replace("line 2\n", "second\n")
        .replace("line 15\n", "fifteenth\n");
    (before, after)
}

#[test]
fn only_the_ticked_change_is_committed_and_the_file_is_left_alone() {
    let repo = Repo::new();
    let (before, after) = two_changes();
    repo.changed("billing.ts", &before, &after);
    let found = repo.parts("billing.ts").unwrap();
    assert_eq!(found.parts, 2);
    assert!(!found.mode_changed);
    assert!(found.diff.starts_with("@@ -1,5 +1,5 @@"), "{}", found.diff);

    repo.commit(&[], vec![repo.pick("billing.ts", &[1])])
        .unwrap();
    let committed = before.replace("line 15\n", "fifteenth\n");
    assert_eq!(repo.head("billing.ts"), committed.as_bytes());
    assert_eq!(repo.read("billing.ts"), after.as_bytes());
    assert_eq!(repo.git(&["status", "--porcelain"]), "M billing.ts");
    // What was left is the one change still there.
    assert_eq!(repo.parts("billing.ts").unwrap().parts, 1);
    let left = repo.git(&["diff", "HEAD", "--", "billing.ts"]);
    assert!(
        left.contains("+second") && !left.contains("fifteenth"),
        "{left}"
    );
}

#[test]
fn whole_files_go_in_along_with_the_picked_changes() {
    let repo = Repo::new();
    let (before, after) = two_changes();
    repo.write("whole.ts", "one\n");
    repo.git(&["add", "whole.ts"]);
    repo.changed("a.ts", &before, &after);
    repo.write("whole.ts", "two\n");
    repo.write("new.ts", "new\n");
    repo.write("left.ts", "left\n");

    repo.commit(&["whole.ts", "new.ts"], vec![repo.pick("a.ts", &[0])])
        .unwrap();
    let listed = repo.git(&["show", "--name-only", "--format=", "HEAD"]);
    assert_eq!(listed, "a.ts\nnew.ts\nwhole.ts");
    assert_eq!(repo.head("whole.ts"), b"two\n");
    assert_eq!(
        repo.head("a.ts"),
        before.replace("line 2\n", "second\n").as_bytes()
    );
    let status = repo.git(&["status", "--porcelain"]);
    assert!(
        status.contains("?? left.ts") && !status.contains("new.ts"),
        "{status}"
    );
}

#[test]
fn lines_put_in_and_taken_out_split_too() {
    let repo = Repo::new();
    let before = numbered(1..=30);
    let after = before
        .replace("line 1\n", "top\nline 1\n")
        .replace("line 10\nline 11\n", "")
        .replace("line 20\n", "line 20\nadded a\nadded b\n")
        .replace("line 30\n", "last\n");
    repo.changed("a.ts", &before, &after);
    assert_eq!(repo.parts("a.ts").unwrap().parts, 4);
    repo.commit(&[], vec![repo.pick("a.ts", &[1, 2])]).unwrap();
    let committed = before
        .replace("line 10\nline 11\n", "")
        .replace("line 20\n", "line 20\nadded a\nadded b\n");
    assert_eq!(repo.head("a.ts"), committed.as_bytes());
    assert_eq!(repo.read("a.ts"), after.as_bytes());
}

#[test]
fn changes_a_line_apart_are_told_apart() {
    let repo = Repo::new();
    repo.changed("a.ts", "a\nb\nc\nd\n", "A\nb\nC\nd\n");
    let found = repo.parts("a.ts").unwrap();
    assert_eq!((found.parts, found.diff.matches("@@ -").count()), (2, 1));
    repo.commit(&[], vec![repo.pick("a.ts", &[1])]).unwrap();
    assert_eq!(repo.head("a.ts"), b"a\nb\nC\nd\n");
}

#[test]
fn line_endings_and_the_last_line_stay_as_they_are() {
    let repo = Repo::new();
    let before = "a\r\nb\nc\r\nd\r\ne\r\nf\r\nlast";
    let after = "A\r\nb\nc\r\nd\r\ne\r\nf\r\nlast one";
    repo.changed("a.txt", before, after);
    repo.commit(&[], vec![repo.pick("a.txt", &[0])]).unwrap();
    assert_eq!(repo.head("a.txt"), before.replace("a\r", "A\r").as_bytes());
    assert_eq!(repo.read("a.txt"), after.as_bytes());

    // The newline at the end is a change of its own line, taken or left.
    let ended = "A\r\nB\nc\r\nd\r\ne\r\nf\r\nlast\n";
    repo.write("a.txt", ended);
    repo.commit(&[], vec![repo.pick("a.txt", &[1])]).unwrap();
    assert_eq!(
        repo.head("a.txt"),
        before
            .replace("a\r", "A\r")
            .replace("last", "last\n")
            .as_bytes()
    );
}

#[test]
fn a_file_that_is_not_utf_8_keeps_its_bytes() {
    let repo = Repo::new();
    let before = b"caf\xe9\nb\nc\nd\ne\nf\nna\xefve\n".to_vec();
    let after = b"caf\xe9s\nb\nc\nd\ne\nf\nna\xefvet\xe9\n".to_vec();
    repo.changed("latin1.txt", &before, &after);
    repo.commit(&[], vec![repo.pick("latin1.txt", &[1])])
        .unwrap();
    assert_eq!(
        repo.head("latin1.txt"),
        b"caf\xe9\nb\nc\nd\ne\nf\nna\xefvet\xe9\n"
    );
    assert_eq!(repo.read("latin1.txt"), after);
}

#[test]
fn a_file_git_converts_on_the_way_in_is_committed_converted() {
    let repo = Repo::new();
    repo.write(".gitattributes", "*.txt text eol=crlf\n");
    let (before, after) = two_changes();
    let crlf = after.replace('\n', "\r\n");
    repo.changed("a.txt", before.replace('\n', "\r\n"), &crlf);
    assert_eq!(repo.head("a.txt"), before.as_bytes());
    repo.commit(&[], vec![repo.pick("a.txt", &[0])]).unwrap();
    assert_eq!(
        repo.head("a.txt"),
        before.replace("line 2\n", "second\n").as_bytes()
    );
    assert_eq!(repo.read("a.txt"), crlf.as_bytes());
}

#[test]
fn a_file_changed_since_it_was_read_is_refused() {
    let repo = Repo::new();
    let (before, after) = two_changes();
    repo.changed("a.ts", &before, &after);
    let head = repo.git(&["rev-parse", "HEAD"]);
    let picked = repo.pick("a.ts", &[0]);
    repo.write("a.ts", after.replace("line 8\n", "sneaked in\n"));
    let error = repo.commit(&[], vec![picked.clone()]).unwrap_err();
    assert_eq!(
        error,
        "a.ts changed after you picked its changes. Check it again."
    );
    assert!(picked_diff(&repo.root, &[picked.clone()]).is_err());
    assert_eq!(repo.git(&["rev-parse", "HEAD"]), head);

    // The same when the file is back to how it was committed, or gone.
    repo.write("a.ts", &before);
    assert!(repo.commit(&[], vec![picked.clone()]).is_err());
    std::fs::remove_file(repo.at("a.ts")).unwrap();
    assert!(repo.commit(&[], vec![picked]).is_err());
    assert_eq!(repo.git(&["rev-parse", "HEAD"]), head);
}

#[test]
fn a_change_that_is_not_there_is_refused() {
    let repo = Repo::new();
    let (before, after) = two_changes();
    repo.changed("a.ts", &before, &after);
    assert!(repo.commit(&[], vec![repo.pick("a.ts", &[2])]).is_err());
    assert!(repo.commit(&[], vec![repo.pick("a.ts", &[])]).is_err());
}

#[test]
fn files_that_only_go_in_whole() {
    let repo = Repo::new();
    let (before, after) = two_changes();
    repo.write("gone.ts", &before);
    repo.write("one.ts", &before);
    repo.write("same.ts", &before);
    repo.write("bin", b"a\0b\nc\nd\ne\nf\ng\nh\ni\n");
    repo.write("moved.ts", &before);
    repo.git(&["add", "-A"]);
    repo.changed("a.ts", &before, &after);
    std::fs::remove_file(repo.at("gone.ts")).unwrap();
    repo.write("one.ts", before.replace("line 2\n", "second\n"));
    repo.write("bin", b"A\0b\nc\nd\ne\nf\ng\nh\nI\n");
    repo.write("new.ts", &after);
    repo.git(&["mv", "moved.ts", "to.ts"]);
    repo.write("to.ts", &after);
    for file in ["gone.ts", "same.ts", "bin", "new.ts", "to.ts", "none.ts"] {
        assert_eq!(repo.parts(file), None, "{file}");
    }
    assert_eq!(repo.parts("one.ts").unwrap().parts, 1);
    assert_eq!(repo.parts("a.ts").unwrap().parts, 2);
}

#[cfg(unix)]
#[test]
fn a_link_goes_in_whole_and_a_mode_change_waits_for_every_change() {
    use std::os::unix::fs::{symlink, PermissionsExt};
    let repo = Repo::new();
    symlink("one", repo.at("link")).unwrap();
    repo.git(&["add", "link"]);
    let (before, after) = two_changes();
    repo.changed("run.sh", &before, &after);
    std::fs::remove_file(repo.at("link")).unwrap();
    symlink("two", repo.at("link")).unwrap();
    assert_eq!(repo.parts("link"), None);

    std::fs::set_permissions(repo.at("run.sh"), std::fs::Permissions::from_mode(0o755)).unwrap();
    assert!(repo.parts("run.sh").unwrap().mode_changed);
    repo.commit(&[], vec![repo.pick("run.sh", &[0])]).unwrap();
    assert!(repo
        .git(&["ls-tree", "HEAD", "run.sh"])
        .starts_with("100644"));
    let mode = std::fs::metadata(repo.at("run.sh"))
        .unwrap()
        .permissions()
        .mode();
    assert_eq!(mode & 0o777, 0o755);
    repo.commit(&[], vec![repo.pick("run.sh", &[0])]).unwrap();
    assert!(repo
        .git(&["ls-tree", "HEAD", "run.sh"])
        .starts_with("100755"));
    assert_eq!(repo.git(&["status", "--porcelain", "run.sh"]), "");
}

#[test]
fn a_filtered_file_goes_in_whole() {
    let repo = Repo::new();
    let (before, after) = two_changes();
    repo.changed("big.dat", &before, &after);
    assert!(repo.parts("big.dat").is_some());
    repo.write(".gitattributes", "*.dat filter=lfs\n");
    assert_eq!(repo.parts("big.dat"), None);
}

#[test]
fn a_project_in_a_subfolder_uses_its_own_paths() {
    let repo = Repo::new();
    let (before, after) = two_changes();
    repo.write("a.ts", &before);
    repo.write("app/web/[id] é.ts", &before);
    repo.git(&["add", "-A"]);
    repo.git(&["commit", "-q", "-m", "first"]);
    repo.write("a.ts", &after);
    repo.write("app/web/[id] é.ts", &after);
    let sub = repo.at("app").to_string_lossy().to_string();
    let listed: Vec<String> = git_changed_files(sub.clone())
        .into_iter()
        .map(|f| f.path)
        .collect();
    assert!(listed.contains(&"web/[id] é.ts".to_string()), "{listed:?}");
    let picked: Vec<PickedParts> = listed
        .iter()
        .map(|path| PickedParts {
            path: path.clone(),
            stamp: git_file_parts(sub.clone(), path.clone())
                .unwrap()
                .unwrap()
                .stamp,
            parts: vec![1],
        })
        .collect();
    assert_eq!(picked.len(), 2);
    git_commit_parts(sub, "part".into(), Vec::new(), picked, None, false).unwrap();
    let committed = before.replace("line 15\n", "fifteenth\n");
    assert_eq!(repo.head("a.ts"), committed.as_bytes());
    assert_eq!(repo.head("app/web/[id] é.ts"), committed.as_bytes());
    assert_eq!(
        repo.git(&["show", "--name-only", "--format=", "HEAD"])
            .lines()
            .count(),
        2
    );
}

#[test]
fn what_was_staged_before_does_not_come_along() {
    let repo = Repo::new();
    let (before, after) = two_changes();
    repo.changed("a.ts", &before, &after);
    repo.git(&["add", "a.ts"]);
    repo.write("staged.ts", "staged\n");
    repo.git(&["add", "staged.ts"]);
    repo.commit(&[], vec![repo.pick("a.ts", &[0])]).unwrap();
    assert_eq!(
        repo.head("a.ts"),
        before.replace("line 2\n", "second\n").as_bytes()
    );
    assert_eq!(
        repo.git(&["show", "--name-only", "--format=", "HEAD"]),
        "a.ts"
    );
}

#[test]
fn an_amend_takes_the_ticked_change_only() {
    let repo = Repo::new();
    let (before, after) = two_changes();
    repo.changed("a.ts", &before, &after);
    let hash = repo.git(&["rev-parse", "HEAD"]);
    let picked = vec![repo.pick("a.ts", &[0])];
    git_commit_parts(
        repo.root.clone(),
        "again".into(),
        vec![],
        picked,
        Some(hash),
        false,
    )
    .unwrap();
    assert_eq!(repo.git(&["rev-list", "--count", "HEAD"]), "1");
    assert_eq!(repo.git(&["log", "-1", "--format=%s"]), "again");
    assert_eq!(
        repo.head("a.ts"),
        before.replace("line 2\n", "second\n").as_bytes()
    );
    assert_eq!(repo.read("a.ts"), after.as_bytes());
}

#[cfg(unix)]
#[test]
fn a_hook_sees_only_the_ticked_change() {
    let repo = Repo::new();
    let (before, after) = two_changes();
    repo.changed("a.ts", &before, &after);
    repo.hook("pre-commit", "git diff --cached > seen.txt\n");
    repo.commit(&[], vec![repo.pick("a.ts", &[1])]).unwrap();
    let seen = String::from_utf8(repo.read("seen.txt")).unwrap();
    assert!(
        seen.contains("+fifteenth") && !seen.contains("second"),
        "{seen}"
    );
}

#[cfg(unix)]
#[test]
fn a_file_is_said_to_be_rewritten_only_when_the_hook_did() {
    let repo = Repo::new();
    let (before, after) = two_changes();
    repo.changed("a.ts", &before, &after);
    let run = |skip| {
        let picked = vec![repo.pick("a.ts", &[1])];
        git_commit_parts(repo.root.clone(), "part".into(), vec![], picked, None, skip).unwrap()
    };
    repo.hook("pre-commit", "echo no; exit 1\n");
    assert_eq!(run(false).unwrap().changed, Vec::<String>::new());
    repo.hook("pre-commit", "echo '// ok' >> a.ts; exit 1\n");
    assert_eq!(run(false).unwrap().changed, ["a.ts"]);
    assert_eq!(repo.git(&["rev-list", "--count", "HEAD"]), "1");
    assert!(run(true).is_none());
    assert_eq!(
        repo.head("a.ts"),
        before.replace("line 15\n", "fifteenth\n").as_bytes()
    );
}

#[test]
fn the_message_and_the_look_for_secrets_see_only_the_ticked_change() {
    let repo = Repo::new();
    let key = ["AKIA", "Z7Q2M4X8K1P5W9TB"].concat();
    let before = numbered(1..=20);
    let after = before
        .replace("line 2\n", "second\nand more\n")
        .replace("line 9\n", &format!("key = \"{key}\"\n"))
        .replace("line 15\n", "fifteenth\n");
    repo.changed("a.ts", &before, &after);
    repo.write("b.ts", "b\n");
    let files = || vec!["b.ts".to_string()];
    let clean = vec![repo.pick("a.ts", &[0, 2])];
    let diff = crate::git::picked_diff(repo.root.clone(), files(), &clean).unwrap();
    assert!(
        diff.contains("+fifteenth") && diff.contains("b.ts"),
        "{diff}"
    );
    assert!(!diff.contains(&key), "{diff}");
    let scan = |parts| git_scan_secrets(repo.root.clone(), files(), Some(parts)).unwrap();
    assert_eq!(scan(clean), vec![]);
    // The line is where the file has it, below a change that was left out.
    let found = scan(vec![repo.pick("a.ts", &[1])]);
    let one = &found[0];
    assert_eq!((found.len(), one.path.as_str(), one.line), (1, "a.ts", 10));
}

#[test]
fn a_commit_of_whole_files_goes_as_before() {
    let repo = Repo::new();
    let (before, after) = two_changes();
    repo.changed("a.ts", &before, &after);
    let files = vec!["a.ts".to_string()];
    let done = git_commit_checked(repo.root.clone(), "whole".into(), files, None, false);
    assert!(done.unwrap().is_none());
    assert_eq!(repo.head("a.ts"), after.as_bytes());
    assert_eq!(repo.git(&["status", "--porcelain"]), "");
}
