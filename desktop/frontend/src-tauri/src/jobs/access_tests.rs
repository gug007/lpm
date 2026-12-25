use super::*;

fn prompt(agent: &str, access: &str) -> RunTarget {
    resolve_run(
        "p",
        &RunDef {
            prompt: "x".into(),
            agent: agent.into(),
            access: access.into(),
            ..Default::default()
        },
    )
    .unwrap()
}

#[test]
fn a_read_only_run_is_refused_only_when_the_default_is_opencode() {
    let opencode = || "opencode".to_string();
    assert!(check(&prompt("", "read"), opencode).is_err());
    assert!(check(&prompt("", "read"), || "codex".to_string()).is_ok());
    assert!(check(&prompt("codex", "read"), opencode).is_ok());
    assert!(check(&prompt("", "full"), opencode).is_ok());
    assert!(check(&RunTarget::Cmd("make".into()), opencode).is_ok());
}
