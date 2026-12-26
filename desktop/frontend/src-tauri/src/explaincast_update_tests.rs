use super::*;
use serde_json::json;
use std::path::PathBuf;
use std::time::UNIX_EPOCH;

const COMMITTED: u64 = 1_798_278_466;

fn put(dir: &Path, files: &[(&str, &str)], at: Duration) {
    for (path, text) in files {
        let path = dir.join(path);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(&path, text).unwrap();
        let file = std::fs::File::options().write(true).open(&path).unwrap();
        file.set_modified(UNIX_EPOCH + at).unwrap();
    }
}

fn downloaded(dir: &Path, files: &[(&str, &str)]) {
    put(dir, files, Duration::from_secs(COMMITTED));
}

fn listed(files: &[(&str, &str)]) -> Value {
    let entries: Vec<Value> = files
        .iter()
        .map(|(path, text)| {
            json!({ "type": "blob", "path": format!("{FOLDER}{path}"), "sha": blob_hash(text.as_bytes()) })
        })
        .chain([json!({ "type": "blob", "path": "README.md", "sha": "other" })])
        .collect();
    json!({ "truncated": false, "tree": entries })
}

const OLD: &[(&str, &str)] = &[("SKILL.md", "one"), ("scripts/new.js", "old")];
const NEW: &[(&str, &str)] = &[
    ("SKILL.md", "one"),
    ("scripts/new.js", "new"),
    ("scripts/lib/progress.js", "added"),
];

fn home() -> (tempfile::TempDir, PathBuf) {
    let home = tempfile::tempdir().unwrap();
    let copy = home.path().join("skills").join("explaincast");
    downloaded(&copy, OLD);
    (home, copy)
}

#[test]
fn a_copy_as_it_was_downloaded_is_lpms_to_replace() {
    let (_home, copy) = home();
    assert!(is_untouched(&copy));
    std::fs::write(copy.join(".DS_Store"), "Finder").unwrap();
    assert!(is_untouched(&copy), "Finder's own file isn't an edit");
}

#[test]
fn an_edited_copy_is_left_alone() {
    let (_home, copy) = home();
    put(
        &copy,
        &[("scripts/new.js", "mine")],
        Duration::from_secs(COMMITTED + 60),
    );
    assert!(!is_untouched(&copy));
}

#[test]
fn a_copy_that_came_another_way_is_left_alone() {
    let home = tempfile::tempdir().unwrap();
    let copied = home.path().join("copied");
    put(&copied, OLD, Duration::from_millis(COMMITTED * 1000 + 250));
    assert!(!is_untouched(&copied));
    let clone = home.path().join("clone");
    downloaded(&clone, OLD);
    let linked = home.path().join("linked");
    std::os::unix::fs::symlink(&clone, &linked).unwrap();
    assert!(!is_untouched(&linked));
    assert!(!is_untouched(&home.path().join("missing")));
}

#[test]
fn a_file_has_the_name_git_gives_it() {
    assert_eq!(
        blob_hash(b"hello\n"),
        "ce013625030ba8dba906f756967f9e9ca394464a"
    );
}

#[test]
fn a_copy_is_behind_when_a_listed_file_differs_or_is_missing() {
    let (_home, copy) = home();
    assert_eq!(is_behind(&copy, &listed(OLD)), Ok(false));
    assert_eq!(is_behind(&copy, &listed(NEW)), Ok(true));
    assert_eq!(is_behind(&copy, &listed(&NEW[..1])), Ok(false));
}

#[test]
fn a_list_that_is_not_whole_says_nothing_about_the_copy() {
    let (_home, copy) = home();
    let mut cut = listed(NEW);
    cut["truncated"] = json!(true);
    assert!(is_behind(&copy, &cut).is_err());
    assert!(is_behind(&copy, &json!({ "tree": [] })).is_err());
}

#[test]
fn a_newer_version_takes_the_copys_place_whole() {
    let (home, copy) = home();
    downloaded(&copy, &[("scripts/gone.js", "removed since")]);
    replace(&copy, &listed(NEW), |to| {
        downloaded(to, NEW);
        Ok(())
    })
    .unwrap();
    assert_eq!(is_behind(&copy, &listed(NEW)), Ok(false));
    assert!(is_untouched(&copy));
    assert!(!copy.join("scripts/gone.js").exists());
    let left: Vec<_> = std::fs::read_dir(home.path()).unwrap().collect();
    assert_eq!(left.len(), 1, "only the skills folder is left");
}

#[test]
fn a_download_that_failed_or_came_out_wrong_changes_nothing() {
    let (_home, copy) = home();
    let failed = replace(&copy, &listed(NEW), |_| Err("offline".into()));
    assert_eq!(failed, Err("offline".into()));
    let wrong = replace(&copy, &listed(NEW), |to| {
        downloaded(to, &NEW[..2]);
        Ok(())
    });
    assert!(wrong.is_err());
    assert_eq!(is_behind(&copy, &listed(OLD)), Ok(false));
}

#[test]
fn a_copy_edited_during_the_download_is_kept() {
    let (_home, copy) = home();
    let edited = replace(&copy, &listed(NEW), |to| {
        downloaded(to, NEW);
        std::fs::write(copy.join("SKILL.md"), "mine").unwrap();
        Ok(())
    });
    assert!(edited.is_err());
    assert_eq!(
        std::fs::read_to_string(copy.join("SKILL.md")).unwrap(),
        "mine"
    );
}
