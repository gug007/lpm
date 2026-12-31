use super::*;

const CONFIG: &str = "# The shop\nname: shop\nroot: ~/shop # moved in May\n\n# Runs on every start\nservices:\n  web: bin/dev\nactions:\n  test: bin/test\n";

fn added(text: &str) -> String {
    with_template(text, "rails", true).unwrap().unwrap()
}

fn removed(text: &str) -> String {
    with_template(text, "rails", false).unwrap().unwrap()
}

#[test]
fn a_template_goes_under_the_projects_name_and_folder_and_comes_out_clean() {
    let with = added(CONFIG);
    assert_eq!(
        with,
        CONFIG.replace("# moved in May\n", "# moved in May\nextends: [rails]\n")
    );
    assert_eq!(with_template(&with, "rails", true).unwrap(), None);
    assert_eq!(removed(&with), CONFIG);
    assert_eq!(with_template(CONFIG, "rails", false).unwrap(), None);
}

#[test]
fn only_that_template_goes_from_a_list_and_the_list_keeps_its_shape() {
    let flow = "name: a\nextends: [base, rails, ci]  # shared\nroot: /a\n";
    assert_eq!(
        removed(flow),
        "name: a\nextends: [base, ci]  # shared\nroot: /a\n"
    );
    let lines = "name: a\nextends:\n  - base # ours\n  - rails\n  - ci\nroot: /a\n";
    let without = "name: a\nextends:\n  - base # ours\n  - ci\nroot: /a\n";
    assert_eq!(removed(lines), without);
    assert_eq!(
        added(without),
        "name: a\nextends:\n  - base # ours\n  - ci\n  - rails\nroot: /a\n"
    );
    assert_eq!(removed("extends: rails\nname: a\n"), "name: a\n");
    assert_eq!(
        added("extends: base\nname: a\n"),
        "extends: [base, rails]\nname: a\n"
    );
}

#[test]
fn a_name_yaml_would_read_as_something_else_is_quoted() {
    for name in ["true", "12", "a: b", "a, b", "#1"] {
        let text = with_template(CONFIG, name, true).unwrap().unwrap();
        assert_eq!(check::extends_of(&text), vec![name.to_string()], "{text}");
        assert_eq!(with_template(&text, name, false).unwrap().unwrap(), CONFIG);
    }
}

#[test]
fn what_is_lost_leaves_out_what_the_project_still_has() {
    let adds = actions_of(
        "actions:\n  test: bin/rails test\n  console:\n    cmd: bin/rails console\n    label: Rails console\n  branch:\n    cmd: x\n    label: $(git branch)\n",
    );
    let left = BTreeSet::from(["test".to_string()]);
    assert_eq!(lost(&adds, &left), vec!["Rails console", "branch"]);
}

#[test]
fn a_config_that_cannot_change_keeps_the_others_as_they_were() {
    let dir = tempfile::tempdir().unwrap();
    let file = |name: &str, text: &str| {
        let path = dir.path().join(name);
        std::fs::write(&path, text).unwrap();
        (format!("{name}'s config"), path)
    };
    let shop = file("shop", "name: shop\nextends: [rails]\n");
    let other = file("other", "name: other\nextends: [base]\n");
    let done = detach(&[shop.clone(), other.clone()], "rails").unwrap();
    assert!(done.any());
    assert_eq!(std::fs::read_to_string(&shop.1).unwrap(), "name: shop\n");
    done.undo();
    assert_eq!(
        std::fs::read_to_string(&shop.1).unwrap(),
        "name: shop\nextends: [rails]\n"
    );

    let broken = file("broken", "extends: [rails]\n  oops: [\n");
    let err = detach(&[shop.clone(), other, broken], "rails").unwrap_err();
    assert!(
        err.starts_with("broken's config couldn't be changed"),
        "{err}"
    );
    assert_eq!(
        std::fs::read_to_string(&shop.1).unwrap(),
        "name: shop\nextends: [rails]\n"
    );
}
