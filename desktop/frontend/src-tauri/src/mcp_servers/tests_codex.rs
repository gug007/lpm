use super::def::{Agent, Group, Transport};
use super::form::EntryInput;
use super::tests::{entry, stdio, Sandbox};
use super::*;

const CONFIG: &str = r#"# my Codex settings
model = "gpt-5"

[mcp_servers.node_repl]   # the REPL
command = "node"
args = ["repl.js"]
enabled = false

[mcp_servers."odd.name"]
url = "https://example.com/mcp"
bearer_token_env_var = "ODD_TOKEN"

[tui]
status_line = ["model"]
"#;

#[test]
fn adding_keeps_comments_layout_and_other_servers() {
    let sb = Sandbox::new("codex-add");
    sb.write(&sb.codex(), CONFIG);
    let mut input = stdio("context7", Group::Global, &[Agent::Codex]);
    input.env = vec![
        entry("LOG_LEVEL", Some("debug")),
        EntryInput {
            key: "GITHUB_TOKEN".into(),
            value: None,
            from_shell: Some("GITHUB_TOKEN".into()),
            was: None,
        },
    ];
    save::save(&sb.places(), &input).unwrap();
    let text = std::fs::read_to_string(sb.codex()).unwrap();
    let expected = CONFIG.replace(
        "[tui]",
        "[mcp_servers.context7]\ncommand = \"npx\"\nargs = [\"-y\", \"@upstash/context7-mcp\"]\nenv = { LOG_LEVEL = \"debug\" }\nenv_vars = [\"GITHUB_TOKEN\"]\n\n[tui]",
    );
    assert_eq!(
        text, expected,
        "only the new table, beside the other servers"
    );
    let row = sb.row("global:context7");
    assert_eq!(row.agents.len(), 1);
    assert!(row.everywhere && row.switchable && row.on);
}

#[test]
fn the_switch_writes_enabled_and_takes_it_away_again() {
    let sb = Sandbox::new("codex-switch");
    sb.write(&sb.codex(), CONFIG);
    let repl = sb.row("global:node_repl");
    assert!(!repl.on && repl.everywhere);
    save::set_enabled(&sb.places(), "global:node_repl", true, None).unwrap();
    let text = std::fs::read_to_string(sb.codex()).unwrap();
    assert!(text.contains(
        "[mcp_servers.node_repl]   # the REPL\ncommand = \"node\"\nargs = [\"repl.js\"]\n\n"
    ));
    assert!(!text.contains("enabled"));
    save::set_enabled(&sb.places(), "global:odd.name", false, None).unwrap();
    let text = std::fs::read_to_string(sb.codex()).unwrap();
    assert!(text.contains("[mcp_servers.\"odd.name\"]\nurl = \"https://example.com/mcp\"\nbearer_token_env_var = \"ODD_TOKEN\"\nenabled = false\n"));
    assert!(!sb.row("global:odd.name").on);
}

#[test]
fn a_bearer_token_from_the_shell_reads_as_an_authorization_header() {
    let sb = Sandbox::new("codex-bearer");
    sb.write(&sb.codex(), CONFIG);
    let form = sb.form("global:odd.name");
    assert_eq!(form.transport, Transport::Http);
    assert_eq!(form.headers[0].key, "Authorization");
    assert_eq!(
        form.headers[0].value.as_deref(),
        Some("Bearer ${ODD_TOKEN}")
    );
    let mut input = stdio("odd.name", Group::Global, &[Agent::Codex, Agent::Claude]);
    input.previous = Some(form.key.clone());
    input.base = form.base.clone();
    input.transport = Transport::Http;
    input.url = "https://example.com/mcp2".into();
    input.headers = vec![entry("Authorization", None)];
    save::save(&sb.places(), &input).unwrap();
    let text = std::fs::read_to_string(sb.codex()).unwrap();
    assert!(
        text.contains("url = \"https://example.com/mcp2\"\nbearer_token_env_var = \"ODD_TOKEN\"")
    );
    let claude = sb.json(&sb.main());
    assert_eq!(
        claude["mcpServers"]["odd.name"]["headers"]["Authorization"],
        "Bearer ${ODD_TOKEN}"
    );
    let row = sb.row("global:odd.name");
    assert_eq!(row.agents.len(), 2);
    assert!(row.problem.is_none(), "{:?}", row.problem);
}

