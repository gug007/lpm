use super::*;
use crate::lpm_commands_ops as ops;
use std::path::PathBuf;

struct Global {
    dir: tempfile::TempDir,
    skills: PathBuf,
    claude: PathBuf,
    stores: Stores,
}

fn global() -> Global {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().to_path_buf();
    let (skills, claude) = (root.join(".agents/skills"), root.join(".claude/skills"));
    let store = LocalFs::new(skills.clone(), claude.clone(), root.join(".lpm"))
        .with_layout(root.join("layout.json"));
    Global {
        dir,
        skills,
        claude,
        stores: Stores {
            global: Box::new(store),
            project: None,
        },
    }
}

fn theirs(root: &std::path::Path, name: &str) {
    let dir = root.join(name);
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(
        dir.join("SKILL.md"),
        format!("---\nname: {name}\ndescription: Theirs\n---\n\nTheirs.\n"),
    )
    .unwrap();
}

fn other<'a>(list: &'a LpmCommands, name: &str) -> &'a OtherSkill {
    list.global.others.iter().find(|o| o.name == name).unwrap()
}

#[test]
fn a_shared_skill_stays_shared_when_its_folder_is_replaced() {
    let g = global();
    theirs(&g.skills, "grilling");
    ops::share(&g.stores, "grilling", true).unwrap();
    assert!(other(&list_stores(&g.stores).unwrap(), "grilling").shared);

    std::fs::remove_dir_all(g.skills.join("grilling")).unwrap();
    theirs(&g.skills, "grilling");
    assert!(other(&list_stores(&g.stores).unwrap(), "grilling").shared);

    ops::share(&g.stores, "grilling", false).unwrap();
    assert!(!other(&list_stores(&g.stores).unwrap(), "grilling").shared);
}

#[test]
fn only_a_skill_in_the_list_can_be_shared() {
    let g = global();
    assert!(ops::share(&g.stores, "gone", true).is_err());
}

#[test]
fn converting_a_shared_skill_ends_its_sharing() {
    let g = global();
    theirs(&g.skills, "grilling");
    ops::share(&g.stores, "grilling", true).unwrap();
    ops::convert(&g.stores, Scope::Global, "grilling", true).unwrap();
    ops::convert(&g.stores, Scope::Global, "grilling", false).unwrap();
    assert!(!other(&list_stores(&g.stores).unwrap(), "grilling").shared);
}

#[cfg(unix)]
#[test]
fn a_skill_linked_in_from_a_clone_says_so() {
    let g = global();
    let clone = g.dir.path().join("code/skills");
    theirs(&clone, "grilling");
    theirs(&g.skills, "lint");
    std::fs::create_dir_all(&g.claude).unwrap();
    std::os::unix::fs::symlink(clone.join("grilling"), g.claude.join("grilling")).unwrap();
    let list = list_stores(&g.stores).unwrap();
    assert!(other(&list, "grilling").linked);
    assert!(!other(&list, "lint").linked);
}
