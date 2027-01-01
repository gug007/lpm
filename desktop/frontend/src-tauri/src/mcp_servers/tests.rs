use super::def::{Agent, Group, Transport};
use super::form::{EntryInput, ServerInput};
use super::places::Places;
use super::*;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};

pub(super) const SECRET: &str = "sk-live-0123456789abcdefSECRET";

pub(super) struct Sandbox {
    pub dir: PathBuf,
}

impl Sandbox {
    pub fn new(tag: &str) -> Self {
        let dir = std::env::temp_dir().join(format!("lpm-mcp-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("proj")).unwrap();
        std::fs::create_dir_all(dir.join("main")).unwrap();
        std::fs::create_dir_all(dir.join("work")).unwrap();
        std::fs::create_dir_all(dir.join("codex")).unwrap();
        Sandbox { dir }
    }

    pub fn root(&self) -> PathBuf {
        self.dir.join("proj")
    }

    pub fn key(&self) -> String {
        self.root().to_string_lossy().into_owned()
    }

    pub fn main(&self) -> PathBuf {
        self.dir.join("main").join(".claude.json")
    }

    pub fn work(&self) -> PathBuf {
        self.dir.join("work").join(".claude.json")
    }

    pub fn codex(&self) -> PathBuf {
        self.dir.join("codex").join("config.toml")
    }

    pub fn places(&self) -> Places {
        let mut accounts = vec![("default".to_string(), self.main())];
        if self.work().exists() {
            accounts.push(("work".to_string(), self.work()));
        }
        Places {
            claude_accounts: accounts,
            account_names: [("work".to_string(), "Work".to_string())].into(),
            claude_config_dir: Some(self.dir.join("main").join(".claude")),
            codex_home: Some(self.dir.join("codex")),
            root: Some(self.root()),
            keys: vec![self.key()],
            has_program: |_, _| true,
        }
    }

    pub fn write(&self, path: &Path, text: &str) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, text).unwrap();
    }

    pub fn json(&self, path: &Path) -> Value {
        serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap()
    }

    pub fn list(&self) -> McpServers {
        listed(&self.places())
    }

    pub fn row(&self, key: &str) -> Row {
        self.list()
            .servers
            .into_iter()
            .find(|r| r.key == key)
            .unwrap_or_else(|| panic!("no row {key}"))
    }

    pub fn form(&self, key: &str) -> super::Form {
        let places = self.places();
        let scan = save::scan(&places);
        form::form(&list::sources_of(&scan, key).unwrap()).unwrap()
    }
}

impl Drop for Sandbox {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

pub(super) fn entry(key: &str, value: Option<&str>) -> EntryInput {
    EntryInput {
        key: key.into(),
        value: value.map(str::to_string),
        from_shell: None,
        was: None,
    }
}

pub(super) fn stdio(name: &str, group: Group, agents: &[Agent]) -> ServerInput {
    ServerInput {
        name: name.into(),
        previous: None,
        group,
        private: false,
        transport: Transport::Stdio,
        command: "npx".into(),
        args: vec!["-y".into(), "@upstash/context7-mcp".into()],
        url: String::new(),
        env: Vec::new(),
        headers: Vec::new(),
        agents: agents.to_vec(),
        base: Default::default(),
    }
}

pub(super) const MAIN: &str = r#"{
  "numStartups": 3,
  "mcpServers": {
    "zeta": {
      "type": "stdio",
      "command": "z",
      "args": [],
      "env": {}
    },
    "alpha": {
      "command": "a",
      "timeout": 5
    }
  },
  "projects": {},
  "theme": "dark"
}
"#;

#[test]
fn adding_a_global_server_keeps_every_other_byte_and_reaches_every_account() {
    let sb = Sandbox::new("add");
    sb.write(&sb.main(), MAIN);
    sb.write(&sb.work(), "{\n  \"oauthAccount\": null\n}\n");
    save::save(
        &sb.places(),
        &stdio("context7", Group::Global, &[Agent::Claude]),
    )
    .unwrap();
    let text = std::fs::read_to_string(sb.main()).unwrap();
    let expected = MAIN.replace(
        "      \"timeout\": 5\n    }\n  },",
        "      \"timeout\": 5\n    },\n    \"context7\": {\n      \"type\": \"stdio\",\n      \"command\": \"npx\",\n      \"args\": [\n        \"-y\",\n        \"@upstash/context7-mcp\"\n      ],\n      \"env\": {}\n    }\n  },",
    );
    assert_eq!(text, expected);
    let work = sb.json(&sb.work());
    assert_eq!(work["mcpServers"]["context7"]["command"], "npx");
    assert_eq!(work["oauthAccount"], Value::Null);
    let row = sb.row("global:context7");
    assert_eq!(row.sources.len(), 2);
    assert!(row.problem.is_none());
}

