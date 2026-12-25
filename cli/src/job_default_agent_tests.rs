use super::*;

fn warned(settings: &str, run: &str) -> bool {
    let dir = tempfile::tempdir().unwrap();
    let ctx = Ctx {
        lpm_dir: dir.path().to_path_buf(),
        socket_override: None,
    };
    std::fs::write(ctx.settings_path(), settings).unwrap();
    let body: Mapping = serde_norway::from_str(&format!("run: {run}")).unwrap();
    read_only_warning(&ctx, &body).is_some()
}

#[test]
fn warns_about_a_read_only_run_left_to_opencode() {
    let opencode = r#"{"aiCli":"opencode"}"#;
    assert!(warned(opencode, "{ prompt: x, access: read }"));
    assert!(!warned(
        opencode,
        "{ prompt: x, access: read, agent: codex }"
    ));
    assert!(!warned(opencode, "{ prompt: x }"));
    assert!(!warned(opencode, "{ cmd: make }"));
    assert!(!warned(
        r#"{"aiCli":"codex"}"#,
        "{ prompt: x, access: read }"
    ));
    assert!(!warned("{}", "{ prompt: x, access: read }"));
}
