use super::saved_work::repositories;
use super::*;
use crate::git;

fn write(file: PathBuf) {
    std::fs::create_dir_all(file.parent().unwrap()).unwrap();
    std::fs::write(file, "x").unwrap();
}

fn git(at: &Path, args: &[&str]) {
    let who = [
        "-c",
        "user.name=a",
        "-c",
        "user.email=a@b.c",
        "-c",
        "commit.gpgsign=false",
    ];
    let args: Vec<&str> = who.iter().chain(args).copied().collect();
    git::git_out(&at.to_string_lossy(), &args).unwrap();
}

pub(in crate::disk) fn temp() -> (tempfile::TempDir, PathBuf) {
    let dir = tempfile::tempdir().unwrap();
    let at = dunce::canonicalize(dir.path()).unwrap();
    (dir, at)
}

/// A repository with one commit.
fn committed(at: &Path) {
    write(at.join("a.txt"));
    git(at, &["init", "-q"]);
    git(at, &["add", "."]);
    git(at, &["commit", "-qm", "a"]);
}

#[test]
fn places_with_someones_own_files_are_refused() {
    let home = Path::new("/home/me");
    let no = |path: &str| ensure_throwaway(Path::new(path), home).is_err();
    for path in [
        "/",
        "/home",
        "/home/me",
        "/home/me/Documents",
        "/home/me/Library",
        "/home/me/Library/Preferences",
        "/home/me/.config",
        "/home/me/.ssh/old",
        "/usr/share/doc",
    ] {
        assert!(no(path), "{path}");
    }
    for path in [
        "/home/me/scratch",
        "/home/me/Documents/tmp",
        "/home/me/.cache/tool",
        "/home/me/Library/Caches/tool",
        "/var/tmp/builds",
    ] {
        assert!(!no(path), "{path}");
    }
}

#[test]
fn work_git_has_not_saved_keeps_a_folder_as_it_is() {
    let (_dir, base) = temp();
    let folder = base.join("scratch");
    let repo = folder.join("deep/er/web");
    write(repo.join("a.txt"));
    assert_eq!(ensure_saved(&folder).map(drop), Ok(()));
    git(&repo, &["init", "-q"]);
    let why = ensure_saved(&folder).unwrap_err();
    assert!(why.ends_with("web has uncommitted Git changes."), "{why}");

    git(&repo, &["add", "."]);
    git(&repo, &["commit", "-qm", "a"]);
    assert_eq!(ensure_saved(&folder).map(drop), Ok(()));
    assert!(has_unpushed(&folder, &repositories(&folder)));

    std::fs::write(repo.join("a.txt"), "changed").unwrap();
    git(&repo, &["stash", "-q"]);
    let why = ensure_saved(&folder).unwrap_err();
    assert!(why.ends_with("web has stashed Git changes."), "{why}");
}

#[test]
fn commits_that_are_nowhere_else_are_found_wherever_they_are() {
    let (_dir, base) = temp();
    let (folder, home) = (base.join("scratch"), base.join("home/web"));
    let unpushed = || has_unpushed(&folder, &repositories(&folder));
    committed(&home);
    std::fs::create_dir_all(&folder).unwrap();
    assert!(!unpushed());

    let from = home.to_string_lossy().into_owned();
    git(&folder, &["clone", "-q", &from, "clone"]);
    let clone = folder.join("clone");
    assert!(!unpushed(), "all of it is where it came from");
    git(&clone, &["checkout", "-q", "--detach"]);
    git(&clone, &["commit", "-q", "--allow-empty", "-m", "b"]);
    assert!(unpushed(), "a commit on no branch");
    std::fs::remove_dir_all(&clone).unwrap();

    git(&folder, &["init", "-q", "--bare", "mirror"]);
    let mirror = folder.join("mirror").to_string_lossy().into_owned();
    git(&home, &["push", "-q", &mirror, "HEAD:refs/heads/main"]);
    assert_eq!(ensure_saved(&folder).map(drop), Ok(()));
    assert!(unpushed(), "a repository without files");
    std::fs::remove_dir_all(&mirror).unwrap();

    std::fs::create_dir_all(folder.join("broken/.git")).unwrap();
    assert!(unpushed(), "one Git can't read");
}

#[test]
fn a_worktree_leaves_its_branches_where_they_are() {
    let (_dir, base) = temp();
    let (folder, home) = (base.join("scratch"), base.join("home/web"));
    committed(&home);
    let tree = folder.join("tree").to_string_lossy().into_owned();
    git(&home, &["worktree", "add", "-q", "-b", "side", &tree]);
    git(
        Path::new(&tree),
        &["commit", "-q", "--allow-empty", "-m", "b"],
    );
    assert!(!has_unpushed(&folder, &repositories(&folder)));
    git(Path::new(&tree), &["checkout", "-q", "--detach"]);
    git(
        Path::new(&tree),
        &["commit", "-q", "--allow-empty", "-m", "c"],
    );
    assert!(has_unpushed(&folder, &repositories(&folder)));
}

#[test]
fn a_folder_of_a_repository_goes_only_when_git_ignores_it() {
    let (_dir, repo) = temp();
    git(&repo, &["init", "-q"]);
    write(repo.join("out/a.bin"));
    let out = repo.join("out");
    assert_eq!(
        ensure_saved(&out),
        Err("It has uncommitted Git changes.".into())
    );
    std::fs::write(repo.join(".gitignore"), "/out\n").unwrap();
    assert_eq!(ensure_saved(&out).map(drop), Ok(()));
    git(&repo, &["add", "-f", "out/a.bin"]);
    assert!(ensure_saved(&out)
        .unwrap_err()
        .starts_with("Files in it belong"));
}

#[test]
fn says_which_tool_makes_it_again() {
    let (_dir, base) = temp();
    let cargo = |at: PathBuf| {
        write(at.join(".rustc_info.json"));
        write(at.join("CACHEDIR.TAG"));
        at
    };
    let one = cargo(base.join("one"));
    assert_eq!(made_by(&one, &caches::parts(&one, None)), Some("Cargo"));
    let many = base.join("many");
    cargo(many.join("a"));
    cargo(many.join("b"));
    assert_eq!(made_by(&many, &caches::parts(&many, None)), Some("Cargo"));
    write(many.join("notes.txt"));
    assert_eq!(made_by(&many, &caches::parts(&many, None)), None);
    assert_eq!(made_by(&base.join("empty"), &[]), None);
}

#[test]
fn each_folder_has_an_id_of_its_own() {
    let id = id_of(Path::new("/home/me/scratch"));
    assert!(id.starts_with("folder/") && id.len() == "folder/".len() + 12);
    assert_ne!(id, id_of(Path::new("/home/me/scratch2")));
}