#[test]
fn editing_changes_only_the_members_lpm_models_and_keeps_unknown_ones() {
    let sb = Sandbox::new("edit");
    sb.write(&sb.main(), MAIN);
    let form = sb.form("global:alpha");
    let mut input = stdio("alpha", Group::Global, &[Agent::Claude]);
    input.previous = Some(form.key.clone());
    input.base = form.base.clone();
    input.command = "a2".into();
    input.args = vec![];
    save::save(&sb.places(), &input).unwrap();
    let text = std::fs::read_to_string(sb.main()).unwrap();
    assert!(text.contains("\"alpha\": {\n      \"command\": \"a2\",\n      \"timeout\": 5\n    }"));
    assert!(text.find("\"zeta\"").unwrap() < text.find("\"alpha\"").unwrap());
}

#[test]
fn an_edit_made_elsewhere_meanwhile_is_never_overwritten() {
    let sb = Sandbox::new("race");
    sb.write(&sb.main(), MAIN);
    let form = sb.form("global:alpha");
    sb.write(
        &sb.main(),
        &MAIN.replace("\"command\": \"a\"", "\"command\": \"changed-by-claude\""),
    );
    let before = std::fs::read_to_string(sb.main()).unwrap();
    let mut input = stdio("alpha", Group::Global, &[Agent::Claude]);
    input.previous = Some(form.key.clone());
    input.base = form.base;
    assert_eq!(save::save(&sb.places(), &input).unwrap_err(), "modified");
    assert_eq!(std::fs::read_to_string(sb.main()).unwrap(), before);
    assert_eq!(
        save::remove(&sb.places(), "global:alpha", &Default::default()).unwrap_err(),
        "modified"
    );
}

#[test]
fn a_file_with_comments_is_refused_and_left_as_it_was() {
    let sb = Sandbox::new("jsonc");
    sb.write(&sb.main(), MAIN);
    let mcp = sb.root().join(".mcp.json");
    let jsonc = "{\n  // shared servers\n  \"mcpServers\": {}\n}\n";
    sb.write(&mcp, jsonc);
    let mut input = stdio("db", Group::Project, &[Agent::Claude]);
    input.env = vec![entry("DATABASE_PASSWORD", Some(SECRET))];
    let err = save::save(&sb.places(), &input).unwrap_err();
    assert!(
        err.contains(".mcp.json") && err.contains("comments"),
        "{err}"
    );
    assert!(!err.contains(SECRET));
    assert_eq!(std::fs::read_to_string(&mcp).unwrap(), jsonc);
    assert!(sb.list().errors.iter().any(|e| e.contains(".mcp.json")));
}

#[test]
fn a_linked_claude_json_is_written_through_and_stays_a_link() {
    let sb = Sandbox::new("link");
    let real = sb.dir.join("dotfiles").join("claude.json");
    sb.write(&real, MAIN);
    #[cfg(unix)]
    std::os::unix::fs::symlink(&real, sb.main()).unwrap();
    #[cfg(windows)]
    if std::os::windows::fs::symlink_file(&real, sb.main()).is_err() {
        return;
    }
    save::save(
        &sb.places(),
        &stdio("context7", Group::Global, &[Agent::Claude]),
    )
    .unwrap();
    assert!(std::fs::symlink_metadata(sb.main())
        .unwrap()
        .file_type()
        .is_symlink());
    assert_eq!(sb.json(&real)["mcpServers"]["context7"]["command"], "npx");
}

#[test]
fn a_project_server_is_shared_in_mcp_json_and_allowed_for_this_person() {
    let sb = Sandbox::new("project");
    sb.write(&sb.main(), MAIN);
    save::save(
        &sb.places(),
        &stdio("context7", Group::Project, &[Agent::Claude]),
    )
    .unwrap();
    let mcp = sb.json(&sb.root().join(".mcp.json"));
    assert_eq!(
        mcp["mcpServers"]["context7"]["args"],
        json!(["-y", "@upstash/context7-mcp"])
    );
    let local = sb.json(&sb.root().join(".claude").join("settings.local.json"));
    assert_eq!(local["enabledMcpjsonServers"], json!(["context7"]));
    let row = sb.row("project:context7");
    assert!(row.on && row.switchable && !row.everywhere);
}