#[test]
fn codex_refuses_what_it_cant_run() {
    let sb = Sandbox::new("codex-refuse");
    sb.write(&sb.codex(), CONFIG);
    let mut sse = stdio("old", Group::Global, &[Agent::Codex]);
    sse.transport = Transport::Sse;
    sse.url = "https://example.com/sse".into();
    assert!(save::save(&sb.places(), &sse).unwrap_err().contains("SSE"));
    let mut renamed_var = stdio("x", Group::Global, &[Agent::Codex]);
    renamed_var.env = vec![EntryInput {
        key: "API_KEY".into(),
        value: None,
        from_shell: Some("MY_API_KEY".into()),
        was: None,
    }];
    assert!(save::save(&sb.places(), &renamed_var)
        .unwrap_err()
        .contains("own name"));
    assert_eq!(std::fs::read_to_string(sb.codex()).unwrap(), CONFIG);
}

#[test]
fn an_invalid_toml_file_is_named_without_quoting_it() {
    let sb = Sandbox::new("codex-bad");
    let bad = "[mcp_servers.x]\ncommand = \"node\"\nenv = { KEY = \"sk-live-zzzzzzzzzzzzzzzz\" \n";
    sb.write(&sb.codex(), bad);
    let errors = sb.list().errors;
    assert_eq!(errors.len(), 1);
    assert!(
        errors[0].contains("config.toml") && errors[0].contains("line 3"),
        "{errors:?}"
    );
    assert!(!errors[0].contains("sk-live"));
    let err = save::save(&sb.places(), &stdio("y", Group::Global, &[Agent::Codex])).unwrap_err();
    assert!(!err.contains("sk-live"), "{err}");
    assert_eq!(std::fs::read_to_string(sb.codex()).unwrap(), bad);
}

#[test]
fn a_projects_own_setting_switches_a_global_server_there() {
    let sb = Sandbox::new("codex-override");
    let trusted = format!(
        "{CONFIG}\n[projects.'{}']\ntrust_level = \"trusted\"\n",
        sb.key()
    );
    sb.write(&sb.codex(), &trusted);
    sb.write(
        &sb.root().join(".codex").join("config.toml"),
        "[mcp_servers.node_repl]\nenabled = true\n",
    );
    let row = sb.row("global:node_repl");
    assert!(
        row.on && !row.everywhere,
        "the project's setting wins there"
    );
    save::set_enabled(&sb.places(), "global:node_repl", false, None).unwrap();
    assert_eq!(
        std::fs::read_to_string(sb.root().join(".codex").join("config.toml")).unwrap(),
        "[mcp_servers.node_repl]\nenabled = false\n"
    );
    assert_eq!(std::fs::read_to_string(sb.codex()).unwrap(), trusted);
}

#[test]
fn a_project_server_for_both_agents_and_removing_it_from_both() {
    let sb = Sandbox::new("codex-project");
    sb.write(&sb.codex(), CONFIG);
    save::save(
        &sb.places(),
        &stdio("ctx", Group::Project, &[Agent::Claude, Agent::Codex]),
    )
    .unwrap();
    let project_toml = sb.root().join(".codex").join("config.toml");
    assert!(std::fs::read_to_string(&project_toml)
        .unwrap()
        .contains("[mcp_servers.ctx]"));
    let row = sb.row("project:ctx");
    assert_eq!(row.agents.len(), 2);
    assert_eq!(row.problem.as_ref().map(|p| p.kind), Some("trust"));
    let form = sb.form("project:ctx");
    save::remove(&sb.places(), "project:ctx", &form.base).unwrap();
    assert!(!std::fs::read_to_string(&project_toml)
        .unwrap()
        .contains("ctx"));
    assert!(sb.json(&sb.root().join(".mcp.json"))["mcpServers"]
        .get("ctx")
        .is_none());
    assert!(sb.list().servers.iter().all(|r| r.name != "ctx"));
}

#[test]
fn dropping_an_agent_takes_the_server_out_of_its_file_only() {
    let sb = Sandbox::new("codex-drop");
    sb.write(&sb.codex(), CONFIG);
    save::save(
        &sb.places(),
        &stdio("ctx", Group::Global, &[Agent::Claude, Agent::Codex]),
    )
    .unwrap();
    let form = sb.form("global:ctx");
    let mut input = stdio("ctx", Group::Global, &[Agent::Claude]);
    input.previous = Some(form.key.clone());
    input.base = form.base;
    save::save(&sb.places(), &input).unwrap();
    assert_eq!(std::fs::read_to_string(sb.codex()).unwrap(), CONFIG);
    assert_eq!(sb.json(&sb.main())["mcpServers"]["ctx"]["command"], "npx");
}
