use super::*;
use crate::lpm_commands::Layout;
use crate::peersync::{
    compute_plan_v2, converged_bases, item_key, legacy_view, skipped_skills, DigestMap,
};
use crate::syncstate::BaseState;
use tempfile::TempDir;

struct Place {
    dir: TempDir,
    skills: PathBuf,
    claude: PathBuf,
    layout: PathBuf,
}

fn place() -> Place {
    let dir = tempfile::tempdir().unwrap();
    let home = dir.path().to_path_buf();
    Place {
        skills: home.join(".agents/skills"),
        claude: home.join(".claude/skills"),
        layout: home.join(".lpm/skill-layout/global.json"),
        dir,
    }
}

fn store(p: &Place) -> LocalFs {
    LocalFs::new(
        p.skills.clone(),
        p.claude.clone(),
        p.dir.path().join(".lpm"),
    )
    .with_layout(p.layout.clone())
}

fn theirs(name: &str, body: &str) -> String {
    format!("---\nname: {name}\ndescription: d\nmetadata:\n  version: 1.4.2\n  requires:\n    bins:\n      - spark\n---\n\n{body}\n")
}

fn lpms(name: &str) -> String {
    format!("---\nname: {name}\ndescription: d\nmetadata:\n  lpm-created: \"true\"\n---\n\nbody\n")
}

fn write(root: &Path, rel: &str, content: &str) {
    let path = root.join(rel);
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, content).unwrap();
}

fn share(p: &Place, names: &[&str]) {
    crate::lpm_commands_layout::update(Some(&p.layout), &mut |layout: &mut Layout| {
        for name in names {
            layout.share(name, true);
        }
    })
    .unwrap();
}

fn listed(p: &Place) -> SharedSkills {
    let fs = store(p);
    sorted_out(&fs, &fs.snapshot().unwrap())
}

fn sent(p: &Place, name: &str) -> Vec<u8> {
    item_in(&store(p), name).unwrap().content.into_bytes()
}

#[test]
fn only_shared_skills_cross_and_every_other_name_is_held() {
    let p = place();
    write(&p.skills, "grilling/SKILL.md", &theirs("grilling", "ask"));
    write(&p.skills, "private/SKILL.md", &theirs("private", "mine"));
    write(&p.skills, "deploy/SKILL.md", &lpms("deploy"));
    share(&p, &["grilling"]);
    let list = listed(&p);
    assert_eq!(list.skills.keys().collect::<Vec<_>>(), ["grilling"]);
    assert_eq!(list.held, ["deploy", "private"]);
    assert!(list.links.is_empty());
}

#[test]
fn a_shared_skill_crosses_whole_and_keeps_its_metadata() {
    let (from, to) = (place(), place());
    write(
        &from.skills,
        "use-spark/SKILL.md",
        &theirs("use-spark", "build"),
    );
    write(&from.skills, "use-spark/scripts/run.sh", "spark build\n");
    share(&from, &["use-spark"]);
    share(&to, &["use-spark"]);

    let stored = apply_in(&store(&to), "use-spark", &sent(&from, "use-spark")).unwrap();

    assert_eq!(stored, listed(&from).skills["use-spark"].hash);
    assert_eq!(stored, listed(&to).skills["use-spark"].hash);
    assert_eq!(
        std::fs::read_to_string(to.skills.join("use-spark/SKILL.md")).unwrap(),
        theirs("use-spark", "build")
    );
    assert!(to.skills.join("use-spark/scripts/run.sh").is_file());
    assert!(
        std::fs::symlink_metadata(to.claude.join("use-spark")).is_ok(),
        "Claude finds it too"
    );
}

#[test]
fn an_update_lands_in_the_folder_the_skill_already_has() {
    let (from, to) = (place(), place());
    write(
        &from.claude,
        "grilling/SKILL.md",
        &theirs("grilling", "new"),
    );
    write(&to.claude, "grilling/SKILL.md", &theirs("grilling", "old"));
    share(&from, &["grilling"]);
    share(&to, &["grilling"]);
    apply_in(&store(&to), "grilling", &sent(&from, "grilling")).unwrap();
    assert!(std::fs::read_to_string(to.claude.join("grilling/SKILL.md"))
        .unwrap()
        .contains("new"));
    assert!(!to.skills.join("grilling").exists());
}