#[test]
fn a_cloned_mcp_json_server_waits_until_switched_on() {
    let sb = Sandbox::new("pending");
    sb.write(&sb.main(), MAIN);
    sb.write(
        &sb.root().join(".mcp.json"),
        "{\n  \"mcpServers\": {\n    \"cloned\": { \"command\": \"x\" }\n  }\n}\n",
    );
    let row = sb.row("project:cloned");
    assert!(!row.on);
    let problem = row.problem.unwrap();
    assert_eq!((problem.kind, problem.turned_down), ("approval", false));
    assert!(
        !sb.root().join(".claude").exists(),
        "nothing approved by listing"
    );
    sb.write(
        &sb.root().join(".claude").join("settings.local.json"),
        "{ \"disabledMcpjsonServers\": [\"cloned\"] }",
    );
    let problem = sb.row("project:cloned").problem.unwrap();
    assert_eq!((problem.kind, problem.turned_down), ("approval", true));
    save::set_enabled(&sb.places(), "project:cloned", true, None).unwrap();
    let local = sb.json(&sb.root().join(".claude").join("settings.local.json"));
    assert_eq!(local["enabledMcpjsonServers"], json!(["cloned"]));
    assert!(sb.row("project:cloned").on);
}

#[test]
fn switching_off_in_a_project_names_it_in_every_accounts_project_entry() {
    let sb = Sandbox::new("switch");
    sb.write(&sb.main(), MAIN);
    sb.write(
        &sb.work(),
        "{\n  \"mcpServers\": {\n    \"alpha\": { \"command\": \"a\", \"timeout\": 5 }\n  }\n}\n",
    );
    save::set_enabled(&sb.places(), "global:alpha", false, None).unwrap();
    for file in [sb.main(), sb.work()] {
        assert_eq!(
            sb.json(&file)["projects"][sb.key()]["disabledMcpServers"],
            json!(["alpha"])
        );
    }
    let row = sb.row("global:alpha");
    assert!(!row.on && !row.everywhere);
    save::set_enabled(&sb.places(), "global:alpha", true, None).unwrap();
    assert_eq!(
        sb.json(&sb.main())["projects"][sb.key()]["disabledMcpServers"],
        json!([])
    );
    assert!(sb.row("global:alpha").on);
}

#[test]
fn a_private_server_goes_under_the_projects_entry() {
    let sb = Sandbox::new("local");
    sb.write(&sb.main(), MAIN);
    let mut input = stdio("mine", Group::Project, &[Agent::Claude]);
    input.private = true;
    save::save(&sb.places(), &input).unwrap();
    assert_eq!(
        sb.json(&sb.main())["projects"][sb.key()]["mcpServers"]["mine"]["command"],
        "npx"
    );
    assert!(!sb.root().join(".mcp.json").exists());
    input.agents.push(Agent::Codex);
    input.name = "mine2".into();
    assert!(save::save(&sb.places(), &input)
        .unwrap_err()
        .contains("Codex"));
}

