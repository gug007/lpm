use super::*;

fn date(file: &Path, seconds: u64) {
    let date = std::time::UNIX_EPOCH + std::time::Duration::from_secs(seconds);
    let file = std::fs::File::options().write(true).open(file).unwrap();
    file.set_modified(date).unwrap();
}

/// Its files have a date of their own: some disks give two written one after the
/// other the same.
fn folder(files: &[(&str, &str)]) -> tempfile::TempDir {
    static MADE: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(1_000_000_000);
    let seconds = MADE.fetch_add(10, std::sync::atomic::Ordering::Relaxed);
    let dir = tempfile::tempdir().unwrap();
    git_out(&dir.path().to_string_lossy(), &["init", "-q"]).unwrap();
    let ignored = ".env*\n*.log\n.DS_Store\nnode_modules\n/data/\nout\n/tmp/*\n";
    std::fs::write(dir.path().join(".gitignore"), ignored).unwrap();
    for (file, text) in files {
        let path = dir.path().join(file);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(&path, text).unwrap();
        date(&path, seconds);
    }
    dir
}

fn own(copy: &tempfile::TempDir, original: &tempfile::TempDir) -> Vec<String> {
    let at = |dir: &tempfile::TempDir| dir.path().to_string_lossy().into_owned();
    of_copy(&at(copy), &at(original), None).unwrap()
}

#[test]
fn a_file_that_was_renamed_counts_once_and_ignored_ones_do_not() {
    let said = "R  new.txt\0old.txt\0 M a.txt\0?? b/\0!! .env\0!! node_modules/\0";
    let status = Status {
        not_committed: 3,
        ignored: vec![".env".into(), "node_modules/".into()],
    };
    assert_eq!(Status::of(said), status);
    assert_eq!(Status::of(""), Status::default());
}

#[test]
fn only_the_ignored_files_that_differ_are_named() {
    let original = folder(&[
        (".env", "KEY=1"),
        (".env.local", "A=1"),
        ("api/.env", "B=1"),
    ]);
    let copy = folder(&[
        (".env", "KEY=1"),
        (".env.local", "A=2"),
        ("api/.env", "B=1 "),
        ("web/.env", "C=1"),
        ("dev.log", "x"),
        (".DS_Store", "x"),
        ("node_modules/pkg/index.js", "x"),
        ("notes.txt", "Git lists this one itself"),
    ]);
    assert_eq!(
        own(&copy, &original),
        [".env.local", "api/.env", "web/.env"]
    );
    assert_eq!(own(&original, &original), [] as [&str; 0]);
}

#[test]
fn files_longer_than_one_read_are_compared_to_the_end() {
    let long = "x".repeat(1 << 17);
    let original = folder(&[(".env", &format!("{long}1"))]);
    assert_eq!(
        own(&folder(&[(".env", &format!("{long}1"))]), &original),
        [] as [&str; 0]
    );
    assert_eq!(
        own(&folder(&[(".env", &format!("{long}2"))]), &original),
        [".env"]
    );
}

#[test]
fn an_ignored_folder_is_looked_through_unless_a_tool_fills_it() {
    let original = folder(&[("data/seed.csv", "1"), ("data/old.db", "a")]);
    let copy = folder(&[
        ("data/seed.csv", "1"),
        ("data/old.db", "b"),
        ("data/out/results.sqlite", "x"),
        ("data/node_modules/pkg/index.js", "x"),
        ("data/run.log", "x"),
        ("web/out/index.html", "x"),
        ("tmp/cache/a", "x"),
    ]);
    assert_eq!(
        own(&copy, &original),
        ["data/old.db", "data/out/results.sqlite"]
    );
    assert_eq!(own(&original, &original), [] as [&str; 0]);
}

#[test]
fn too_much_to_go_through_has_no_answer_unless_something_was_found() {
    let (original, copy) = (folder(&[]), folder(&[("data/a/notes.md", "x")]));
    let empty = copy.path().join("data/b");
    std::fs::create_dir(&empty).unwrap();
    for n in 0..=MOST_ENTRIES {
        std::fs::create_dir(empty.join(n.to_string())).unwrap();
    }
    let look = |ignored: &[&str]| {
        let ignored: Vec<String> = ignored.iter().map(|one| one.to_string()).collect();
        super::own(&ignored, copy.path(), original.path())
    };
    assert_eq!(look(&["data/b/"]), None);
    assert_eq!(
        look(&["data/a/", "data/b/"]),
        Some(vec!["data/a/notes.md".into()])
    );
    std::fs::write(copy.path().join(".env"), "A=1").unwrap();
    assert_eq!(look(&["data/b/", ".env"]), Some(vec![".env".into()]));
}

#[test]
fn a_file_of_the_same_length_is_read_only_when_its_date_differs() {
    let (original, copy) = (folder(&[(".env", "A=1")]), folder(&[(".env", "A=2")]));
    assert_eq!(own(&copy, &original), [".env"]);
    date(&original.path().join(".env"), 1);
    date(&copy.path().join(".env"), 1);
    assert_eq!(own(&copy, &original), [] as [&str; 0]);
}

#[cfg(unix)]
#[test]
fn a_link_to_a_folder_or_to_nothing_is_no_work() {
    let (original, copy) = (folder(&[]), folder(&[]));
    let link = |to: &str, name: &str| {
        std::os::unix::fs::symlink(to, copy.path().join(name)).unwrap();
    };
    link(&original.path().to_string_lossy(), "node_modules");
    link("/nowhere/at/all", ".env");
    assert_eq!(own(&copy, &original), [] as [&str; 0]);
}

#[test]
fn a_folder_without_a_repository_has_no_answer() {
    let dir = tempfile::tempdir().unwrap();
    let at = dir.path().to_string_lossy();
    assert_eq!(of_copy(&at, &at, None), None);
}
