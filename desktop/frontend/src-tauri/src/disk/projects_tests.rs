use super::*;
use crate::rebuildable::tests::write;
use std::cell::Cell;

fn project(root: &Path) -> Project {
    for file in [
        "package.json",
        "src/main.ts",
        ".env",
        "node_modules/a/index.js",
        "web/package.json",
        "web/node_modules/b/index.js",
        "web/.next/server/x",
        "core/Cargo.toml",
        "core/target/debug/bin",
    ] {
        write(root, file);
    }
    Project {
        name: "web".into(),
        label: "Web".into(),
        root: root.to_path_buf(),
    }
}

fn left(root: &Path) -> Vec<&'static str> {
    [
        "src/main.ts",
        ".env",
        "node_modules",
        "web/node_modules",
        "web/.next",
        "core/target",
    ]
    .into_iter()
    .filter(|rel| root.join(rel).exists())
    .collect()
}

#[test]
fn deletes_the_builds_and_leaves_the_rest() {
    let dir = tempfile::tempdir().unwrap();
    let web = project(dir.path());
    let Cleaned {
        freed,
        problem,
        kept,
    } = remove(&web, folders(&web, &[], Kind::Build), Kind::Build, &|| {
        Ok(())
    })
    .unwrap();
    assert!(freed >= 32 * 1024, "{freed}");
    assert_eq!((problem, kept), (None, 0));
    assert_eq!(
        left(dir.path()),
        ["src/main.ts", ".env", "node_modules", "web/node_modules"]
    );
}

#[test]
fn a_finished_release_stays_and_is_not_promised() {
    let dir = tempfile::tempdir().unwrap();
    let web = project(dir.path());
    let release = "core/target/release/bundle/dmg/Web.dmg";
    write(dir.path(), release);
    let found = rebuildable::find(dir.path(), &[]).folders;
    let target = found.iter().find(|f| f.path == Path::new("core/target"));
    let one_file = target.unwrap().bytes;
    assert!((16 * 1024..32 * 1024).contains(&one_file), "{one_file}");

    let done = remove(&web, folders(&web, &[], Kind::Build), Kind::Build, &|| {
        Ok(())
    })
    .unwrap();
    assert_eq!((done.problem, done.kept), (None, 1));
    assert!(dir.path().join(release).exists());
    assert!(!dir.path().join("core/target/debug").exists());
}

#[test]
#[ignore = "sets LPM_DIR for the whole process: run it alone"]
fn a_project_someone_keeps_is_said_to_be_and_never_cleaned() {
    let base = tempfile::tempdir().unwrap();
    let base = dunce::canonicalize(base.path()).unwrap();
    std::env::set_var(config::DIR_ENV, base.join("lpm"));
    config::ensure_dirs().unwrap();
    let root = base.join("web");
    project(&root);
    let yaml = format!("name: web\nroot: {}\nservices: {{}}\n", root.display());
    std::fs::write(base.join("lpm/projects/web.yml"), yaml).unwrap();

    let id = "project/web";
    assert!(!places().unwrap()[0].kept);
    keep::disk_keep(id.into(), true).unwrap();
    assert!(places().unwrap()[0].kept);
    assert!(keep::ensure_allowed(id, Some(&root)).is_err());
    keep::disk_keep(id.into(), false).unwrap();
    assert_eq!(keep::ensure_allowed(id, Some(&root)), Ok(()));
    assert!(keep::disk_keep("simulators".into(), true).is_err());
}

#[test]
fn stops_when_someone_starts_using_the_project() {
    let dir = tempfile::tempdir().unwrap();
    let web = project(dir.path());
    let asked = Cell::new(0);
    let still_idle = || {
        asked.set(asked.get() + 1);
        if asked.get() == 1 {
            Ok(())
        } else {
            Err("Web is running. Stop it first.".to_string())
        }
    };
    let Cleaned { freed, problem, .. } = remove(
        &web,
        folders(&web, &[], Kind::Build),
        Kind::Build,
        &still_idle,
    )
    .unwrap();
    assert!(freed > 0);
    assert_eq!(problem.as_deref(), Some("Web is running. Stop it first."));
    let builds = ["web/.next", "core/target"];
    let left = left(dir.path());
    assert_eq!(builds.iter().filter(|b| left.contains(b)).count(), 1);
}

