use super::*;

fn real(dir: &tempfile::TempDir) -> PathBuf {
    dunce::canonicalize(dir.path()).unwrap()
}

fn made(path: PathBuf) -> PathBuf {
    std::fs::create_dir_all(&path).unwrap();
    path
}

#[test]
fn the_home_folder_and_what_holds_it_are_refused() {
    let dir = tempfile::tempdir().unwrap();
    let users = real(&dir);
    let home = made(users.join("ana"));
    let lpm = made(home.join(".lpm"));
    for folder in [&home, &users] {
        assert!(vital(folder, Some(home.clone()), &lpm).is_some());
    }
    let copy = made(home.join("Projects/web-copy"));
    assert_eq!(vital(&copy, Some(home.clone()), &lpm), None);
}

#[test]
fn the_whole_disk_is_refused() {
    let root = real(&tempfile::tempdir().unwrap());
    let disk = root.ancestors().last().unwrap();
    assert_eq!(
        vital(disk, None, Path::new("/x")),
        Some("is the whole disk")
    );
}

#[test]
fn an_unknown_home_folder_refuses_everything() {
    let dir = tempfile::tempdir().unwrap();
    assert!(vital(&real(&dir), None, Path::new("/x")).is_some());
}

#[test]
fn lpm_data_outside_the_home_folder_is_refused() {
    let (dir, home) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    let lpm = made(real(&dir).join("data/lpm"));
    let what = vital(&real(&dir), Some(real(&home)), &lpm);
    assert_eq!(what, Some("holds lpm's own data"));
}

#[test]
fn a_folder_holds_itself_and_what_is_inside_but_not_its_neighbours() {
    let dir = tempfile::tempdir().unwrap();
    let web = made(real(&dir).join("web"));
    let inner = made(web.join("packages/ui"));
    let neighbour = made(real(&dir).join("web-copy"));
    assert!(holds(&web, &web));
    assert!(holds(&web, &inner));
    assert!(!holds(&web, &neighbour));
    assert!(!holds(&inner, &web));
}

#[cfg(unix)]
#[test]
fn a_link_leads_to_the_folder_it_stands_for() {
    let dir = tempfile::tempdir().unwrap();
    let web = made(real(&dir).join("web"));
    let link = real(&dir).join("link");
    std::os::unix::fs::symlink(&web, &link).unwrap();
    assert!(holds(&web, &link));
    assert_eq!(resolve(&link.to_string_lossy()), Ok(Some(web)));
}

#[test]
fn only_a_full_path_is_taken_and_a_missing_folder_is_nothing_to_delete() {
    let dir = tempfile::tempdir().unwrap();
    let gone = real(&dir).join("gone");
    assert_eq!(resolve(&gone.to_string_lossy()), Ok(None));
    assert_eq!(resolve("  "), Ok(None));
    assert!(resolve("web-copy").is_err());
}

fn project(lpm: &Path, name: &str, yaml: &str) {
    std::fs::create_dir_all(lpm.join("projects")).unwrap();
    std::fs::write(lpm.join("projects").join(format!("{name}.yml")), yaml).unwrap();
}

#[test]
#[ignore = "sets LPM_DIR for the whole process: run it alone"]
fn a_copy_whose_config_points_elsewhere_is_not_deleted() {
    let dir = tempfile::tempdir().unwrap();
    let base = real(&dir);
    std::env::set_var(config::DIR_ENV, base.join("lpm"));
    let lpm = base.join("lpm");
    let at = |path: &Path| path.to_string_lossy().replace('\\', "/");
    let (web, copy) = (
        made(base.join("code/web")),
        made(base.join("code/web-copy")),
    );
    project(&lpm, "web", &format!("name: web\nroot: {}\n", at(&web)));
    project(
        &lpm,
        "web-copy",
        &format!("name: web-copy\nparent_name: web\nroot: {}\n", at(&copy)),
    );

    assert_eq!(ensure_only_copy("web-copy", &at(&copy)), Ok(()));
    assert!(ensure_only_copy("web-copy", &at(&web))
        .unwrap_err()
        .contains("also holds web"));
    assert!(ensure_only_copy("web-copy", &at(&base.join("code"))).is_err());
    assert!(ensure_only_copy("web-copy", &at(&base)).is_err());
    let home = dirs::home_dir().unwrap();
    assert!(ensure_only_copy("web-copy", &at(&home)).is_err());
    assert!(ensure_movable("web", &at(&home)).is_err());
    assert_eq!(ensure_movable("web", &at(&web)), Ok(()));
}
