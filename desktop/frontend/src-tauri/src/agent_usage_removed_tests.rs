use super::*;
use crate::agent_usage::{ProjectMatcher, ProjectRoot};

fn removed(name: &str, folder: &str) -> RemovedProject {
    RemovedProject {
        name: name.into(),
        folders: vec![folder.into()],
    }
}

fn matcher(live: &[(&str, &str)], gone: Vec<RemovedProject>) -> ProjectMatcher {
    ProjectMatcher {
        roots: live
            .iter()
            .map(|(name, root)| ProjectRoot {
                name: name.to_string(),
                root: root.into(),
                ..Default::default()
            })
            .collect(),
        removed: folders_of(gone),
    }
}

#[test]
fn a_removed_copy_keeps_its_sessions_under_its_own_name() {
    let matcher = matcher(
        &[("web", "/gone/web")],
        vec![removed("web-billing", "/gone/web-billing")],
    );
    let found = |cwd: &str| matcher.project_for(cwd);
    assert_eq!(found("/gone/web/src").as_deref(), Some("web"));
    let billing = found("/gone/web-billing/src").unwrap();
    assert_eq!(billing, "Removed projects/web-billing");
    assert_eq!(found("/gone/other"), None);
}

#[test]
fn the_deepest_folder_wins_between_projects_here_and_removed() {
    let matcher = matcher(
        &[("web", "/gone/web"), ("inner", "/gone/old/inner")],
        vec![
            removed("nested", "/gone/web/nested"),
            removed("old", "/gone/old"),
        ],
    );
    let found = |cwd: &str| matcher.project_for(cwd).unwrap();
    assert_eq!(found("/gone/web/nested/src"), "Removed projects/nested");
    assert_eq!(found("/gone/old/inner"), "inner");
    assert_eq!(found("/gone/old/src"), "Removed projects/old");
}

#[test]
fn a_project_added_back_at_its_folder_counts_as_itself_again() {
    let matcher = matcher(&[("web", "/gone/web")], vec![removed("web", "/gone/web")]);
    assert_eq!(matcher.project_for("/gone/web").as_deref(), Some("web"));
}

#[test]
fn a_folder_belongs_to_the_project_removed_from_it_last() {
    let projects = with(
        vec![removed("first", "/gone/web"), removed("api", "/gone/api")],
        removed("second", "/gone/web"),
    );
    assert_eq!(
        projects,
        vec![removed("api", "/gone/api"), removed("second", "/gone/web")]
    );
}

#[cfg(unix)]
#[test]
fn both_the_link_and_the_folder_it_led_to_are_kept() {
    let dir = tempfile::tempdir().unwrap();
    let base = normalize_path(dir.path());
    std::fs::create_dir_all(base.join("real/web")).unwrap();
    std::os::unix::fs::symlink(base.join("real"), base.join("link")).unwrap();
    let root = base.join("link/web");
    let real = base.join("real/web");
    assert_eq!(real_path(&root), real);
    std::fs::remove_dir(&real).unwrap();
    assert_eq!(real_path(&root), real);
}

#[test]
fn a_project_without_a_folder_here_has_nothing_to_remember() {
    assert_eq!(RemovedProject::of("server", ""), None);
}

#[test]
fn an_unreadable_list_is_an_empty_one() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join(FILE);
    assert_eq!(load_from(&path), vec![]);
    std::fs::write(&path, "nope").unwrap();
    assert_eq!(load_from(&path), vec![]);
}