#[test]
#[ignore = "sets LPM_DIR for the whole process: run it alone"]
fn deleted_packages_come_back_with_the_next_start() {
    let base = tempfile::tempdir().unwrap();
    let base = dunce::canonicalize(base.path()).unwrap();
    std::env::set_var(config::DIR_ENV, base.join("lpm"));
    config::ensure_dirs().unwrap();
    let root = base.join("web");
    project(&root);
    write(&root, "apps/api/package.json");
    write(&root, "apps/api/node_modules/c/index.js");
    let config = |name: &str, root: &Path| {
        let yaml = format!("name: {name}\nroot: {}\nservices: {{}}\n", root.display());
        std::fs::write(base.join(format!("lpm/projects/{name}.yml")), yaml).unwrap();
    };
    config("web", &root);
    config("web-again", &root);
    config("api", &root.join("apps/api"));
    config("gone", &base.join("gone"));
    config("everything", Path::new("/"));

    let ids: Vec<String> = places().unwrap().into_iter().map(|p| p.id).collect();
    assert_eq!(ids, ["project/api", "project/web"]);

    let (web, inside) = find("web").unwrap().unwrap();
    assert_eq!(inside, [root.join("apps/api")]);
    let Cleaned { problem, .. } = remove(
        &web,
        folders(&web, &inside, Kind::Packages),
        Kind::Packages,
        &|| Ok(()),
    )
    .unwrap();
    assert_eq!(problem, None);
    assert_eq!(
        left(&root),
        ["src/main.ts", ".env", "web/.next", "core/target"]
    );
    assert!(root.join("apps/api/node_modules").exists());
    assert!(copy_reinstall::is_pending("web"));
    assert!(!copy_reinstall::is_pending("api"));
}

fn searched(folders: &[(&str, Kind, u64, u64)]) -> Search {
    let folder = |(path, kind, megabytes, days): &(&str, Kind, u64, u64)| Folder {
        path: path.into(),
        kind: *kind,
        bytes: megabytes * WORTH_LISTING,
        used_at: SystemTime::now().checked_sub(DAY * *days as u32 + DAY / 2),
    };
    Search {
        folders: folders.iter().map(folder).collect(),
        used_at: Some(SystemTime::now()),
    }
}

fn web(root: &Path) -> Project {
    Project {
        name: "web".into(),
        label: "Web".into(),
        root: root.to_path_buf(),
    }
}

#[test]
fn each_build_is_ticked_by_its_own_age_and_packages_never() {
    let found = searched(&[
        ("core/target", Kind::Build, 9, 3),
        ("web/.next", Kind::Build, 5, 0),
        ("node_modules", Kind::Packages, 7, 90),
        ("web/node_modules", Kind::Packages, 1, 90),
    ]);
    let dir = tempfile::tempdir().unwrap();
    let items = items(&web(dir.path()), found);
    let said: Vec<_> = items
        .iter()
        .map(|(i, _)| (i.id.as_str(), i.title(), i.parts.len(), i.tick))
        .collect();
    assert_eq!(
        said,
        [
            ("build/web/core/target", "Web · core/target".into(), 1, true),
            ("build/web/web/.next", "Web · web/.next".into(), 1, false),
            ("packages/web", "Web".into(), 2, false),
        ]
    );
}

#[test]
fn a_projects_only_build_goes_by_the_projects_name() {
    let found = searched(&[
        ("target", Kind::Build, 9, 3),
        ("x/.next", Kind::Build, 0, 3),
    ]);
    let dir = tempfile::tempdir().unwrap();
    let items = items(&web(dir.path()), found);
    assert_eq!(items[0].0.id, "build/web/target");
    assert_eq!(items[0].0.title(), "Web");
}

#[test]
fn in_a_project_in_use_only_old_builds_nothing_works_in_go() {
    let found = searched(&[
        ("core/target", Kind::Build, 9, 3),
        ("web/.next", Kind::Build, 5, 3),
        ("app/target", Kind::Build, 4, 0),
        ("tiny/target", Kind::Build, 0, 3),
        ("node_modules", Kind::Packages, 7, 3),
    ]);
    let dir = tempfile::tempdir().unwrap();
    let items = items(&web(dir.path()), found);
    let is_apart =
        |needed: &Needed| matches!(needed, Needed::By(build) if build.key != "web/.next");
    let (free, held) = apart(items, is_apart);
    let ids = |items: &[Item]| items.iter().map(|i| i.id.clone()).collect::<Vec<_>>();
    assert_eq!(ids(&free), ["build/web/core/target"]);
    assert_eq!(
        ids(&held),
        [
            "build/web/web/.next",
            "build/web/app/target",
            "build/web/tiny/target",
            "packages/web"
        ]
    );
}

#[test]
fn one_build_goes_and_the_others_stay() {
    let dir = tempfile::tempdir().unwrap();
    let web = project(dir.path());
    let all = folders(&web, &[], Kind::Build);
    let builds = builds::of(dir.path(), all);
    let core = builds.iter().find(|b| b.key == "core/target").unwrap();
    let done = remove(&web, core.folders.clone(), Kind::Build, &|| Ok(())).unwrap();
    assert!(done.freed >= 16 * 1024 && done.problem.is_none());
    assert!(!left(dir.path()).contains(&"core/target"));
    assert!(left(dir.path()).contains(&"web/.next"));
}
