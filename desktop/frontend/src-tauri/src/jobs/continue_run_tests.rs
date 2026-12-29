use super::*;

fn entry(session: Option<&str>, copy: Option<&str>) -> HistoryEntry {
    HistoryEntry {
        session: session.map(str::to_string),
        copy: copy.map(str::to_string),
        ..HistoryEntry::default()
    }
}

fn placed(entry: &HistoryEntry) -> Option<String> {
    let mut root = |target: &str| (target != "web-gone").then(|| format!("/code/{target}"));
    let filed = |root: &str, session: &str| session == "claude-1" && !root.is_empty();
    place("web", entry, &mut root, &filed)
}

#[test]
fn a_claude_run_goes_on_in_the_project_or_copy_it_worked_in() {
    assert_eq!(
        placed(&entry(Some("claude-1"), None)).as_deref(),
        Some("web")
    );
    assert_eq!(
        placed(&entry(Some("claude-1"), Some("web-x1"))).as_deref(),
        Some("web-x1")
    );
}

#[test]
fn a_run_with_nothing_to_resume_or_nowhere_to_do_it_doesnt_offer_to() {
    assert_eq!(placed(&entry(None, None)), None);
    assert_eq!(placed(&entry(Some("codex-1"), None)), None);
    assert_eq!(placed(&entry(Some("claude-1"), Some("web-gone"))), None);
}

#[test]
fn a_standalone_run_has_no_project_to_open_a_tab_in() {
    assert_eq!(root_of(""), None);
}
