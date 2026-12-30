use super::*;
use crate::agent_caps::CODEX_OPT_OUT;
use crate::lpm_commands::{list_stores, LocalFs, LpmCommand};
use std::path::PathBuf;

struct List {
    _dir: tempfile::TempDir,
    skills: PathBuf,
    stores: Stores,
}

fn store_at(root: PathBuf) -> Box<LocalFs> {
    let store = LocalFs::new(
        root.join(".agents/skills"),
        root.join(".claude/skills"),
        root.join(".lpm"),
    );
    Box::new(store.with_layout(root.join("layout.json")))
}

fn list() -> List {
    let dir = tempfile::tempdir().unwrap();
    let project = dir.path().join("project");
    List {
        skills: project.join(".agents/skills"),
        stores: Stores {
            global: store_at(dir.path().join("global")),
            project: Some(store_at(project)),
        },
        _dir: dir,
    }
}

impl List {
    fn save(&self, name: &str, agents_can_use: Option<bool>, previous: Option<&str>) {
        self.save_in(Scope::Project, name, agents_can_use, previous);
    }

    fn save_in(&self, scope: Scope, name: &str, can: Option<bool>, previous: Option<&str>) {
        let input = CommandInput {
            scope,
            folder: None,
            name: name.to_string(),
            description: "Fix a ticket".into(),
            body: "Fix it.".into(),
            keep_out_of_git: None,
            agents_can_use: can,
        };
        let previous = previous.map(|name| CommandRef {
            scope: Scope::Project,
            folder: None,
            name: name.to_string(),
        });
        save(&self.stores, input, previous).unwrap();
    }

    fn skill(&self, name: &str) -> String {
        std::fs::read_to_string(self.skills.join(name).join("SKILL.md")).unwrap()
    }

    fn codex(&self, name: &str) -> PathBuf {
        self.skills.join(name).join("agents/openai.yaml")
    }

    fn listed(&self, name: &str) -> LpmCommand {
        let lists = list_stores(&self.stores).unwrap();
        let project = lists.project.unwrap().commands.into_iter();
        project
            .chain(lists.global.commands)
            .find(|c| c.name == name)
            .unwrap()
    }
}

const MANUAL: &str = "disable-model-invocation: true";

#[test]
fn a_new_skill_waits_for_its_name() {
    let l = list();
    l.save("fix", Some(false), None);
    l.save("older", None, None);
    for name in ["fix", "older"] {
        assert!(l.skill(name).contains(MANUAL));
        assert_eq!(
            std::fs::read_to_string(l.codex(name)).unwrap(),
            CODEX_OPT_OUT
        );
        assert!(!l.listed(name).agents_can_use);
    }
}

#[test]
fn turning_it_on_lifts_both_opt_outs_and_off_writes_them_back() {
    let l = list();
    l.save("fix", Some(false), None);
    let (skill, codex) = (
        l.skill("fix"),
        std::fs::read_to_string(l.codex("fix")).unwrap(),
    );

    l.save("fix", Some(true), Some("fix"));
    assert!(!l.skill("fix").contains("disable-model-invocation"));
    assert!(!l.codex("fix").exists());
    assert!(l.listed("fix").agents_can_use);

    l.save("fix", Some(false), Some("fix"));
    assert_eq!(l.skill("fix"), skill);
    assert_eq!(std::fs::read_to_string(l.codex("fix")).unwrap(), codex);
    assert!(!l.listed("fix").agents_can_use);
}

#[test]
fn a_new_skill_can_start_with_it_on() {
    let l = list();
    l.save("fix", Some(true), None);
    assert!(!l.skill("fix").contains("disable-model-invocation"));
    assert!(!l.codex("fix").exists());
}

#[test]
fn what_else_codexs_file_holds_stays() {
    let l = list();
    l.save("fix", Some(false), None);
    let file = l.codex("fix");
    std::fs::write(
        &file,
        "interface:\n  display_name: Fix\npolicy:\n  allow_implicit_invocation: false\n",
    )
    .unwrap();
    l.save("fix", Some(true), Some("fix"));
    let kept = std::fs::read_to_string(&file).unwrap();
    assert!(kept.contains("display_name: Fix"), "{kept}");
    assert!(!kept.contains("allow_implicit_invocation: false"), "{kept}");
}

#[test]
fn an_edit_that_doesnt_say_leaves_it_alone() {
    let l = list();
    l.save("fix", Some(true), None);
    l.save("mend", None, Some("fix"));
    assert!(l.listed("mend").agents_can_use);
    assert!(!l.codex("mend").exists());
}

#[test]
fn moving_to_the_other_list_keeps_it() {
    let l = list();
    l.save("fix", Some(true), None);
    l.save_in(Scope::Global, "fix", None, Some("fix"));
    assert!(l.listed("fix").agents_can_use);
}
