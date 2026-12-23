use super::*;
use crate::git::git_out;
use std::path::PathBuf;

const MB: u64 = 1024 * 1024;

pub(crate) fn png(fill: u8, len: usize) -> Vec<u8> {
    let mut bytes = b"\x89PNG\r\n\x1a\n\0".to_vec();
    bytes.resize(len, fill);
    bytes
}

struct Repo {
    _dir: tempfile::TempDir,
    root: PathBuf,
}

impl Repo {
    /// Commits `logo.png` and `old.png`, then changes the first on disk.
    fn new() -> Self {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("app");
        std::fs::create_dir(&root).unwrap();
        let repo = Self { _dir: dir, root };
        repo.git(&["init", "-q", "-b", "main"]);
        repo.git(&["config", "user.name", "Test"]);
        repo.git(&["config", "user.email", "test@example.com"]);
        repo.save("logo.png", &png(1, 300));
        repo.save("old.png", &png(2, 200));
        repo.commit("first");
        repo.save("logo.png", &png(3, 400));
        repo
    }

    fn cwd(&self) -> String {
        self.root.to_string_lossy().into_owned()
    }

    fn git(&self, args: &[&str]) -> String {
        git_out(&self.cwd(), args).unwrap()
    }

    fn save(&self, path: &str, bytes: &[u8]) {
        let file = self.root.join(path);
        std::fs::create_dir_all(file.parent().unwrap()).unwrap();
        std::fs::write(file, bytes).unwrap();
    }

    fn commit(&self, message: &str) {
        self.git(&["add", "-A"]);
        self.git(&["commit", "-q", "-m", message]);
    }

    fn read(
        &self,
        file: FileDiffRequest,
        side: Side,
        source: &str,
        base: &str,
        head: Option<&str>,
    ) -> Version {
        let revs = review_revs(&self.cwd(), source, base.into(), head.map(str::to_string)).unwrap();
        version(&self.cwd(), &file, side, revs, MB).unwrap()
    }

    fn working(&self, path: &str, status: &str, side: Side) -> Version {
        self.read(changed(path, status, None), side, "working", "", None)
    }
}

fn changed(path: &str, status: &str, old_path: Option<&str>) -> FileDiffRequest {
    FileDiffRequest {
        path: path.into(),
        status: Some(status.into()),
        old_path: old_path.map(str::to_string),
    }
}

#[test]
fn an_uncommitted_picture_is_read_from_the_commit_and_the_disk() {
    let repo = Repo::new();
    assert_eq!(
        repo.working("logo.png", "modified", Side::Old),
        Version::Picture(png(1, 300))
    );
    assert_eq!(
        repo.working("logo.png", "modified", Side::New),
        Version::Picture(png(3, 400))
    );
}

#[test]
fn an_added_or_deleted_picture_has_one_version() {
    let repo = Repo::new();
    repo.save("new.png", &png(4, 100));
    std::fs::remove_file(repo.root.join("old.png")).unwrap();
    assert_eq!(repo.working("new.png", "added", Side::Old), Version::Absent);
    assert_eq!(
        repo.working("new.png", "added", Side::New),
        Version::Picture(png(4, 100))
    );
    assert_eq!(
        repo.working("old.png", "deleted", Side::Old),
        Version::Picture(png(2, 200))
    );
    assert_eq!(
        repo.working("old.png", "deleted", Side::New),
        Version::Absent
    );
}

#[test]
fn a_renamed_picture_was_what_its_old_path_held() {
    let repo = Repo::new();
    repo.git(&["mv", "old.png", "renamed.png"]);
    let was = Version::Picture(png(2, 200));
    assert_eq!(repo.working("renamed.png", "renamed", Side::Old), was);

    let base = repo.git(&["rev-parse", "HEAD"]);
    repo.commit("rename");
    let head = repo.git(&["rev-parse", "HEAD"]);
    let file = || changed("renamed.png", "renamed", Some("old.png"));
    assert_eq!(
        repo.read(file(), Side::Old, "base", &base, Some(&head)),
        was
    );
    assert_eq!(
        repo.read(file(), Side::New, "base", &base, Some(&head)),
        was
    );
}

