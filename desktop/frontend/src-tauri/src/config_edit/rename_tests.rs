use super::super::*;

const FILE: &str = "\
name: shop

services:
  # The storefront
  web:   # asked for by name in the docs
    cmd: serve
    # keep in step with the proxy
    port: 3000

  # Needs the database first
  api: cargo run

actions:
  # Before every push
  test:
    cmd: npm test   # the quick ones
  # Ask before running this one
  deploy: ./deploy.sh

profiles:
  # What most of us run
  all: [web, api]
  back: [api]
";

fn saved(text: &str, edit: impl FnOnce(&mut [Layer])) -> String {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("shop.yml");
    std::fs::write(&path, text).unwrap();
    let mut layers = [Layer::new(
        LayerKind::Project,
        path.clone(),
        serde_norway::from_str(text).unwrap(),
    )];
    edit(&mut layers);
    flush_layers(&layers).unwrap();
    std::fs::read_to_string(path).unwrap()
}

#[test]
fn a_renamed_service_stays_where_it_is_with_its_comments() {
    let out = saved(FILE, |layers| {
        let payload = json!({ "cmd": "serve", "port": 3000 });
        save_service_in(layers, "store", &payload, Some("web")).unwrap();
    });
    let want = FILE
        .replace("  web:   # asked", "  store:   # asked")
        .replace("all: [web, api]", "all:\n  - store\n  - api");
    assert_eq!(out, want);
}

#[test]
fn a_renamed_action_stays_where_it_is_with_its_comments() {
    let out = saved(FILE, |layers| {
        let payload = json!({ "cmd": "npm test" });
        save_action_in(layers, "check", &payload, Some("test"), None).unwrap();
    });
    assert_eq!(out, FILE.replace("  test:\n", "  check:\n"));
}

#[test]
fn a_renamed_one_line_action_keeps_the_comment_above_it() {
    let out = saved(FILE, |layers| {
        let payload = json!({ "cmd": "./deploy.sh", "confirm": true });
        save_action_in(layers, "ship", &payload, Some("deploy"), None).unwrap();
    });
    let want = "  ship:\n    cmd: ./deploy.sh\n    confirm: true\n";
    assert_eq!(out, FILE.replace("  deploy: ./deploy.sh\n", want));
}

#[test]
fn a_renamed_profile_stays_where_it_is_with_its_comments() {
    let out = saved(FILE, |layers| {
        let services = ["web".to_string(), "api".to_string()];
        save_profile_in(layers, "everything", &services, Some("all")).unwrap();
    });
    assert_eq!(out, FILE.replace("  all: [", "  everything: ["));
}

#[test]
fn a_file_written_on_one_line_is_still_renamed_in() {
    let text = "actions: {test: {cmd: npm test}, deploy: ./deploy.sh}\n";
    let out = saved(text, |layers| {
        let payload = json!({ "cmd": "npm test" });
        save_action_in(layers, "check", &payload, Some("test"), None).unwrap();
    });
    let want = "actions: {check: {cmd: npm test}, deploy: ./deploy.sh}";
    let read = |text: &str| serde_norway::from_str::<Yaml>(text).unwrap();
    assert_eq!(
        serde_norway::to_string(&read(&out)).unwrap(),
        serde_norway::to_string(&read(want)).unwrap()
    );
}

#[test]
fn a_quoted_name_keeps_its_quotes() {
    for (was, want) in [
        (
            "services:\n  \"web\": serve # quick\n",
            "services:\n  \"store\": serve # quick\n",
        ),
        (
            "services:\n  'web': serve\n",
            "services:\n  'store': serve\n",
        ),
    ] {
        let mut layer = Layer::new(
            LayerKind::Project,
            PathBuf::from("/dev/null"),
            serde_norway::from_str(was).unwrap(),
        );
        assert!(layer.rename("services", "web", "store"));
        assert_eq!(layer.with_new_name(was), want);
    }
}

#[test]
fn a_name_that_reads_as_something_else_is_quoted() {
    let was = "profiles:\n  # mine\n  all: [web]\n";
    let out = saved(was, |layers| {
        save_profile_in(layers, "2026", &["web".to_string()], Some("all")).unwrap();
    });
    assert_eq!(out, "profiles:\n  # mine\n  '2026': [web]\n");
}

#[test]
fn a_name_already_taken_goes_to_the_renamed_entry() {
    let out = saved("services:\n  web: serve\n  api: cargo run\n", |layers| {
        let payload = json!({ "cmd": "serve" });
        save_service_in(layers, "api", &payload, Some("web")).unwrap();
    });
    let doc: Yaml = serde_norway::from_str(&out).unwrap();
    let services = doc["services"].as_mapping().unwrap();
    assert_eq!(services.len(), 1);
    assert_eq!(services["api"]["cmd"], "serve");
}
