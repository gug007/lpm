use super::*;
use serde_json::json;
use std::process::Command;

fn map(files: &[(&str, &str)]) -> BTreeMap<String, String> {
    files
        .iter()
        .map(|(rel, sha)| (rel.to_string(), sha.to_string()))
        .collect()
}

#[test]
fn a_tree_gives_the_files_of_one_folder_only() {
    let tree = json!({"tree": [
        {"type": "tree", "path": "skills/find", "sha": "t"},
        {"type": "blob", "path": "skills/find/SKILL.md", "sha": "a"},
        {"type": "blob", "path": "skills/find/references/sites.md", "sha": "b"},
        {"type": "blob", "path": "skills/finder/SKILL.md", "sha": "c"},
        {"type": "blob", "path": "README.md", "sha": "d"},
    ]});
    assert_eq!(
        files_in(&tree, "skills/find"),
        map(&[("SKILL.md", "a"), ("references/sites.md", "b")])
    );
    assert_eq!(files_in(&tree, "").len(), 4);
}

#[test]
fn changed_new_and_removed_files_are_named_and_skill_md_is_not() {
    let before = map(&[
        ("SKILL.md", "1"),
        ("a.md", "1"),
        ("gone.md", "1"),
        ("same.md", "1"),
    ]);
    let now = map(&[
        ("SKILL.md", "2"),
        ("a.md", "2"),
        ("new.sh", "1"),
        ("same.md", "1"),
    ]);
    assert_eq!(differing(&before, &now), ["a.md", "gone.md", "new.sh"]);
}

#[test]
fn files_here_hash_the_way_git_does() {
    let dir = tempfile::tempdir().unwrap();
    std::fs::write(dir.path().join("a.md"), "hello\n").unwrap();
    let like = map(&[("a.md", "x"), ("missing.md", "x"), ("../out.md", "x")]);
    assert_eq!(
        files_on_disk(dir.path(), &like),
        map(&[("a.md", "ce013625030ba8dba906f756967f9e9ca394464a")])
    );
}

fn entry(git_ref: Option<&str>, path: &str) -> LockEntry {
    LockEntry {
        source: "acme/agent-skills".into(),
        source_type: "github".into(),
        git_ref: git_ref.map(str::to_string),
        skill_path: Some(path.into()),
        skill_folder_hash: "abc".into(),
    }
}

#[test]
fn the_page_is_the_skills_folder_or_its_repository() {
    let nested = entry(None, "skills/find docs/SKILL.md");
    assert_eq!(
        github_page(&nested, true).unwrap(),
        "https://github.com/acme/agent-skills/tree/HEAD/skills/find%20docs"
    );
    assert_eq!(
        github_page(&nested, false).unwrap(),
        "https://github.com/acme/agent-skills"
    );
    assert_eq!(
        github_page(&entry(Some("feat/x"), "SKILL.md"), true).unwrap(),
        "https://github.com/acme/agent-skills/tree/feat/x"
    );
}

#[test]
fn a_source_that_isnt_github_says_so_and_keeps_the_installed_text() {
    let dir = tempfile::tempdir().unwrap();
    std::fs::write(dir.path().join(SKILL_FILE), "Here.\r\n").unwrap();
    let elsewhere = LockEntry {
        source_type: "gitlab".into(),
        ..entry(None, "SKILL.md")
    };
    let out = from_github(&elsewhere, dir.path());
    assert_eq!((out.installed.as_str(), out.latest), ("Here.\n", None));
    assert!(out.problem.unwrap().contains("GitHub"));
}

fn git(dir: &Path, args: &[&str]) {
    let ok = Command::new("git")
        .args(["-c", "user.email=t@example.com", "-c", "user.name=t"])
        .args(["-c", "init.defaultBranch=main", "-c", "core.autocrlf=false"])
        .args(args)
        .current_dir(dir)
        .output()
        .unwrap()
        .status
        .success();
    assert!(ok, "git {args:?}");
}

fn commit(dir: &Path, files: &[(&str, &str)]) {
    for (rel, text) in files {
        let path = dir.join(rel);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(&path, text).unwrap();
    }
    git(dir, &["add", "."]);
    git(dir, &["commit", "-q", "-m", "change"]);
}

#[test]
fn a_clone_shows_what_its_remote_has_and_stays_as_it_is() {
    let tmp = tempfile::tempdir().unwrap();
    let (upstream, clone) = (tmp.path().join("upstream"), tmp.path().join("clone"));
    std::fs::create_dir_all(&upstream).unwrap();
    git(&upstream, &["init", "-q"]);
    commit(
        &upstream,
        &[
            ("skills/grill/SKILL.md", "v1\n"),
            ("skills/grill/a.md", "1\n"),
        ],
    );
    git(tmp.path(), &["clone", "-q", "upstream", "clone"]);
    commit(
        &upstream,
        &[
            ("skills/grill/SKILL.md", "v2\n"),
            ("skills/grill/refs/é.md", "new\n"),
            ("skills/other/SKILL.md", "other\n"),
        ],
    );
    let top = clone.to_string_lossy().into_owned();
    git(&clone, &["fetch", "-q"]);

    let out = from_clone(&top, "skills/grill", true);
    assert_eq!(out.installed, "v1\n");
    assert_eq!(out.latest.as_deref(), Some("v2\n"));
    assert_eq!(out.others, ["refs/é.md"]);
    assert_eq!((out.problem, out.url), (None, None));
    assert_eq!(installed_in(&clone.join("skills/grill")), "v1\n");

    let offline = from_clone(&top, "skills/grill", false);
    assert_eq!(offline.latest.as_deref(), Some("v2\n"));
    assert!(offline.problem.unwrap().contains("couldn't be reached"));

    git(
        &clone,
        &[
            "remote",
            "set-url",
            "origin",
            "git@github.com:acme/skills.git",
        ],
    );
    assert_eq!(
        from_clone(&top, "skills/grill", true).url.as_deref(),
        Some("https://github.com/acme/skills/tree/main/skills/grill")
    );
    assert_eq!(
        from_clone(&top, "skills/gone", true).url.as_deref(),
        Some("https://github.com/acme/skills")
    );
}

#[test]
fn a_clone_with_no_upstream_says_so() {
    let tmp = tempfile::tempdir().unwrap();
    git(tmp.path(), &["init", "-q"]);
    commit(tmp.path(), &[("SKILL.md", "v1\n")]);
    let out = from_clone(&tmp.path().to_string_lossy(), "", true);
    assert_eq!(out.latest, None);
    assert!(out.problem.unwrap().contains("no upstream"));
}

#[test]
fn the_phone_gets_the_changed_lines_instead_of_both_texts() {
    let read = |latest: Option<&str>| {
        for_phone(&SkillChanges {
            installed: "# Find\nOne step.\n".into(),
            latest: latest.map(str::to_string),
            others: vec!["run.sh".into()],
            ..SkillChanges::default()
        })
        .unwrap()
    };
    let changed = read(Some("# Find\nTwo steps.\n"));
    let diff = changed["diff"].as_str().unwrap();
    assert!(
        diff.contains("@@") && diff.contains("\n-One step.\n+Two steps.\n"),
        "{diff}"
    );
    assert_eq!(changed["others"], serde_json::json!(["run.sh"]));
    assert!(changed.get("installed").is_none());
    assert_eq!(read(Some("# Find\nOne step.\n"))["diff"], "");
    assert!(read(None)["diff"].is_null());
}
