use super::*;

const CONFIG: &str = "\
# The shop
name: shop
services:
  api:
    cmd: go run .
    prot: 8080

  web:
    cmd: |
      port: 1
      npm run dev
    port: \"3000\" # the page
    cwd: apps/web
    depends_on:
    - api
    - db
  my.job: { cmd: x, port: none }
extends: [web, ../x]
terminals:
  logs:
    cmd: \"\"
actions:
  deploy:
    inputs:
      where:
        options:
          - label: Here
            value: here
          -
            label: There
";

fn line(error: &str) -> Option<usize> {
    Source::new(None, CONFIG).line_of(error)
}

#[test]
fn an_error_is_on_the_line_of_its_value() {
    for (error, at) in [
        ("config.name: invalid project name", 2),
        ("config.services.api.prot: unknown field", 6),
        ("config.services.web.port: expected an integer", 12),
        ("config.services.web.cwd: directory does not exist: /x", 13),
        ("config.services.web.depends_on[1]: unknown", 16),
        ("config.actions.deploy.inputs.where.options[0].value: x", 28),
        ("config.actions.deploy.inputs.where.options[1].label: x", 30),
    ] {
        assert_eq!(line(error), Some(at), "{error}");
    }
}

#[test]
fn what_is_not_there_is_on_the_line_of_its_entry() {
    for (error, at) in [
        ("config.services.api.cmd2: must not be empty", 4),
        ("config.services: dependency cycle: a -> b", 3),
        (
            "config.actions.deploy.inputs.where.options[1].value: required",
            29,
        ),
        ("config.actions.deploy.cmd: x", 23),
        // One line holds all of it.
        ("config.services.my.job.port: expected an integer", 17),
        ("config.extends[1]: expected a bare template name", 18),
    ] {
        assert_eq!(line(error), Some(at), "{error}");
    }
}

#[test]
fn names_that_checks_merge_lead_to_the_written_one() {
    assert_eq!(
        line("config.services.web.dependsOn: unknown service \"db\""),
        Some(14)
    );
    assert_eq!(line("config.actions.logs.cmd: must not be empty"), Some(21));
    assert_eq!(line("project shop-2: config.actions.logs: x"), Some(20));
}

#[test]
fn an_entry_of_another_file_and_the_file_itself_have_no_line() {
    assert_eq!(
        line("config.services.worker.port: duplicates service \"api\""),
        None
    );
    assert_eq!(line("config.profiles.all: unknown service \"x\""), None);
    assert_eq!(line("config: set either root or ssh"), None);
    assert_eq!(
        line("config: invalid YAML: did not find expected key at line 9 column 3"),
        Some(9)
    );
}

#[test]
fn windows_line_ends_change_nothing() {
    let source = Source::new(None, &CONFIG.replace('\n', "\r\n"));
    let error = "config.services.web.port: x";
    assert_eq!(source.line_of(error), Some(12));
    assert_eq!(
        source.at(Some(12)).text.unwrap(),
        "port: \"3000\" # the page"
    );
}

#[test]
fn an_entry_from_another_file_is_found_there() {
    let own = Source::new(Some(Path::new("/p/shop.yml")), "services:\n  web: x\n");
    let repo = Source::new(
        Some(Path::new("/shop/.lpm.yml")),
        "actions:\n  seed:\n    cwd: gone\n",
    );
    let errors = [
        "config.actions.seed.cwd: directory does not exist: /shop/gone".to_string(),
        "config.actions.other: x".to_string(),
    ];
    let places = places(&errors, &[own, repo]);
    assert_eq!(places[0].file.as_deref(), Some(Path::new("/shop/.lpm.yml")));
    assert_eq!(
        (places[0].line, places[0].text.as_deref()),
        (Some(3), Some("cwd: gone"))
    );
    assert_eq!(places[1].file.as_deref(), Some(Path::new("/p/shop.yml")));
    assert_eq!(places[1].line, None);
}

#[test]
fn errors_are_listed_in_the_order_of_the_file() {
    let errors: Vec<String> = [
        "config.services.web.cwd: gone",
        "config.services.api.prot: unknown field",
        "config.services.web.port: expected an integer",
        "config: set either root or ssh",
        "config.services.api.prot: and more",
    ]
    .map(String::from)
    .into();
    let source = Source::new(Some(Path::new("/p/shop.yml")), CONFIG);
    let places = places(&errors, &[source]);
    assert_eq!(
        listing(&Style { on: false }, &errors, &places),
        "/p/shop.yml\n\
         error: config: set either root or ssh\n\
         \n\
         /p/shop.yml:6    prot: 8080\n\
         error: config.services.api.prot: unknown field\n\
         error: config.services.api.prot: and more\n\
         \n\
         /p/shop.yml:12   port: \"3000\" # the page\n\
         error: config.services.web.port: expected an integer\n\
         \n\
         /p/shop.yml:13   cwd: apps/web\n\
         error: config.services.web.cwd: gone\n"
    );
    let styled = listing(&Style { on: true }, &errors[1..2], &places[1..2]);
    assert!(
        styled.starts_with("\x1b[36m/p/shop.yml:6\x1b[0m   \x1b[1mprot: 8080\x1b[0m\n"),
        "{styled:?}"
    );
}

#[test]
fn a_config_from_standard_input_is_called_that() {
    let errors = ["config.services.api.prot: unknown field".to_string()];
    let places = places(&errors, &[Source::new(None, CONFIG)]);
    let shown = listing(&Style { on: false }, &errors, &places);
    assert!(shown.starts_with("stdin:6   prot: 8080\n"), "{shown}");
}

#[test]
fn a_long_line_is_cut() {
    assert_eq!(cut(&"a".repeat(100), SHOWN).chars().count(), 100);
    assert_eq!(cut(&"é".repeat(300), SHOWN).chars().count(), 100);
}
