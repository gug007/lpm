use super::*;

fn set_up(original: &str, copy: &str, root: &Path) -> Result<(), String> {
    let steps = setup_step(original, copy, root)?.into_iter().collect();
    match crate::copy_setup::Setup::of(copy, steps)? {
        Some(setup) => setup.run(|| {}, || {}),
        None => Ok(()),
    }
}

fn yaml(text: &str) -> Yaml {
    serde_norway::from_str(text).unwrap()
}

fn none() -> BTreeSet<String> {
    BTreeSet::new()
}

#[test]
fn the_projects_own_script_wins_over_its_repos() {
    let own = yaml("copySetup: make db\n");
    let repo = yaml("copySetup: npm run setup\ncopyCleanup: npm run drop\n");
    let scripts = resolve(&own, &repo, &none());
    assert_eq!(scripts.setup.command, "make db");
    assert_eq!(scripts.setup.repo, "npm run setup");
    assert_eq!(scripts.cleanup.command, "npm run drop");
}

#[test]
fn an_empty_script_turns_the_repos_off() {
    let scripts = resolve(
        &yaml("copySetup: ''\n"),
        &yaml("copySetup: npm ci\n"),
        &none(),
    );
    assert_eq!(scripts.setup.command, "");
    assert_eq!(scripts.setup.repo, "npm ci");
}

#[test]
fn only_the_repos_script_is_held_and_only_until_its_allowed() {
    let repo = yaml("copySetup: npm ci\ncopyCleanup: ./drop.sh\n");
    let held: BTreeSet<String> = held_entries(&repo).into_iter().collect();
    assert_eq!(
        held,
        BTreeSet::from([
            "copy setup: npm ci".into(),
            "copy cleanup: ./drop.sh".into()
        ])
    );

    let asked = resolve(&yaml("{}"), &repo, &held);
    assert!(asked.setup.held && asked.cleanup.held);
    let own = resolve(&yaml("copySetup: npm ci\n"), &repo, &held);
    assert!(!own.setup.held && own.cleanup.held);
    let allowed = resolve(&yaml("{}"), &repo, &none());
    assert!(!allowed.setup.held && !allowed.cleanup.held);
}

#[test]
fn a_copy_is_never_asked_about_its_own_repo_files_scripts() {
    let mut held = BTreeSet::from([
        "copy setup: npm ci".to_string(),
        "copy cleanup: x".to_string(),
        "./label.sh".to_string(),
    ]);
    drop_held_entries(&mut held);
    assert_eq!(held, BTreeSet::from(["./label.sh".to_string()]));
}

#[test]
fn saving_writes_only_what_the_repo_doesnt_say() {
    let mut doc = yaml("root: /tmp/a\n");
    assert!(!apply(&mut doc, Kind::Setup, " npm ci ", "npm ci").unwrap());
    assert!(apply(&mut doc, Kind::Setup, "make db", "npm ci").unwrap());
    assert_eq!(text(&doc, Kind::Setup).as_deref(), Some("make db"));
    assert!(!apply(&mut doc, Kind::Setup, "make db", "npm ci").unwrap());

    assert!(apply(&mut doc, Kind::Setup, "", "npm ci").unwrap());
    assert_eq!(text(&doc, Kind::Setup).as_deref(), Some(""));
    assert!(apply(&mut doc, Kind::Setup, "npm ci", "npm ci").unwrap());
    assert_eq!(text(&doc, Kind::Setup), None);

    assert!(apply(&mut doc, Kind::Cleanup, "make drop", "").unwrap());
    assert!(apply(&mut doc, Kind::Cleanup, "", "").unwrap());
    assert_eq!(text(&doc, Kind::Cleanup), None);
}

#[test]
fn a_script_that_isnt_text_is_no_script() {
    let scripts = resolve(
        &yaml("copySetup: [a, b]\n"),
        &yaml("copyCleanup: 3\n"),
        &none(),
    );
    assert_eq!(scripts, CopyScripts::default());
    assert!(held_entries(&yaml("copySetup: ' '\n")).is_empty());
    assert!(held_entries(&Yaml::Null).is_empty());
}

#[test]
#[ignore = "sets LPM_DIR for the whole process: run it alone"]
fn a_repos_scripts_run_in_a_copy_once_allowed() {
    let dir = tempfile::tempdir().unwrap();
    std::env::set_var("LPM_DIR", dir.path());
    let (repo, copy) = (dir.path().join("web"), dir.path().join("web-2"));
    let projects = dir.path().join("projects");
    for d in [&repo, &copy, &projects] {
        std::fs::create_dir_all(d).unwrap();
    }
    std::fs::write(
        repo.join(".lpm.yml"),
        "copySetup: echo \"$LPM_PROJECT_NAME $LPM_PORT_API\" > \"$LPM_ORIGINAL_ROOT/said\"\n",
    )
    .unwrap();
    let service = "services:\n  api:\n    cmd: node api.js\n    port: 4000\n";
    std::fs::write(
        projects.join("web.yml"),
        format!(
            "name: web\nroot: {}\ncopyPorts: true\n{service}",
            repo.display()
        ),
    )
    .unwrap();
    std::fs::write(
        projects.join("web-2.yml"),
        format!(
            "name: web-2\nroot: {}\nparent_name: web\ncopySlot: 2\n",
            copy.display()
        ),
    )
    .unwrap();
    let said = repo.join("said");

    assert!(copy_scripts("web-2".into()).unwrap().setup.held);
    assert!(setup_held_note("web-2").unwrap().contains("choose Allow"));
    set_up("web", "web-2", &copy).unwrap();
    assert!(!said.exists());

    let entries = held_entries(&config::read_yaml_doc(&repo.join(".lpm.yml")));
    repo_trust::allow_only(repo.to_str().unwrap(), &entries).unwrap();
    assert_eq!(setup_held_note("web-2"), None);
    set_up("web", "web-2", &copy).unwrap();
    assert_eq!(std::fs::read_to_string(&said).unwrap().trim(), "web-2 4200");

    let failing = "echo no database >&2; exit 1";
    let saved = set_copy_scripts("web-2".into(), failing.into(), "make drop".into()).unwrap();
    assert_eq!(saved.cleanup.command, "make drop");
    let own = config::read_yaml_doc(&projects.join("web.yml"));
    assert_eq!(text(&own, Kind::Setup).as_deref(), Some(failing));
    let e = set_up("web", "web-2", &copy).unwrap_err();
    assert!(e.starts_with("Setup script failed in web-2: "), "{e}");
    assert!(e.ends_with("no database"), "{e}");

    assert_eq!(cleanup_of("web-2").unwrap().command, "make drop");
    assert!(cleanup_of("web").is_none());
    opt_out("web-2").unwrap();
    assert!(cleanup_of("web-2").is_none());
    assert!(copy_scripts("web-2".into()).is_err());
    assert!(copy_scripts("web".into()).is_ok());
}

#[test]
fn only_the_scripts_that_were_shown_are_allowed() {
    let repo = yaml("copySetup: npm ci\ncopyCleanup: ./drop.sh\n");
    assert_eq!(
        shown_entries(&repo, "npm ci", "").unwrap(),
        vec!["copy setup: npm ci".to_string()]
    );
    assert!(shown_entries(&repo, "", "").unwrap().is_empty());
    assert!(shown_entries(&repo, "npm install", "").is_err());
    assert!(shown_entries(&yaml("{}"), "npm ci", "").is_err());
}
