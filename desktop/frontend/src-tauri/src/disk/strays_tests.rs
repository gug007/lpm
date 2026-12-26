use super::folders::tests::temp;
use super::*;
use crate::rebuildable;

fn write(at: PathBuf) {
    rebuildable::tests::write(
        at.parent().unwrap(),
        at.file_name().unwrap().to_str().unwrap(),
    );
    rebuildable::tests::aged(&at, DAY * 5);
}

/// What Cargo leaves in the folder it builds in.
fn cargo(at: &Path) -> PathBuf {
    for file in [
        "CACHEDIR.TAG",
        ".rustc_info.json",
        "debug/.cargo-lock",
        "debug/.fingerprint/app-1/lib",
        "debug/deps/app",
    ] {
        write(at.join(file));
    }
    at.to_path_buf()
}

fn xcode(at: &Path) -> PathBuf {
    write(at.join("ModuleCache.noindex/x"));
    write(at.join("Build/Products/Debug/App.app/App"));
    at.to_path_buf()
}

/// Any time ago will do: when a folder was put here can't be set back.
fn taken(folders: &[&Path]) -> Taken {
    Taken {
        folders: folders.iter().map(|at| at.to_path_buf()).collect(),
        trees: Vec::new(),
        commands: Vec::new(),
        unused: Duration::ZERO,
        worth: 0,
    }
}

#[test]
fn finds_what_a_tool_marked_and_nothing_a_project_or_the_page_has() {
    let (_dir, home) = temp();
    let mine = [
        cargo(&home.join(".qa/parity/target")),
        cargo(&home.join("tmp/scratch/target-dev")),
        xcode(&home.join("Library/Caches/shots/dd")),
    ];
    cargo(&home.join("work/web/target"));
    cargo(&home.join("tool/node_modules/native/target"));
    cargo(&home.join("Library/Application Support/App/target"));
    // By its name alone it could be anyone's.
    write(home.join("notes/target/debug/plan.txt"));
    write(home.join("photos/build/a.jpg"));
    // Another tool's cache isn't looked in.
    write(home.join("cache/CACHEDIR.TAG"));
    cargo(&home.join("cache/target"));
    // With a finished app in it, it's more than a build.
    write(cargo(&home.join("app/target")).join("release/bundle/dmg/App.dmg"));

    let starts = [home.join("Library/Caches"), home.join("tmp"), home.clone()];
    let skip = [home.join("work/web"), home.join("Library")];
    assert_eq!(search(&starts, &skip), BTreeSet::from(mine));
}

#[cfg(unix)]
#[test]
fn a_link_is_neither_followed_nor_deleted() {
    let (_dir, home) = temp();
    let real = cargo(&home.join("elsewhere/target"));
    std::fs::create_dir(home.join("here")).unwrap();
    let link = home.join("here/target");
    std::os::unix::fs::symlink(&real, &link).unwrap();
    assert!(search(&[home.join("here")], &[]).is_empty());
    assert!(remove(&link, &taken(&[])).is_err());
    assert!(real.join("debug/deps/app").exists());
}

#[test]
fn one_goes_whole_and_nothing_beside_it() {
    let (_dir, home) = temp();
    let target = cargo(&home.join("scratch/target"));
    write(home.join("scratch/src/main.rs"));
    let row = item(&target, &taken(&[])).unwrap();
    assert_eq!(
        (row.group, row.tick, &row.busy),
        (Group::Strays, false, &None)
    );
    assert_eq!(row.root.as_deref(), home.join("scratch").to_str());
    assert!(remove(&target, &taken(&[])).unwrap() > 0);
    assert!(!target.exists() && home.join("scratch/src/main.rs").exists());
}

#[test]
fn a_small_one_is_not_listed() {
    let (_dir, home) = temp();
    let target = cargo(&home.join("scratch/target"));
    let picky = Taken {
        worth: 1_000_000,
        ..taken(&[])
    };
    assert_eq!(item(&target, &picky), None);
}

#[test]
fn one_that_changed_in_the_last_day_stays() {
    let (_dir, home) = temp();
    let target = cargo(&home.join("scratch/target"));
    let today = Taken {
        unused: DAY,
        ..taken(&[])
    };
    assert_eq!(item(&target, &today), None);
    assert!(remove(&target, &today).is_err());
    assert!(target.exists());
}

#[test]
fn one_that_became_part_of_a_project_or_more_than_a_build_stays() {
    let (_dir, home) = temp();
    let target = cargo(&home.join("scratch/target"));
    for project in [&home.join("scratch"), &target.join("debug")] {
        let taken = taken(&[project]);
        assert_eq!(item(&target, &taken), None);
        assert!(remove(&target, &taken).is_err());
    }
    write(target.join("release/bundle/dmg/App.dmg"));
    assert!(remove(&target, &taken(&[])).is_err());
    assert!(target.join("debug/deps/app").exists());
}

#[test]
fn one_with_files_git_has_or_would_add_stays() {
    let (_dir, home) = temp();
    let target = cargo(&home.join("repo/target"));
    let repo = home.join("repo").to_string_lossy().into_owned();
    crate::git::git_out(&repo, &["init", "-q"]).unwrap();
    assert_eq!(item(&target, &taken(&[])), None);
    assert!(remove(&target, &taken(&[])).is_err());
    std::fs::write(home.join("repo/.gitignore"), "target\n").unwrap();
    assert!(item(&target, &taken(&[])).is_some());
    remove(&target, &taken(&[])).unwrap();
    assert!(!target.exists());
}

#[test]
fn one_cargo_builds_in_stays() {
    let (_dir, home) = temp();
    let target = cargo(&home.join("scratch/target"));
    let lock = std::fs::File::options()
        .write(true)
        .open(target.join("debug/.cargo-lock"))
        .unwrap();
    assert!(crate::fsperm::try_lock_exclusive(&lock).unwrap());
    let why = remove(&target, &taken(&[])).unwrap_err();
    assert!(why.contains("Cargo is building"), "{why}");
    assert!(target.join("debug/deps/app").exists());
}

#[test]
fn one_that_holds_a_command_can_not_be_picked() {
    let (_dir, home) = temp();
    let target = cargo(&home.join("scratch/target"));
    let taken = Taken {
        commands: vec![target.join("debug/deps/app")],
        ..taken(&[])
    };
    assert!(item(&target, &taken).unwrap().busy.is_some());
    assert!(remove(&target, &taken).is_err());
    assert!(target.exists());
}

#[cfg(unix)]
#[test]
fn one_a_program_works_in_can_not_be_picked() {
    let (_dir, home) = temp();
    let target = cargo(&home.join("scratch/target"));
    let _running = inuse::run_in(&target.join("debug"), "sleep", &["60"]);
    let busy = item(&target, &taken(&[])).unwrap().busy;
    assert_eq!(busy.as_deref(), Some("In use now"));
    assert!(remove(&target, &taken(&[])).is_err());
    assert!(target.exists());
}

#[test]
fn one_in_a_leftover_worktree_goes_with_it() {
    let (_dir, home) = temp();
    let target = cargo(&home.join("wt/fix/target"));
    let taken = Taken {
        trees: vec![(home.join("wt/fix"), "worktree/web/fix".into())],
        ..taken(&[])
    };
    let row = item(&target, &taken).unwrap();
    assert_eq!(row.within.as_deref(), Some("worktree/web/fix"));
}
