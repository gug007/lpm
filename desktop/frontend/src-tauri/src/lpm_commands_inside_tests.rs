use super::*;
use crate::lpm_commands::{current, project_store, CommandFs, Snapshot};
use std::os::unix::fs::symlink;
use std::path::PathBuf;

struct Repo {
    dir: tempfile::TempDir,
    root: PathBuf,
    outside: PathBuf,
}

/// A project holding an old list: `pr.md`, and `walk/walk.md` with a file beside it.
fn repo() -> Repo {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().join("project");
    let outside = dir.path().join("home");
    std::fs::create_dir_all(root.join(".lpm/commands/walk")).unwrap();
    std::fs::create_dir_all(&outside).unwrap();
    std::fs::write(root.join(".lpm/commands/pr.md"), "Review.\n").unwrap();
    std::fs::write(root.join(".lpm/commands/walk/walk.md"), "Walk.\n").unwrap();
    std::fs::write(root.join(".lpm/commands/walk/guide.txt"), "Guide.\n").unwrap();
    Repo { dir, root, outside }
}

impl Repo {
    fn plant(&self, at: &str, target: &Path) {
        let link = self.root.join(at);
        std::fs::create_dir_all(link.parent().unwrap()).unwrap();
        symlink(target, link).unwrap();
    }

    fn read(&self) -> Snapshot {
        let layout = self.dir.path().join("layout.json");
        current(&project_store(&self.root).with_layout(layout)).unwrap()
    }

    fn names(&self) -> Vec<String> {
        let mut names: Vec<_> = self.read().files.into_iter().map(|f| f.name).collect();
        names.sort();
        names
    }

    fn written_outside(&self) -> Vec<PathBuf> {
        std::fs::read_dir(&self.outside)
            .unwrap()
            .map(|e| e.unwrap().path())
            .collect()
    }
}

#[test]
fn an_ordinary_project_still_has_its_old_list_moved() {
    let r = repo();
    assert_eq!(r.names(), ["pr", "walk"]);
    assert!(r.root.join(".agents/skills/walk/guide.txt").is_file());
    assert!(r.root.join(".claude/skills/pr/SKILL.md").is_file());
    assert!(!r.read().legacy);
}

#[test]
fn links_to_nothing_are_not_written_through() {
    let r = repo();
    let target = r.outside.join(".zshenv");
    r.plant(".agents/skills/pr/SKILL.md", &target);
    r.plant(".agents/skills/walk/guide.txt", &target);
    assert_eq!(r.names(), ["pr-2", "walk-2"]);
    assert_eq!(r.written_outside(), Vec::<PathBuf>::new());
}

#[test]
fn a_skills_folder_linked_out_of_the_project_stops_the_move() {
    for at in [".agents", ".agents/skills", ".claude", ".claude/skills"] {
        let r = repo();
        r.plant(at, &r.outside);
        assert!(r.read().legacy, "{at}: the old list waits where it is");
        assert_eq!(r.written_outside(), Vec::<PathBuf>::new(), "{at}");
    }
}

#[test]
fn one_linked_inside_the_project_is_fine() {
    let r = repo();
    std::fs::create_dir_all(r.root.join(".claude/skills")).unwrap();
    r.plant(".agents/skills", Path::new("../.claude/skills"));
    assert_eq!(r.names(), ["pr", "walk"]);
}

#[test]
fn the_mark_of_a_finished_move_is_not_written_through() {
    let r = repo();
    r.plant(".lpm/commands/.migrated", &r.outside.join("made"));
    assert!(r.read().legacy);
    assert_eq!(r.written_outside(), Vec::<PathBuf>::new());
}

#[test]
fn files_beside_a_linked_folder_are_not_brought_in() {
    let r = repo();
    std::fs::write(r.outside.join("notes.md"), "Notes.\n").unwrap();
    std::fs::write(r.outside.join("id_key"), "secret").unwrap();
    r.plant(".lpm/commands/far", &r.outside);
    r.read();
    assert!(!r.root.join(".agents/skills/notes/id_key").exists());
}

#[test]
fn copying_leaves_a_link_to_nothing_alone() {
    let r = repo();
    let target = r.outside.join("made");
    r.plant("copy", &target);
    let from = r.root.join(".lpm/commands/pr.md");
    crate::lpm_commands::copy_tree(&from, &r.root.join("copy")).unwrap();
    assert!(!target.exists());
}

fn on_host(root: &Path) -> Result<Vec<String>, String> {
    let out = std::process::Command::new("bash")
        .arg("-c")
        .arg(remote_script(&root.to_string_lossy()))
        .output()
        .unwrap();
    if out.status.success() {
        let mut names = parse_names(&out.stdout);
        names.sort();
        return Ok(names);
    }
    Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
}

#[test]
fn a_host_is_asked_the_same() {
    let r = repo();
    assert_eq!(on_host(&r.root), Ok(vec![]));

    r.plant(".agents/skills/Pr/SKILL.md", &r.outside.join(".zshenv"));
    r.plant(".agents/skills/gone", &r.outside.join("nothing"));
    r.plant(
        ".claude/skills/ours",
        Path::new("../../.agents/skills/ours"),
    );
    std::fs::create_dir_all(r.root.join(".claude/skills/solo")).unwrap();
    assert_eq!(on_host(&r.root).unwrap(), ["gone", "pr", "solo"]);
    let mut here = project_store(&r.root).held_names().unwrap();
    here.sort();
    assert_eq!(here, ["gone", "pr", "solo"]);

    for at in [
        ".lpm/commands/.migrated",
        ".lpm/commands/.migrated.lpmtmp",
        ".agents",
        ".claude/skills",
    ] {
        let r = repo();
        r.plant(at, &r.outside);
        let refused = on_host(&r.root).unwrap_err();
        assert!(
            refused.contains("leads out of the project"),
            "{at}: {refused}"
        );
    }
}
