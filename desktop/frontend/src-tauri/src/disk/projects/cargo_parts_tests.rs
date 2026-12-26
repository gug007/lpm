use super::*;
use crate::disk::Group;

fn build(folder: &str) -> Build {
    Build {
        key: folder.into(),
        home: Path::new(folder).parent().unwrap().into(),
        folders: vec![folder.into()],
    }
}

fn rust_project(root: &Path) -> Project {
    for file in [
        "core/target/.rustc_info.json",
        "core/target/CACHEDIR.TAG",
        "core/target/debug/deps/a",
        "core/target/debug/.fingerprint/a",
        "core/target/x86_64-pc-windows-gnu/debug/deps/a",
        "core/target/x86_64-pc-windows-gnu/debug/.fingerprint/a",
    ] {
        crate::rebuildable::tests::write(root, file);
    }
    Project {
        name: "web".into(),
        label: "Web".into(),
        root: root.to_path_buf(),
    }
}

#[test]
fn the_id_of_a_part_leads_back_to_it() {
    let dir = tempfile::tempdir().unwrap();
    let root = rust_project(dir.path()).root;
    let core = build("core/target");
    let old = "core/target/old-builds";
    assert_eq!(
        target_named(&root, &core, old),
        Some(root.join("core/target"))
    );
    let key = "core/target/x86_64-pc-windows-gnu";
    let windows = platform_named(&root, &core, key).unwrap();
    assert_eq!((windows.key.as_str(), &windows.home), (key, &core.home));
    assert_eq!(windows.folders, [Path::new(key)]);
    for other in [
        "core/target",
        "core/target/debug",
        "core/target2/old-builds",
    ] {
        assert!(platform_named(&root, &core, other).is_none(), "{other}");
        assert!(target_named(&root, &core, other).is_none(), "{other}");
    }
    assert!(platform_named(&root, &core, old).is_none());
    assert!(target_named(&root, &core, key).is_none());
    assert!(target_named(&root, &build("web/.next"), "web/.next/old-builds").is_none());
    assert!(is_old("web/core/target/old-builds") && !is_old("web/core/target"));
}

#[test]
fn parts_are_listed_only_of_a_big_rust_folder_and_once_they_are_old() {
    let dir = tempfile::tempdir().unwrap();
    let web = rust_project(dir.path());
    let whole = |bytes| Item::new("build/web/core/target".into(), Group::Build, "Web", bytes);
    let listed = |bytes| items(&web, &build("core/target"), &whole(bytes));
    assert!(listed(WORTH_A_LOOK - 1).is_empty());
    assert!(listed(WORTH_A_LOOK).is_empty(), "all of it is new");
}