#[test]
fn an_lpm_skill_of_the_same_name_is_never_written_over() {
    let (from, to) = (place(), place());
    write(&from.skills, "deploy/SKILL.md", &theirs("deploy", "theirs"));
    share(&from, &["deploy"]);
    write(&to.skills, "deploy/SKILL.md", &lpms("deploy"));
    assert!(apply_in(&store(&to), "deploy", &sent(&from, "deploy")).is_err());
    assert_eq!(
        std::fs::read_to_string(to.skills.join("deploy/SKILL.md")).unwrap(),
        lpms("deploy")
    );
}

#[test]
fn a_folder_without_a_skill_file_is_refused() {
    let to = place();
    let json = br#"{"files":[{"path":"notes.txt","b64":"aGk="}]}"#;
    assert!(apply_in(&store(&to), "grilling", json).is_err());
    assert!(!to.skills.join("grilling").exists());
}

#[cfg(unix)]
#[test]
fn a_skill_linked_in_from_a_clone_is_sent_and_never_written() {
    let (from, to) = (place(), place());
    let clone = from.dir.path().join("code/skills/grilling");
    write(&clone, "SKILL.md", &theirs("grilling", "from the clone"));
    std::fs::create_dir_all(&from.claude).unwrap();
    std::os::unix::fs::symlink(&clone, from.claude.join("grilling")).unwrap();
    share(&from, &["grilling"]);

    let list = listed(&from);
    assert!(list.skills.contains_key("grilling"));
    assert_eq!(list.links, ["grilling"]);

    share(&to, &["grilling"]);
    apply_in(&store(&to), "grilling", &sent(&from, "grilling")).unwrap();
    assert!(std::fs::read_to_string(to.skills.join("grilling/SKILL.md"))
        .unwrap()
        .contains("from the clone"));
    assert!(!std::fs::symlink_metadata(to.skills.join("grilling"))
        .unwrap()
        .file_type()
        .is_symlink());

    write(
        &to.skills,
        "grilling/SKILL.md",
        &theirs("grilling", "edited elsewhere"),
    );
    assert!(apply_in(&store(&from), "grilling", &sent(&to, "grilling")).is_err());
    assert!(delete_in(&store(&from), "grilling").is_err());
    assert!(std::fs::read_to_string(clone.join("SKILL.md"))
        .unwrap()
        .contains("from the clone"));
}

#[test]
fn a_delete_removes_the_shared_copy_and_its_link() {
    let p = place();
    write(&p.skills, "grilling/SKILL.md", &theirs("grilling", "ask"));
    share(&p, &["grilling"]);
    store(&p).link_claude("grilling").unwrap();
    delete_in(&store(&p), "grilling").unwrap();
    assert!(!p.skills.join("grilling").exists());
    assert!(std::fs::symlink_metadata(p.claude.join("grilling")).is_err());
}

#[test]
fn a_delete_leaves_a_skill_that_isnt_shared_here() {
    let p = place();
    write(&p.skills, "grilling/SKILL.md", &theirs("grilling", "ask"));
    assert!(delete_in(&store(&p), "grilling").is_err());
    assert!(p.skills.join("grilling/SKILL.md").is_file());
}

#[test]
fn a_backup_holds_shared_copies_but_not_clones_or_private_skills() {
    let p = place();
    write(&p.skills, "grilling/SKILL.md", &theirs("grilling", "ask"));
    write(&p.skills, "private/SKILL.md", &theirs("private", "mine"));
    share(&p, &["grilling"]);
    let dst = p.dir.path().join("backup");
    back_up_from(&store(&p), &dst).unwrap();
    assert!(dst.join("grilling/SKILL.md").is_file());
    assert!(!dst.join("private").exists());
}

// ---- what a sync plans -------------------------------------------------------

fn digest(hash: &str, rev: u64, device: &str) -> ItemDigest {
    ItemDigest {
        hash: hash.into(),
        rev,
        device: device.into(),
        mtime: 1,
        ..Default::default()
    }
}

fn tombstone(rev: u64, device: &str) -> ItemDigest {
    ItemDigest {
        rev,
        device: device.into(),
        deleted: true,
        ..Default::default()
    }
}

