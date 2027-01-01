use super::tests::Sandbox;
use super::*;

fn listed_with(sb: &Sandbox, key: &str) -> Row {
    let mut places = sb.places();
    places.has_program = |program, _| program == "npx";
    let scan = save::scan(&places);
    list::rows(&scan, &places)
        .into_iter()
        .find(|r| r.key == key)
        .unwrap()
}

fn missing(sb: &Sandbox, key: &str) -> Option<String> {
    let problem = listed_with(sb, key).problem?;
    (problem.kind == "missing").then(|| problem.program.unwrap())
}

fn global(sb: &Sandbox, servers: &str) {
    sb.write(&sb.main(), &format!("{{ \"mcpServers\": {servers} }}"));
}

#[test]
fn a_server_whose_program_isnt_here_is_marked_with_its_name() {
    let sb = Sandbox::new("program");
    global(
        &sb,
        r#"{ "db": { "command": "uvx", "args": ["mcp-server-sqlite"] },
             "docs": { "command": "npx", "args": ["-y", "docs"] },
             "web": { "type": "http", "url": "https://uvx.example" } }"#,
    );
    let row = listed_with(&sb, "global:db");
    let problem = row.problem.unwrap();
    assert_eq!(problem.kind, "missing");
    assert_eq!(problem.program.as_deref(), Some("uvx"));
    assert!(problem.text.starts_with("uvx isn't installed"));
    assert_eq!(missing(&sb, "global:docs"), None);
    assert_eq!(missing(&sb, "global:web"), None);
}

#[test]
fn a_program_named_by_its_path_is_looked_for_there() {
    let sb = Sandbox::new("programpath");
    let tool = sb.root().join("tools").join("server.exe");
    sb.write(&tool, "");
    let there = serde_json::to_string(&tool.to_string_lossy()).unwrap();
    global(
        &sb,
        &format!(
            r#"{{ "there": {{ "command": {there} }},
                 "here": {{ "command": "./tools/server.exe" }},
                 "gone": {{ "command": "./tools/other" }},
                 "moved": {{ "command": "./tools/other", "cwd": "/elsewhere" }} }}"#
        ),
    );
    assert_eq!(missing(&sb, "global:there"), None);
    assert_eq!(missing(&sb, "global:here"), None);
    assert_eq!(
        missing(&sb, "global:gone").as_deref(),
        Some("./tools/other")
    );
    let gone = listed_with(&sb, "global:gone").problem.unwrap();
    assert!(gone.text.starts_with("./tools/other isn't there"));
    assert_eq!(missing(&sb, "global:moved"), None);
}

#[test]
fn a_command_lpm_cant_follow_is_never_called_missing() {
    let sb = Sandbox::new("programunclear");
    global(
        &sb,
        r#"{ "var": { "command": "${TOOLS}/server" },
             "home": { "command": "~/bin/server" },
             "own": { "command": "uvx", "env": { "PATH": "/opt/uv/bin" } },
             "empty": { "command": "" } }"#,
    );
    for key in ["global:var", "global:home", "global:own", "global:empty"] {
        assert_eq!(missing(&sb, key), None, "{key}");
    }
}

#[test]
fn one_switched_off_is_never_marked() {
    let sb = Sandbox::new("programoff");
    sb.write(
        &sb.codex(),
        "[mcp_servers.db]\ncommand = \"uvx\"\nenabled = false\n\n[mcp_servers.on]\ncommand = \"uvx\"\n",
    );
    assert_eq!(missing(&sb, "global:db"), None);
    assert_eq!(missing(&sb, "global:on").as_deref(), Some("uvx"));
}
