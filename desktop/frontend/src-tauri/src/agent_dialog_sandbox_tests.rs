// The cases of src/agentDialogSandbox.test.ts: what Claude Code's sandbox asks.
use super::*;

const RULE: &str =
    "────────────────────────────────────────────────────────────────────────────────";
const INPUT: [&str; 3] = [RULE, "❯ ", RULE];

fn screen<'a>(rows: &[&'a str]) -> Vec<&'a str> {
    rows.iter()
        .copied()
        .chain(["", "✻ Worked for 7s", ""])
        .chain(INPUT)
        .collect()
}

fn keys(dialog: &AgentDialog) -> Vec<(&str, String)> {
    dialog
        .options
        .iter()
        .map(|o| (o.label.as_str(), answer_keys(dialog, o)))
        .collect()
}

#[test]
fn reads_one_about_a_host() {
    let rows = screen(&[
        "  ⎿  HTTP/1.1 403 Not on the network sandbox's allowlist",
        "  ╭ Allow example.org in the sandbox?",
        "  ╰ ctrl+x y always · ctrl+x o this session · ctrl+x d deny · Learn more",
    ]);
    let dialog = read_sandbox_ask(&rows, 80).unwrap();
    assert_eq!(dialog.question, "Allow example.org in the sandbox?");
    assert!(dialog.details.is_empty());
    assert!(dialog.aside);
    assert_eq!(
        keys(&dialog),
        [
            ("Always", "\x18y".to_string()),
            ("This session", "\x18o".to_string()),
            ("Deny", "\x18d".to_string()),
        ]
    );
    assert!(parse(&rows, 80).is_none());
}

#[test]
fn reads_one_about_a_folder_over_two_rows() {
    let rows = screen(&[
        "  ⎿  cat: /Users/Shared/lpm-qa/cq/outside/note.txt: Operation not permitted",
        "  ╭ Allow /Users/Shared/lpm-qa/cq/outside in the sandbox? Sandboxed commands",
        "  │ could then read it",
        "  ╰ ctrl+x o this session · ctrl+x d deny · Learn more",
    ]);
    let dialog = read_sandbox_ask(&rows, 80).unwrap();
    assert_eq!(
        dialog.question,
        "Allow /Users/Shared/lpm-qa/cq/outside in the sandbox?"
    );
    assert_eq!(dialog.details, ["Sandboxed commands could then read it"]);
    assert_eq!(
        keys(&dialog),
        [
            ("This session", "\x18o".to_string()),
            ("Deny", "\x18d".to_string()),
        ]
    );
}

#[test]
fn joins_a_folder_too_long_for_its_row() {
    let rows = [
        "  ╭ Allow /Users/Shared/storefront/packages/checkout/src/components/payment/prov",
        "  │ iders/stripe in the sandbox? Sandboxed commands could then read it",
        "  ╰ ctrl+x o this session · ctrl+x d deny · Learn more",
    ];
    assert_eq!(
        read_sandbox_ask(&rows, 80).unwrap().question,
        "Allow /Users/Shared/storefront/packages/checkout/src/components/payment/providers/stripe in the sandbox?"
    );
}

#[test]
fn is_no_table_or_tree_the_agent_wrote_and_is_gone_once_answered() {
    let build = [
        "  ╭ Build",
        "  │ ok",
        "  ╰ ctrl+x o this session · ctrl+x d deny",
    ];
    assert!(read_sandbox_ask(&build, 80).is_none());
    assert!(read_sandbox_ask(&["  ╭ Ready to ship?", "  ╰ yes"], 80).is_none());
    assert!(read_sandbox_ask(&screen(&["  ⎿  ✔ Allowed for this session"]), 80).is_none());
}
