use super::*;
use crate::todos_model::{add_missing, new_todo, TodoStatus};
use std::time::{Duration, SystemTime};

const ALL: Extras = Extras {
    folders: true,
    rewrites: true,
    todos: true,
    memory: true,
};

struct Dirs {
    _tmp: tempfile::TempDir,
    old: PathBuf,
    archive: PathBuf,
    new: PathBuf,
}

fn dirs() -> Dirs {
    let tmp = tempfile::tempdir().unwrap();
    let base = std::fs::canonicalize(tmp.path()).unwrap();
    let (old, archive, new) = (
        base.join("old"),
        base.join("archive"),
        base.join("the new one"),
    );
    for dir in [&old, &archive, &new] {
        std::fs::create_dir_all(dir).unwrap();
    }
    Dirs {
        _tmp: tmp,
        old,
        archive,
        new,
    }
}

fn put(path: &Path, body: impl AsRef<[u8]>) {
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, body).unwrap();
}

fn put_json(path: &Path, value: &impl Serialize) {
    put(path, serde_json::to_vec(value).unwrap());
}

fn export(d: &Dirs, extras: Extras) {
    let path = d.archive.with_extension("tar.gz");
    let gz = flate2::write::GzEncoder::new(
        std::fs::File::create(&path).unwrap(),
        flate2::Compression::default(),
    );
    let mut tw = tar::Builder::new(gz);
    append(&mut tw, &d.old, extras).unwrap();
    tw.into_inner().unwrap().finish().unwrap();
    crate::transfer::extract_tar_gz(&path, &d.archive).unwrap();
}

fn fill(d: &Dirs) {
    put_json(
        &d.old.join(FOLDERS),
        &json!({ "groups": [{ "id": "g1", "name": "Work", "members": ["shop", "docs"] }] }),
    );
    put_json(
        &d.old.join(REWRITES),
        &json!({ "actions": [{ "id": "short", "label": "Shorter" }] }),
    );
    put(&d.old.join("memory/shop/auth.md"), "# Auth");
    put(&d.old.join("memory/shop/.DS_Store"), "x");
    put_json(
        &d.old.join(TODOS),
        &[new_todo("t1".into(), "shop", "Fix login", 5).unwrap()],
    );
}

fn names(archive: &Path) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(archive)
        .unwrap()
        .map(|e| e.unwrap().file_name().into_string().unwrap())
        .collect();
    names.sort();
    names
}

#[test]
fn only_what_is_ticked_leaves() {
    let d = dirs();
    fill(&d);
    export(&d, Extras::default());
    assert!(names(&d.archive).is_empty());
    let d = dirs();
    fill(&d);
    let folders_and_rewrites = Extras {
        folders: true,
        rewrites: true,
        ..Default::default()
    };
    export(&d, folders_and_rewrites);
    assert_eq!(names(&d.archive), [REWRITES, FOLDERS]);
}

#[test]
fn a_computer_with_none_gets_everything() {
    let d = dirs();
    fill(&d);
    export(&d, ALL);
    let plan = Plan::read(&d.archive, &d.new);
    let added = |kind, count, names: &[&str]| Added {
        kind,
        count,
        names: names.iter().map(|n| n.to_string()).collect(),
    };
    assert_eq!(
        plan.added(),
        [
            added("folders", 1, &["Work"]),
            added("rewrites", 1, &["Shorter"]),
            added("todos", 1, &[]),
            added("memory", 1, &["shop"]),
        ]
    );
    assert_eq!(
        plan.added_words().map(Option::unwrap),
        [
            "1 sidebar folder",
            "1 Refine with AI rewrite",
            "1 to-do",
            "1 agent memory session"
        ]
    );
    assert!(plan.kept_words().is_empty());
}

#[test]
fn what_is_here_already_stays_and_is_counted_as_kept() {
    let d = dirs();
    fill(&d);
    put_json(
        &d.new.join(FOLDERS),
        &json!({ "groups": [{ "id": "mine", "name": "work ", "members": [] }] }),
    );
    put_json(
        &d.new.join(REWRITES),
        &json!({ "actions": [{ "id": "short", "label": "My own" }] }),
    );
    put(&d.new.join("memory/shop/auth.md"), "# Mine");
    put_json(
        &d.new.join(TODOS),
        &[new_todo("t1".into(), "", "Mine", 1).unwrap()],
    );
    export(&d, ALL);
    let plan = Plan::read(&d.archive, &d.new);
    assert!(plan.added().is_empty());
    assert_eq!(
        plan.kept_words(),
        [
            "1 sidebar folder",
            "1 Refine with AI rewrite",
            "1 to-do",
            "1 agent memory session"
        ]
    );
}

