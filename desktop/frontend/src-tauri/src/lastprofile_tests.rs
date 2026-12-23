use super::*;

fn profiles(list: &[(&str, &[&str])]) -> Profiles {
    list.iter()
        .map(|(name, services)| {
            let services = services.iter().map(|s| s.to_string()).collect();
            (name.to_string(), services)
        })
        .collect()
}

fn last(path: &Path, project: &str, profiles: &Profiles) -> String {
    load(path)
        .get(project)
        .map(|l| find(l, profiles))
        .unwrap_or_default()
}

#[test]
fn each_project_keeps_the_profile_it_last_started_with() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("last-profiles.json");
    let own = profiles(&[("api", &["db", "api"]), ("web", &["web"])]);
    assert_eq!(last(&file, "shop", &own), "");
    remember_at(&file, "shop", "api", &own);
    remember_at(&file, "blog", "web", &own);
    assert_eq!(last(&file, "shop", &own), "api");
    remember_at(&file, "shop", "web", &own);
    assert_eq!(last(&file, "shop", &own), "web");
    assert_eq!(last(&file, "blog", &own), "web");
}

#[test]
fn a_start_naming_no_profile_changes_nothing() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("last-profiles.json");
    let own = profiles(&[("api", &["api"])]);
    remember_at(&file, "shop", "", &own);
    assert!(!file.exists());
    remember_at(&file, "shop", "api", &own);
    remember_at(&file, "shop", "", &own);
    assert_eq!(last(&file, "shop", &own), "api");
}

#[test]
fn a_renamed_profile_is_found_by_its_services_and_a_deleted_one_is_not() {
    let was = Last {
        name: "api".into(),
        services: vec!["db".into(), "api".into()],
    };
    let renamed = profiles(&[("backend", &["db", "api"]), ("web", &["web"])]);
    assert_eq!(find(&was, &renamed), "backend");
    assert_eq!(find(&was, &profiles(&[("web", &["web"])])), "");
    let emptied = Last {
        name: "api".into(),
        services: vec![],
    };
    assert_eq!(find(&emptied, &profiles(&[("none", &[])])), "");
}

#[test]
fn every_service_counts_as_a_choice_where_no_default_is_declared() {
    let all = Last {
        name: DEFAULT.into(),
        services: vec![],
    };
    assert_eq!(find(&all, &profiles(&[("web", &["web"])])), DEFAULT);
}
