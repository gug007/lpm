use super::*;
use std::cell::RefCell;
use std::path::PathBuf;

struct Setup {
    _dir: tempfile::TempDir,
    root: PathBuf,
    target: PathBuf,
}

impl Setup {
    fn new() -> Self {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("copy");
        let target = dir.path().join("web/.claude/skills/publish");
        write(&target.join("SKILL.md"), "Publish it.\n");
        write(&target.join("music/bed.mp3"), "beat");
        Self {
            _dir: dir,
            root,
            target,
        }
    }

    fn place(&self, dir: &str) -> PathBuf {
        self.root.join(dir).join("publish")
    }

    fn clear(&self) -> Vec<PathBuf> {
        let trashed = RefCell::new(Vec::new());
        clear(&self.root, &self.target, "publish", &|path: &Path| {
            trashed.borrow_mut().push(path.to_path_buf());
            std::fs::remove_dir_all(path).map_err(|e| e.to_string())
        });
        trashed.into_inner()
    }
}

fn write(path: &Path, text: &str) {
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, text).unwrap();
}

#[test]
fn files_the_original_holds_as_they_are_go() {
    let setup = Setup::new();
    for dir in [SHARED_ROOT, CLAUDE_ROOT] {
        write(&setup.place(dir).join("music/bed.mp3"), "beat");
    }
    assert!(setup.clear().is_empty());
    for dir in [SHARED_ROOT, CLAUDE_ROOT] {
        assert!(
            std::fs::symlink_metadata(setup.place(dir)).is_err(),
            "{dir}"
        );
    }
    assert!(setup.target.join("music/bed.mp3").is_file());
}

#[test]
fn an_empty_folder_goes() {
    let setup = Setup::new();
    std::fs::create_dir_all(setup.place(CLAUDE_ROOT).join("music")).unwrap();
    assert!(setup.clear().is_empty());
    assert!(std::fs::symlink_metadata(setup.place(CLAUDE_ROOT)).is_err());
}

#[test]
fn a_file_the_original_lacks_or_says_otherwise_sends_the_folder_to_the_trash() {
    for (file, text) in [("music/bed.mp3", "another beat"), ("pass.log", "stats")] {
        let setup = Setup::new();
        write(&setup.place(CLAUDE_ROOT).join(file), text);
        assert_eq!(setup.clear(), [setup.place(CLAUDE_ROOT)], "{file}");
    }
}

#[test]
fn a_skill_or_a_link_is_left_alone() {
    let setup = Setup::new();
    write(&setup.place(SHARED_ROOT).join("SKILL.md"), "Mine.\n");
    std::fs::create_dir_all(setup.root.join(CLAUDE_ROOT)).unwrap();
    crate::lpm_commands::link_dir(&setup.target, &setup.place(CLAUDE_ROOT)).unwrap();
    assert!(setup.clear().is_empty());
    assert!(setup.place(SHARED_ROOT).join("SKILL.md").is_file());
    assert!(setup.place(CLAUDE_ROOT).join("SKILL.md").is_file());
}