#[test]
fn a_new_folder_leaves_my_projects_where_i_put_them() {
    let theirs = vec![
        json!({ "id": "a", "name": "Work", "members": ["shop", "docs"] }),
        json!({ "id": "b", "name": "Blog", "members": ["shop"] }),
        json!({ "id": "c", "name": "Later", "members": [] }),
        json!({ "id": "d", "name": "later", "members": ["blog"] }),
    ];
    let mine = [json!({ "id": "x", "name": "Mine", "members": ["shop"] })];
    let found = new_folders(theirs, &mine);
    assert_eq!(texts(&found.add, "name"), ["Work", "Later"]);
    assert_eq!(members(&found.add[0]), ["docs"]);
    assert_eq!(found.kept, 2);
}

#[test]
fn memory_keeps_its_times_and_never_lands_over_a_session() {
    let d = dirs();
    let when = SystemTime::UNIX_EPOCH + Duration::from_secs(1_700_000_000);
    for name in ["auth.md", "billing.md"] {
        let file = d.old.join("memory/shop").join(name);
        put(&file, "theirs");
        std::fs::File::options()
            .write(true)
            .open(&file)
            .unwrap()
            .set_modified(when)
            .unwrap();
    }
    put(&d.new.join("memory/shop/auth.md"), "mine");
    export(&d, ALL);
    let plan = Plan::read(&d.archive, &d.new);
    add_memory(
        &d.archive.join(MEMORY),
        &d.new.join(MEMORY),
        &plan.memory.add,
    )
    .unwrap();
    let read = |name: &str| std::fs::read_to_string(d.new.join("memory/shop").join(name)).unwrap();
    assert_eq!(read("auth.md"), "mine");
    assert_eq!(read("billing.md"), "theirs");
    let landed = std::fs::metadata(d.new.join("memory/shop/billing.md")).unwrap();
    assert_eq!(landed.modified().unwrap(), when);
}

#[test]
fn a_to_do_brings_its_images_but_not_the_tab_it_ran_in() {
    let d = dirs();
    let image = d.old.join("todos/t1/image-1.png");
    put(&image, b"png");
    let own = d.old.join("notes.png");
    put(&own, b"own");
    let text = format!(
        "Match {} and\n{} again, not {}",
        image.display(),
        image.display(),
        own.display()
    );
    let mut todo = new_todo("t1".into(), "shop", &text, 5).unwrap();
    todo.status = TodoStatus::Running;
    todo.tab = "shop|t-1".into();
    todo.session = "claude/abc".into();
    put_json(&d.old.join(TODOS), &[todo]);
    export(&d, ALL);

    let packed = extras_todos::read(&d.archive).remove(0);
    assert!(!packed.text.contains(&image.display().to_string()));
    let brought = extras_todos::bring_pictures(vec![packed], &d.archive, &d.new).remove(0);
    let copy = d.new.join("todos/t1/image-1.png");
    assert_eq!(std::fs::read(&copy).unwrap(), b"png");
    let paths: Vec<String> = crate::todos_images::image_paths(&brought.text)
        .into_iter()
        .map(|(_, path)| path)
        .collect();
    let copy = copy.display().to_string();
    assert_eq!(paths, [copy.clone(), copy, own.display().to_string()]);
    assert_eq!(brought.status, TodoStatus::Todo);
    assert!(brought.tab.is_empty() && brought.session.is_empty());
}

#[test]
fn imported_to_dos_go_below_mine_in_their_own_order() {
    let todo = |id: &str, rank: i64| {
        let mut t = new_todo(id.into(), "", id, 1).unwrap();
        t.rank = rank;
        t
    };
    let mut items = vec![todo("mine-2", 1), todo("mine-1", 0)];
    add_missing(
        &mut items,
        vec![todo("b", 7), todo("a", 3), todo("mine-1", 0)],
    );
    assert_eq!(
        crate::todos_model::ordered_ids(&items),
        ["mine-1", "mine-2", "a", "b"]
    );
    assert_eq!(items.len(), 4);
}

#[test]
fn rewrites_join_the_built_in_ones_until_mine_are_saved() {
    let new = [
        json!({ "id": "concise", "label": "My concise" }),
        json!({ "id": "short", "label": "Shorter" }),
    ];
    let built_in = crate::commands_real::default_composer_actions();
    let all = with_rewrites(&Value::Null, &new);
    assert_eq!(all.len(), built_in.len() + 1);
    assert_eq!(all[0], built_in[0]);
    assert_eq!(all[1], new[0]);
    assert_eq!(all.last(), Some(&new[1]));
    assert_eq!(with_rewrites(&json!({ "actions": [] }), &new), new);
}

#[test]
fn what_could_not_be_brought_in_is_told_with_why() {
    let mut report = crate::transfer::ImportReport::default();
    report.note(Some("2 to-dos".into()), Err("the disk is full".into()));
    report.note(Some("1 sidebar folder".into()), Ok(()));
    report.note(None, Ok(()));
    assert_eq!(report.failed, ["2 to-dos: the disk is full"]);
    assert_eq!(report.imported, ["1 sidebar folder"]);
}
