use super::*;
use crate::git::{git_changed_files_ref, git_file_diffs, FileDiffRequest};
use std::path::{Path, PathBuf};

struct Repos {
    _dir: tempfile::TempDir,
    origin: PathBuf,
    app: PathBuf,
}

fn at(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

fn git(dir: &Path, args: &[&str]) -> String {
    git_out(&at(dir), args).unwrap()
}

fn identify(dir: &Path) {
    git(dir, &["config", "user.name", "Test"]);
    git(dir, &["config", "user.email", "test@example.com"]);
}

impl Repos {
    /// A clone made before pull request 57, which renames one file, edits
    /// another, and is behind `main` by a commit.
    fn with_a_pull_request() -> Self {
        let dir = tempfile::tempdir().unwrap();
        let origin = dir.path().join("origin");
        let app = dir.path().join("app");
        std::fs::create_dir(&origin).unwrap();
        git(&origin, &["init", "-q", "-b", "main"]);
        identify(&origin);
        let save = |name: &str, text: &str| std::fs::write(origin.join(name), text).unwrap();
        let commit = |message: &str| {
            git(&origin, &["add", "-A"]);
            git(&origin, &["commit", "-q", "-m", message]);
        };
        save("old.txt", "one\ntwo\nthree\nfour\nfive\n");
        save("plan.txt", "free\n");
        commit("first");
        git(dir.path(), &["clone", "-q", "origin", "app"]);

        git(&origin, &["checkout", "-q", "-b", "feat/trial"]);
        git(&origin, &["mv", "old.txt", "new.txt"]);
        save("plan.txt", "trial\n");
        commit("trial");
        git(&origin, &["update-ref", "refs/pull/57/head", "HEAD"]);
        git(&origin, &["checkout", "-q", "main"]);
        save("later.txt", "later\n");
        commit("main moved on");
        Self {
            _dir: dir,
            origin,
            app,
        }
    }

    fn tip(&self, branch: &str) -> String {
        git(&self.origin, &["rev-parse", branch])
    }
}

#[test]
fn reads_a_pull_request_without_leaving_anything_behind() {
    let repos = Repos::with_a_pull_request();
    let app = at(&repos.app);
    let (main, head) = (repos.tip("main"), repos.tip("feat/trial"));
    let refs = git(&repos.app, &["for-each-ref"]);
    assert!(!has_object(&app, &head));

    fetch(&app, "origin", 57, "main").unwrap();
    let changes = between(&app, &main, &head).unwrap();

    let mut files: Vec<(&str, &str)> = changes
        .files
        .iter()
        .map(|f| (f.file.path.as_str(), f.file.status.as_str()))
        .collect();
    files.sort();
    assert_eq!(files, [("new.txt", "renamed"), ("plan.txt", "modified")]);
    assert_eq!(changes.base, git(&repos.app, &["rev-parse", "HEAD"]));
    assert_eq!(git(&repos.app, &["for-each-ref"]), refs);
    assert!(!repos.app.join(".git/FETCH_HEAD").exists());
    assert_eq!(git(&repos.app, &["status", "--porcelain"]), "");
}

/// Both sides of each of `files`, by path.
fn sides(
    cwd: &str,
    files: Vec<ChangedFile>,
    base: &str,
    head: Option<String>,
) -> Vec<(String, String, String)> {
    let requests = files
        .into_iter()
        .map(|f| FileDiffRequest {
            path: f.path,
            status: Some(f.status),
            old_path: f.old_path,
        })
        .collect();
    let diffs = git_file_diffs(cwd.into(), requests, "base".into(), base.into(), head).unwrap();
    let mut sides: Vec<_> = diffs
        .into_iter()
        .map(|(path, diff)| {
            let diff = serde_json::to_value(diff).unwrap();
            let side = |name: &str| diff[name].as_str().unwrap().to_string();
            (path, side("original"), side("modified"))
        })
        .collect();
    sides.sort();
    sides
}

#[test]
fn a_renamed_file_is_compared_with_where_it_was() {
    let repos = Repos::with_a_pull_request();
    let app = at(&repos.app);
    let head = repos.tip("feat/trial");
    fetch(&app, "origin", 57, "main").unwrap();
    let PullChanges {
        base, head, files, ..
    } = between(&app, &repos.tip("main"), &head).unwrap();
    let files: Vec<ChangedFile> = files.into_iter().map(|f| f.file).collect();
    let same = "one\ntwo\nthree\nfour\nfive\n";
    let expected = [
        ("new.txt".into(), same.into(), same.into()),
        ("plan.txt".into(), "free\n".into(), "trial\n".into()),
    ];
    assert_eq!(sides(&app, files, &base, Some(head.clone())), expected);

    git(&repos.app, &["checkout", "-q", "--detach", &head]);
    let files = git_changed_files_ref(app.clone(), base.clone()).unwrap();
    assert_eq!(sides(&app, files, &base, None), expected);
}

#[test]
fn fetches_from_the_remote_that_is_the_repository() {
    let repos = Repos::with_a_pull_request();
    let app = at(&repos.app);
    git(
        &repos.app,
        &["remote", "set-url", "origin", "git@github.com:me/app.git"],
    );
    git(
        &repos.app,
        &["remote", "add", "upstream", "git@github-work:Acme/app.git"],
    );
    assert_eq!(source_of(&app, "https://github.com/acme/app"), "upstream");
    assert_eq!(
        source_of(&app, "https://github.com/other/app"),
        "https://github.com/other/app"
    );
}

#[test]
fn reads_both_ends_from_githubs_answer() {
    let json = r#"{"data":{"repository":{"url":"https://github.com/acme/app","pullRequest":
        {"baseRefName":"main","baseRefOid":"aaa","headRefOid":"bbb"}}}}"#;
    let (url, ends) = parse(json).unwrap();
    assert_eq!(url, "https://github.com/acme/app");
    assert_eq!(ends.base_ref_name, "main");
    assert_eq!(
        (ends.base_ref_oid, ends.head_ref_oid),
        ("aaa".into(), "bbb".into())
    );
    assert!(parse(r#"{"data":{"repository":{"pullRequest":null}}}"#).is_err());
}

#[test]
fn a_file_goes_by_the_same_contents_until_it_changes_again() {
    let repos = Repos::with_a_pull_request();
    let app = at(&repos.app);
    let read = || {
        fetch(&app, "origin", 57, "main").unwrap();
        let changes = between(&app, &repos.tip("main"), &repos.tip("feat/trial")).unwrap();
        let contents = |path: &str| {
            let file = changes.files.iter().find(|f| f.file.path == path).unwrap();
            file.contents.clone().unwrap()
        };
        (contents("new.txt"), contents("plan.txt"))
    };
    let before = read();

    git(&repos.origin, &["checkout", "-q", "feat/trial"]);
    std::fs::write(repos.origin.join("plan.txt"), "trial of 14 days\n").unwrap();
    git(&repos.origin, &["commit", "-qam", "longer"]);
    git(&repos.origin, &["update-ref", "refs/pull/57/head", "HEAD"]);
    let after = read();

    assert_eq!(before.0, after.0);
    assert_ne!(before.1, after.1);
}

#[test]
fn says_whether_the_pull_request_is_yours() {
    let reply = |author: &str| {
        format!(
            r#"{{"data":{{"repository":{{"url":"u","pullRequest":{{"baseRefName":"main","baseRefOid":"a","headRefOid":"b"{author}}}}}}}}}"#
        )
    };
    assert!(parse(&reply(r#","viewerDidAuthor":true"#)).unwrap().1.viewer_did_author);
    assert!(!parse(&reply("")).unwrap().1.viewer_did_author);
}
