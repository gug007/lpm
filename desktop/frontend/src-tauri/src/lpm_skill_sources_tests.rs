use super::*;

#[test]
fn a_lock_older_than_folder_hashes_reads_as_empty() {
    let old = r#"{"version":2,"skills":{"grilling":{"source":"a/b","sourceType":"github","skillFolderHash":"x"}}}"#;
    assert!(parse_lock(old).is_empty());
    let new = old.replace("\"version\":2", "\"version\":3");
    assert_eq!(parse_lock(&new)["grilling"].source, "a/b");
}

#[test]
fn a_skill_path_names_its_folder() {
    let entry = |path: &str| LockEntry {
        skill_path: Some(path.into()),
        ..LockEntry::default()
    };
    assert_eq!(
        entry("skills/grilling/SKILL.md").folder(),
        "skills/grilling"
    );
    assert_eq!(
        entry("skills\\grilling\\skill.md").folder(),
        "skills/grilling"
    );
    assert_eq!(entry("SKILL.md").folder(), "");
    assert_eq!(entry("skills/grilling/").folder(), "skills/grilling");
}

#[test]
fn only_a_github_repository_with_a_saved_hash_can_be_checked() {
    let entry = |source: &str, kind: &str, hash: &str| LockEntry {
        source: source.into(),
        source_type: kind.into(),
        skill_folder_hash: hash.into(),
        ..LockEntry::default()
    };
    assert!(entry("mattpocock/skills", "github", "abc").on_github());
    assert!(!entry("mattpocock/skills", "github", "").on_github());
    assert!(!entry("mintlify/bun.com", "mintlify", "abc").on_github());
    assert!(!entry("../../etc", "github", "abc").on_github());
    assert!(!entry("a/b/c", "github", "abc").on_github());
}

#[test]
fn a_folder_hash_comes_from_the_tree() {
    let tree = serde_json::json!({
        "sha": "top",
        "tree": [
            { "path": "skills", "type": "tree", "sha": "s" },
            { "path": "skills/grilling", "type": "tree", "sha": "g" },
            { "path": "skills/grilling/SKILL.md", "type": "blob", "sha": "f" }
        ]
    });
    assert_eq!(folder_hash(&tree, "skills/grilling").as_deref(), Some("g"));
    assert_eq!(folder_hash(&tree, "").as_deref(), Some("top"));
    assert_eq!(folder_hash(&tree, "skills/gone"), None);
}

#[cfg(unix)]
mod clones {
    use super::super::*;
    use crate::lpm_commands::CommandFs;
    use std::process::Command;

    fn git(dir: &Path, args: &[&str]) {
        let ok = Command::new("git")
            .args([
                "-c",
                "user.email=t@example.com",
                "-c",
                "user.name=t",
                "-c",
                "init.defaultBranch=main",
            ])
            .args(args)
            .current_dir(dir)
            .output()
            .unwrap()
            .status
            .success();
        assert!(ok, "git {args:?}");
    }

    fn commit(dir: &Path, rel: &str, text: &str) {
        let path = dir.join(rel);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(&path, text).unwrap();
        git(dir, &["add", "."]);
        git(dir, &["commit", "-q", "-m", rel]);
    }

    #[test]
    fn a_skill_linked_from_a_clone_counts_only_the_commits_that_touch_it() {
        let tmp = tempfile::tempdir().unwrap();
        let (upstream, clone) = (tmp.path().join("upstream"), tmp.path().join("code/skills"));
        std::fs::create_dir_all(&upstream).unwrap();
        git(&upstream, &["init", "-q"]);
        commit(
            &upstream,
            "skills/lpm-test-grill/SKILL.md",
            "---\nname: lpm-test-grill\ndescription: d\n---\n\nv1\n",
        );
        git(
            tmp.path(),
            &[
                "clone",
                "-q",
                upstream.to_str().unwrap(),
                clone.to_str().unwrap(),
            ],
        );

        let claude = tmp.path().join(".claude/skills");
        std::fs::create_dir_all(&claude).unwrap();
        std::os::unix::fs::symlink(
            clone.join("skills/lpm-test-grill"),
            claude.join("lpm-test-grill"),
        )
        .unwrap();
        let fs = LocalFs::new(
            tmp.path().join(".agents/skills"),
            claude,
            tmp.path().join(".lpm"),
        );
        let found = found(&fs, &fs.snapshot().unwrap());
        let Some(Found {
            origin: Origin::Git { top, rel },
            ..
        }) = found.iter().find(|f| f.name == "lpm-test-grill")
        else {
            panic!("no clone found: {found:?}");
        };
        assert_eq!(top, &std::fs::canonicalize(&clone).unwrap());
        assert_eq!(rel, "skills/lpm-test-grill");

        commit(&upstream, "README.md", "elsewhere\n");
        git(&clone, &["fetch", "-q"]);
        assert_eq!(commits_behind(top, rel), Ok(0));
        commit(
            &upstream,
            "skills/lpm-test-grill/SKILL.md",
            "---\nname: lpm-test-grill\ndescription: d\n---\n\nv2\n",
        );
        git(&clone, &["fetch", "-q"]);
        assert_eq!(commits_behind(top, rel), Ok(1));
    }
}