#[test]
fn staged_and_branch_reviews_read_their_own_versions() {
    let repo = Repo::new();
    repo.git(&["add", "-A"]);
    repo.save("logo.png", &png(5, 500));
    let file = || changed("logo.png", "modified", None);
    assert_eq!(
        repo.read(file(), Side::Old, "staged", "", None),
        Version::Picture(png(1, 300))
    );
    assert_eq!(
        repo.read(file(), Side::New, "staged", "", None),
        Version::Picture(png(3, 400))
    );

    repo.git(&["checkout", "-q", "-b", "feat"]);
    repo.commit("bigger");
    assert_eq!(
        repo.read(file(), Side::Old, "base", "main", None),
        Version::Picture(png(1, 300))
    );
    assert_eq!(
        repo.read(file(), Side::New, "base", "main", None),
        Version::Picture(png(5, 500))
    );
}

#[test]
fn a_commit_without_a_parent_has_nothing_before_it() {
    let repo = Repo::new();
    let head = repo.git(&["rev-parse", "HEAD"]);
    let file = || changed("logo.png", "added", None);
    let base = format!("{head}^");
    assert_eq!(
        repo.read(file(), Side::Old, "base", &base, Some(&head)),
        Version::Absent
    );
    assert_eq!(
        repo.read(file(), Side::New, "base", &base, Some(&head)),
        Version::Picture(png(1, 300))
    );
}

#[test]
fn a_picture_past_the_limit_gives_only_its_size() {
    let repo = Repo::new();
    let file = changed("logo.png", "modified", None);
    let read = |side| version(&repo.cwd(), &file, side, None, 250).unwrap();
    assert_eq!(read(Side::Old), Version::TooLarge(300));
    assert_eq!(read(Side::New), Version::TooLarge(400));
}

#[test]
fn a_project_below_the_top_of_its_repository_finds_its_pictures() {
    let repo = Repo::new();
    repo.save("web/icon.png", &png(6, 120));
    repo.commit("icon");
    repo.save("web/icon.png", &png(7, 130));
    let web = repo.root.join("web").to_string_lossy().into_owned();
    let read =
        |path: &str, side| version(&web, &changed(path, "modified", None), side, None, MB).unwrap();
    assert_eq!(read("icon.png", Side::Old), Version::Picture(png(6, 120)));
    assert_eq!(read("icon.png", Side::New), Version::Picture(png(7, 130)));
    assert_eq!(
        read("../logo.png", Side::Old),
        Version::Picture(png(3, 400))
    );
}

const POINTER: &[u8] =
    b"version https://git-lfs.github.com/spec/v1\noid sha256:4d7a2146\nsize 12345\n";

#[test]
fn a_git_lfs_pointer_is_not_taken_for_the_picture() {
    let repo = Repo::new();
    repo.save("big.png", POINTER);
    assert_eq!(
        repo.working("big.png", "added", Side::New),
        Version::NotDownloaded
    );
    repo.commit("pointer");
    let big = changed("big.png", "modified", None);
    assert_eq!(
        repo.read(
            changed("big.png", "modified", None),
            Side::Old,
            "working",
            "",
            None
        ),
        Version::NotDownloaded
    );
    assert_eq!(
        version(&repo.cwd(), &big, Side::Old, None, 2000).unwrap(),
        Version::TooLarge(12345)
    );
}

#[cfg(unix)]
#[test]
fn a_git_lfs_picture_comes_through_its_filter() {
    let repo = Repo::new();
    repo.save("big.png", POINTER);
    repo.commit("pointer");
    repo.save(".gitattributes", b"*.png filter=stand-in\n");
    repo.git(&[
        "config",
        "filter.stand-in.smudge",
        "cat >/dev/null; printf PICTURE",
    ]);
    assert_eq!(
        repo.working("big.png", "modified", Side::Old),
        Version::Picture(b"PICTURE".to_vec())
    );
}

#[test]
fn the_window_gets_the_bytes_their_size_and_their_type() {
    let repo = Repo::new();
    let read = |file, side| {
        git_image_version(
            repo.cwd(),
            file,
            side,
            "working".into(),
            String::new(),
            None,
            MB,
        )
        .unwrap()
    };
    let shown =
        serde_json::to_value(read(changed("logo.png", "modified", None), Side::New)).unwrap();
    assert_eq!(shown["state"], "shown");
    assert_eq!(shown["size"], 400);
    assert_eq!(shown["mimeType"], "image/png");
    assert_eq!(
        B64.decode(shown["data"].as_str().unwrap()).unwrap(),
        png(3, 400)
    );
    let absent = serde_json::to_value(read(changed("none.png", "added", None), Side::Old)).unwrap();
    assert_eq!(absent, serde_json::json!({ "state": "absent" }));
}
