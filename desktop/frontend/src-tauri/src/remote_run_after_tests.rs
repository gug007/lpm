use super::*;

#[test]
fn an_agent_is_named_with_its_tab_unless_the_tab_is_only_called_after_it() {
    assert_eq!(
        agent_words("Claude", "Fix the login"),
        (
            "Claude finishes in Fix the login".to_string(),
            "after Claude".to_string()
        )
    );
    assert_eq!(agent_words("Claude", "Claude").0, "Claude finishes");
    assert_eq!(agent_words("Claude", "Claude 2").0, "Claude finishes");
    assert_eq!(agent_words("Codex", "  ").0, "Codex finishes");
}

#[test]
fn every_agent_has_a_short_name() {
    assert_eq!(agent_short("claude_code_abc"), "Claude");
    assert_eq!(agent_short("codex_pty-2"), "Codex");
    assert_eq!(agent_short("deploy"), "Agent");
}
