//! An install started from the bar, until it has done all of its work.
use super::tests::{folder, look_with, Here, ALL, VITE};
use std::path::Path;

const GOING: Here = Here {
    started: &["packages:"],
    running: true,
    ..ALL
};
/// Its command ended, or runs in a shell that doesn't say.
const QUIET: Here = Here {
    running: false,
    ..GOING
};

fn waits(here: &Here, dir: &Path, cmd: &str) -> bool {
    let found = look_with(here, dir, &[("web", cmd, "")]);
    assert!(found.iter().all(|f| f.item.started));
    !found.is_empty()
}

#[test]
fn it_counts_once_its_manager_is_done() {
    let dir = folder(&[("package.json", VITE), ("node_modules/vite/index.js", "")]);
    assert!(waits(&QUIET, dir.path(), "npm run dev"));
    std::fs::write(dir.path().join("node_modules/.package-lock.json"), "{}").unwrap();
    assert!(!waits(&QUIET, dir.path(), "npm run dev"));
}

#[test]
fn the_projects_own_install_scripts_are_waited_for() {
    for (lock, mark, cmd) in [
        (
            "package-lock.json",
            "node_modules/.package-lock.json",
            "npm run dev",
        ),
        ("pnpm-lock.yaml", "node_modules/.modules.yaml", "pnpm dev"),
        ("yarn.lock", "node_modules/.yarn-integrity", "yarn dev"),
        ("yarn.lock", ".pnp.cjs", "yarn dev"),
    ] {
        let dir = folder(&[
            ("package.json", VITE),
            (lock, ""),
            ("node_modules/vite/index.js", ""),
            (mark, ""),
        ]);
        assert!(waits(&GOING, dir.path(), cmd), "{mark}");
        assert!(!waits(&QUIET, dir.path(), cmd), "{mark}");
    }
}

#[test]
fn composers_own_scripts_are_waited_for() {
    let dir = folder(&[("composer.json", "{}"), ("vendor/autoload.php", "")]);
    assert!(waits(&GOING, dir.path(), "php artisan serve"));
    assert!(!waits(&QUIET, dir.path(), "php artisan serve"));
}

#[test]
fn an_install_in_another_folder_holds_nothing_back() {
    let dir = folder(&[
        ("package.json", VITE),
        ("node_modules/vite/index.js", ""),
        ("api/package.json", VITE),
    ]);
    let here = Here {
        started: &["packages:api"],
        ..GOING
    };
    assert!(look_with(&here, dir.path(), &[("web", "npm run dev", "")]).is_empty());
}
