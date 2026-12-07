use super::*;

fn write(root: &Path, rel: &str, contents: &str) {
    let path = root.join(rel);
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, contents).unwrap();
}

fn env(pairs: &[(&str, &str)]) -> BTreeMap<String, String> {
    pairs
        .iter()
        .map(|(k, v)| (k.to_string(), v.to_string()))
        .collect()
}

#[test]
fn nothing_to_read_is_no_setup() {
    let tmp = tempfile::tempdir().unwrap();
    assert_eq!(read(tmp.path()), None);
}

#[test]
fn reads_solo_processes_in_the_files_order() {
    let tmp = tempfile::tempdir().unwrap();
    write(
        tmp.path(),
        "solo.yml",
        "name: storefront\nprocesses:\n  Web:\n    command: npm run dev -- --port 5173\n    working_dir: null\n  Queue Worker:\n    command: bundle exec sidekiq\n    working_dir: ./api/\n    auto_start: false\n    env:\n      RAILS_ENV: development\n      THREADS: 5\n  Empty:\n    command: \"\"\n",
    );
    let setup = read(tmp.path()).unwrap();
    assert_eq!((setup.file, setup.tool), ("solo.yml", "Solo"));
    assert_eq!(
        setup.services,
        vec![
            ToolService {
                name: "web".into(),
                cmd: "npm run dev -- --port 5173".into(),
                cwd: String::new(),
                port: Some(5173),
                env: BTreeMap::new(),
            },
            ToolService {
                name: "queue-worker".into(),
                cmd: "bundle exec sidekiq".into(),
                cwd: "api".into(),
                port: None,
                env: env(&[("RAILS_ENV", "development"), ("THREADS", "5")]),
            },
        ]
    );
}

#[test]
fn reads_claude_launch_configurations_with_comments() {
    let tmp = tempfile::tempdir().unwrap();
    write(
        tmp.path(),
        ".claude/launch.json",
        r#"{
  // Preview servers
  "version": "0.0.1",
  "configurations": [
    { "name": "web", "runtimeExecutable": "npm", "runtimeArgs": ["run", "dev"], "port": 3000, "cwd": "${workspaceFolder}/apps/web" },
    /* the API */
    { "name": "api", "program": "server.js", "args": ["--name", "my api"], "env": { "DEBUG": "1", "PORT": 4000 }, },
    { "name": "docs", "url": "http://localhost:8080" },
  ],
}"#,
    );
    let setup = read(tmp.path()).unwrap();
    assert_eq!(setup.file, ".claude/launch.json");
    let got: Vec<(&str, &str, &str, Option<u16>)> = setup
        .services
        .iter()
        .map(|s| (s.name.as_str(), s.cmd.as_str(), s.cwd.as_str(), s.port))
        .collect();
    assert_eq!(
        got,
        vec![
            ("web", "npm run dev", "apps/web", Some(3000)),
            ("api", "node server.js --name 'my api'", "", None),
        ]
    );
    assert_eq!(
        setup.services[1].env,
        env(&[("DEBUG", "1"), ("PORT", "4000")])
    );
}

#[test]
fn reads_paradev_run_commands_and_names_them_apart() {
    let tmp = tempfile::tempdir().unwrap();
    write(
        tmp.path(),
        ".paradev/config.json",
        r#"{ "setup": ["bun install"], "cwd": "apps/web", "run": ["bun dev", "bun run storybook"] }"#,
    );
    let setup = read(tmp.path()).unwrap();
    assert_eq!(
        (setup.file, setup.tool),
        (".paradev/config.json", "Paradev")
    );
    let got: Vec<(&str, &str, &str)> = setup
        .services
        .iter()
        .map(|s| (s.name.as_str(), s.cmd.as_str(), s.cwd.as_str()))
        .collect();
    assert_eq!(
        got,
        vec![
            ("dev", "bun dev", "apps/web"),
            ("dev-2", "bun run storybook", "apps/web")
        ]
    );
}

#[test]
fn paradev_without_run_commands_runs_its_script_from_the_old_folder_too() {
    let tmp = tempfile::tempdir().unwrap();
    write(
        tmp.path(),
        ".superset/config.json",
        r#"{ "setup": ["bun install"] }"#,
    );
    write(tmp.path(), ".superset/run.sh", "bun dev\n");
    let setup = read(tmp.path()).unwrap();
    assert_eq!(setup.file, ".superset/config.json");
    assert_eq!(setup.services[0].cmd, "bash .superset/run.sh");
}

#[test]
fn a_file_that_runs_nothing_falls_through_to_the_next() {
    let tmp = tempfile::tempdir().unwrap();
    write(tmp.path(), "solo.yml", "name: x\n");
    write(
        tmp.path(),
        ".paradev/config.json",
        r#"{ "run": ["npm start"] }"#,
    );
    assert_eq!(read(tmp.path()).unwrap().file, ".paradev/config.json");
}

#[test]
fn jsonc_keeps_strings_whole() {
    let text = r#"{"a": "http://x//y", "b": "/* no */", "c": [1, 2,], } // end"#;
    let v: serde_json::Value = serde_json::from_str(&strip_jsonc(text)).unwrap();
    assert_eq!(v["a"], "http://x//y");
    assert_eq!(v["b"], "/* no */");
    assert_eq!(v["c"], serde_json::json!([1, 2]));
}

#[test]
fn jsonc_drops_a_comma_before_a_comment_and_a_bracket() {
    let text = "{\"a\": 1, // last\n}";
    let v: serde_json::Value = serde_json::from_str(&strip_jsonc(text)).unwrap();
    assert_eq!(v["a"], 1);
}