#[test]
fn a_kept_secret_stays_in_the_file_and_out_of_everything_lpm_shows_or_says() {
    let sb = Sandbox::new("secret");
    sb.write(&sb.main(), MAIN);
    let mut input = stdio("db", Group::Global, &[Agent::Claude]);
    input.env = vec![
        entry("DATABASE_PASSWORD", Some(SECRET)),
        entry("HOME_DIR", Some("${HOME}")),
    ];
    assert!(!format!("{input:?}").contains(SECRET));
    save::save(&sb.places(), &input).unwrap();

    let listed = serde_json::to_string(&sb.list()).unwrap();
    assert!(!listed.contains(SECRET));
    let row = sb.row("global:db");
    assert_eq!(row.env_keys, vec!["DATABASE_PASSWORD", "HOME_DIR"]);
    assert_eq!(row.problem.as_ref().unwrap().kind, "secret");

    let form = sb.form("global:db");
    let shown = serde_json::to_string(&form).unwrap();
    assert!(!shown.contains(SECRET), "{shown}");
    assert!(form.env[0].hidden && form.env[0].value.is_none());
    assert_eq!(form.env[1].from_shell.as_deref(), Some("HOME"));
    assert!(form.json.contains("${DATABASE_PASSWORD}"));

    let mut again = stdio("db", Group::Global, &[Agent::Claude]);
    again.previous = Some(form.key.clone());
    again.base = form.base.clone();
    again.env = vec![entry("DATABASE_PASSWORD", None), entry("HOME_DIR", None)];
    again.command = "node".into();
    save::save(&sb.places(), &again).unwrap();
    let env = &sb.json(&sb.main())["mcpServers"]["db"]["env"];
    assert_eq!(env["DATABASE_PASSWORD"], SECRET);
    assert_eq!(env["HOME_DIR"], "${HOME}");

    let mut missing = again.clone();
    missing.base = sb.form("global:db").base;
    missing.env = vec![entry("NEW_TOKEN", None)];
    let err = save::save(&sb.places(), &missing).unwrap_err();
    assert!(err.contains("NEW_TOKEN") && !err.contains(SECRET));

    let def = super::def::from_claude(&sb.json(&sb.main())["mcpServers"]["db"]).unwrap();
    assert!(!format!("{def:?}").contains(SECRET));
    sb.write(
        &sb.main(),
        &std::fs::read_to_string(sb.main())
            .unwrap()
            .replacen('{', "{ // x\n", 1),
    );
    let err = save::save(
        &sb.places(),
        &stdio("other", Group::Global, &[Agent::Claude]),
    )
    .unwrap_err();
    assert!(!err.contains(SECRET), "{err}");
    assert!(sb.list().errors.iter().all(|e| !e.contains(SECRET)));
}

#[test]
fn renaming_moves_the_definition_and_a_taken_name_is_refused() {
    let sb = Sandbox::new("rename");
    sb.write(&sb.main(), MAIN);
    let form = sb.form("global:alpha");
    let mut input = stdio("zeta", Group::Global, &[Agent::Claude]);
    input.previous = Some(form.key.clone());
    input.base = form.base.clone();
    assert!(save::save(&sb.places(), &input)
        .unwrap_err()
        .contains("already has"));
    input.name = "beta".into();
    save::save(&sb.places(), &input).unwrap();
    let servers = &sb.json(&sb.main())["mcpServers"];
    assert!(servers.get("alpha").is_none());
    assert_eq!(servers["beta"]["command"], "npx");
    assert!(servers.get("zeta").is_some());
}

#[test]
fn a_global_server_the_project_redefines_says_the_projects_runs() {
    let sb = Sandbox::new("shadow");
    sb.write(&sb.main(), MAIN);
    sb.write(
        &sb.root().join(".mcp.json"),
        "{\n  \"mcpServers\": {\n    \"alpha\": { \"command\": \"a\" }\n  }\n}\n",
    );
    sb.write(
        &sb.root().join(".claude").join("settings.local.json"),
        "{\n  \"enabledMcpjsonServers\": [\"alpha\"]\n}\n",
    );
    assert_eq!(sb.row("global:alpha").problem.unwrap().kind, "shadowed");
    assert!(sb.row("project:alpha").problem.is_none());
}

#[test]
fn with_no_project_open_claude_servers_have_no_switch() {
    let sb = Sandbox::new("noproject");
    sb.write(&sb.main(), MAIN);
    let mut places = sb.places();
    places.root = None;
    places.keys.clear();
    let rows = listed(&places).servers;
    let alpha = rows.iter().find(|r| r.key == "global:alpha").unwrap();
    assert!(!alpha.switchable && alpha.on);
    assert!(save::set_enabled(&places, "global:alpha", false, None).is_err());
    assert!(save::save(&places, &stdio("p", Group::Project, &[Agent::Claude])).is_err());
}

#[test]
fn an_http_server_with_a_header_from_the_shell() {
    let sb = Sandbox::new("http");
    sb.write(&sb.main(), MAIN);
    let mut input = stdio("figma", Group::Global, &[Agent::Claude]);
    input.transport = Transport::Http;
    input.url = "https://mcp.figma.com/mcp".into();
    input.headers = vec![EntryInput {
        key: "X-Api-Key".into(),
        value: None,
        from_shell: Some("FIGMA_KEY".into()),
        was: None,
    }];
    save::save(&sb.places(), &input).unwrap();
    assert_eq!(
        sb.json(&sb.main())["mcpServers"]["figma"],
        json!({ "type": "http", "url": "https://mcp.figma.com/mcp", "headers": { "X-Api-Key": "${FIGMA_KEY}" } })
    );
    input.url = "ftp://nope".into();
    input.name = "bad".into();
    assert!(save::save(&sb.places(), &input).is_err());
}