fn side(skills: &[(&str, ItemDigest)]) -> SharedSkills {
    SharedSkills {
        skills: skills
            .iter()
            .map(|(n, d)| (n.to_string(), d.clone()))
            .collect(),
        ..Default::default()
    }
}

fn map(shared: Option<SharedSkills>) -> DigestMap {
    DigestMap {
        shared_skills: shared,
        ..Default::default()
    }
}

fn plan(local: SharedSkills, remote: SharedSkills) -> Vec<SyncItem> {
    compute_plan_v2(&map(Some(local)), &map(Some(remote)), &BTreeMap::new())
}

#[test]
fn a_newly_shared_skill_goes_to_the_other_computer() {
    let items = plan(side(&[("grilling", digest("a", 1, "A"))]), side(&[]));
    assert_eq!(items.len(), 1);
    assert_eq!(
        (
            items[0].kind.as_str(),
            items[0].name.as_str(),
            items[0].direction.as_str()
        ),
        (KIND, "grilling", "toRemote")
    );
}

#[test]
fn a_new_version_from_the_clone_goes_out_but_nothing_comes_back_to_it() {
    let base = BaseState {
        rev: 1,
        digest: "a".into(),
        deleted: false,
    };
    let bases = BTreeMap::from([(item_key(KIND, "grilling"), base)]);
    let mut clone = side(&[("grilling", digest("b", 2, "A"))]);
    clone.links.push("grilling".into());
    let copy = side(&[("grilling", digest("a", 1, "B"))]);
    let out = compute_plan_v2(&map(Some(clone.clone())), &map(Some(copy)), &bases);
    assert_eq!(out.len(), 1);
    assert_eq!(out[0].direction, "toRemote");

    let edited = side(&[("grilling", digest("c", 2, "B"))]);
    let mut behind = side(&[("grilling", digest("a", 1, "A"))]);
    behind.links.push("grilling".into());
    assert!(compute_plan_v2(&map(Some(behind)), &map(Some(edited)), &bases).is_empty());
}

#[test]
fn a_name_held_on_either_computer_stays_out_both_ways() {
    let mut holder = side(&[]);
    holder.held.push("grilling".into());
    assert!(plan(side(&[("grilling", digest("a", 1, "A"))]), holder.clone()).is_empty());
    assert!(plan(holder.clone(), side(&[("grilling", digest("a", 1, "A"))])).is_empty());
    assert!(plan(side(&[("grilling", tombstone(2, "A"))]), holder).is_empty());
}

#[test]
fn a_skill_removed_at_its_source_is_removed_everywhere() {
    let base = BaseState {
        rev: 1,
        digest: "a".into(),
        deleted: false,
    };
    let bases = BTreeMap::from([(item_key(KIND, "grilling"), base)]);
    let local = map(Some(side(&[("grilling", tombstone(2, "A"))])));
    let remote = map(Some(side(&[("grilling", digest("a", 1, "B"))])));
    let items = compute_plan_v2(&local, &remote, &bases);
    assert_eq!(items.len(), 1);
    assert!(items[0].deleted);
    assert_eq!(items[0].direction, "toRemote");
}

#[test]
fn an_older_peer_is_left_out_of_it_entirely() {
    let local = map(Some(side(&[("grilling", digest("a", 1, "A"))])));
    let older: DigestMap =
        serde_json::from_str(r#"{"projects":{},"globals":{},"templates":{}}"#).unwrap();
    assert!(older.shared_skills.is_none());
    assert!(compute_plan_v2(&local, &older, &BTreeMap::new()).is_empty());
    assert!(legacy_view(local).shared_skills.is_none());
}

#[test]
fn equal_copies_record_what_both_computers_agreed_on() {
    let local = map(Some(side(&[("grilling", digest("a", 3, "A"))])));
    let remote = map(Some(side(&[("grilling", digest("a", 3, "A"))])));
    let bases = converged_bases(&local, &remote);
    assert_eq!(bases.len(), 1);
    assert_eq!(bases[0].0, item_key(KIND, "grilling"));
}

#[test]
fn a_shared_skill_stopped_by_the_other_computer_is_named() {
    let mut holder = side(&[]);
    holder.held.push("grilling".into());
    let live = side(&[("grilling", digest("a", 1, "A"))]);
    assert_eq!(
        skipped_skills(&map(Some(live)), &map(Some(holder))),
        ["grilling"]
    );
}
