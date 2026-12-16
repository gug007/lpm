use super::*;

const CLAUDE: &str = r#"
  --output-format <format>              Output format (choices: "text", "json",
                                        "stream-json")
  --permission-mode <mode>              Permission mode to use for the session
                                        (choices: "acceptEdits", "auto",
                                        "bypassPermissions", "manual",
                                        "dontAsk", "plan")
  --permission-prompts <target>         Who answers (choices: "user", "none")
"#;
const GEMINI: &str = r#"
  -y, --yolo                      Automatically accept all actions  [boolean] [default: false]
      --approval-mode             Set the approval mode: default (prompt for approval), yolo (auto-approve all tools), plan (read-only mode)  [string] [choices: "default", "auto_edit", "yolo", "plan"]
      --policy                    Additional policy files  [array]
"#;

fn values(modes: &Value) -> Vec<&str> {
    let modes = modes.as_array().unwrap();
    modes.iter().map(|m| m["value"].as_str().unwrap()).collect()
}

#[test]
fn a_flags_values_are_read_over_its_own_lines_only() {
    let claude = choices(CLAUDE, "--permission-mode").unwrap();
    assert_eq!(
        claude,
        [
            "acceptEdits",
            "auto",
            "bypassPermissions",
            "manual",
            "dontAsk",
            "plan"
        ]
    );
    let gemini = choices(GEMINI, "--approval-mode").unwrap();
    assert_eq!(gemini, ["default", "auto_edit", "yolo", "plan"]);
    assert_eq!(choices(GEMINI, "--permission-mode"), None);
}

#[test]
fn only_planning_and_accepting_edits_are_offered() {
    let claude = offered(&CLIS[0], &choices(CLAUDE, "--permission-mode").unwrap());
    assert_eq!(values(&claude), ["", "plan", "acceptEdits"]);
    let gemini = offered(&CLIS[1], &choices(GEMINI, "--approval-mode").unwrap());
    assert_eq!(values(&gemini), ["", "plan", "acceptEdits"]);
}

#[test]
fn a_cli_is_offered_what_its_own_help_lists() {
    let older = ["default".to_string(), "auto_edit".into(), "yolo".into()];
    assert_eq!(values(&offered(&CLIS[1], &older)), ["", "acceptEdits"]);
    assert_eq!(offered(&CLIS[1], &["yolo".into()]), Value::Null);
}

#[test]
fn an_agent_without_modes_says_none() {
    let agents = json!([{ "id": "claude" }, { "id": "codex" }, { "id": "gemini" }]);
    let modes = [json!([{ "value": "", "label": "Default" }]), Value::Null];
    let reply = with_modes(agents, &modes);
    assert_eq!(reply["t"], "agentOptions");
    assert_eq!(reply["agents"][0]["modes"][0]["label"], "Default");
    assert!(reply["agents"][1].get("modes").is_none());
    assert!(reply["agents"][2].get("modes").is_none());
}
