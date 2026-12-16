// The cases of src/agentDialogRemarks.test.ts: what Claude says about the call
// under its last dashed rule, above the question.
use super::*;

const SOLID: &str =
    "────────────────────────────────────────────────────────────────────────────────";
const DASHED: &str =
    "╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌";

#[test]
fn joins_a_warning_the_cli_wrapped_beside_its_gutter() {
    let lines = [
        SOLID,
        " Bash command",
        " Find the prices",
        DASHED,
        " cd src && touch price.tmp && npm --version",
        DASHED,
        " │ Compound command contains cd with write operation - manual approval required",
        " │ to prevent path resolution bypass",
        " Do you want to proceed?",
        " ❯ 1. Yes",
        "   2. Yes, and don't ask again for touch price.tmp and npm --version commands",
        "      in /work/storefront",
        "   3. Yes, and switch to auto mode · auto mode handles these prompts for you",
        "   4. No",
        " tab to amend · esc to cancel",
    ];
    let dialog = parse(&lines, 80).unwrap();
    assert_eq!(dialog.question, "Do you want to proceed?");
    assert_eq!(
        dialog.remarks,
        ["Compound command contains cd with write operation - manual approval required to prevent path resolution bypass"]
    );
}

#[test]
fn keeps_an_mcp_tools_name_and_description_line_by_line() {
    let lines = [
        SOLID,
        " Tool use",
        " cafe — Order Coffee Tool: (MCP)",
        DASHED,
        " drink: \"flat white\"",
        " size: \"large\"",
        DASHED,
        " About the cafe — Order Coffee Tool:",
        " │ Order a coffee for pickup",
        " │ This tool: cafe — Order Coffee",
        " Do you want to proceed?",
        " ❯ 1. Yes",
        "   2. Yes, and don't ask again for this tool in this project",
        "   3. No",
        " tab to amend · esc to cancel",
    ];
    let dialog = parse(&lines, 80).unwrap();
    assert_eq!(
        dialog.remarks,
        [
            "About the cafe — Order Coffee Tool:",
            "Order a coffee for pickup",
            "This tool: cafe — Order Coffee",
        ]
    );
    assert_eq!(
        serde_json::to_value(&dialog).unwrap()["remarks"][1],
        "Order a coffee for pickup"
    );
}

#[test]
fn reads_a_warning_without_a_gutter() {
    let lines = [
        SOLID,
        " Bash command",
        " Check each script and write the result",
        DASHED,
        " │ for f in $(find . -name '*.js'); do node --check \"$f\" || exit 1; done",
        DASHED,
        " A variable in this command can't be checked before it runs",
        " Do you want to proceed?",
        " ❯ 1. Yes",
        "   2. Yes, and switch to auto mode · auto mode handles these prompts for you",
        "   3. No",
        " tab to amend · esc to cancel",
    ];
    assert_eq!(
        parse(&lines, 80).unwrap().remarks,
        ["A variable in this command can't be checked before it runs"]
    );
}

#[test]
fn has_none_when_only_the_question_is_under_the_last_rule() {
    let lines = [
        SOLID,
        " Edit file",
        " src/cart.py",
        DASHED,
        "  8      quantity: int = 1",
        "  9  +   note: str = \"\"",
        DASHED,
        " Do you want to make this edit to cart.py?",
        " ❯ 1. Yes",
        "   2. Yes, and switch to accept edits (shift+tab)",
        "   3. No",
    ];
    let dialog = parse(&lines, 80).unwrap();
    assert!(dialog.remarks.is_empty());
    assert!(serde_json::to_value(&dialog)
        .unwrap()
        .get("remarks")
        .is_none());
}

#[test]
fn has_none_without_a_dashed_rule() {
    let lines = [
        SOLID,
        " Bash command",
        " ls",
        "",
        " Do you want to proceed?",
        " ❯ 1. Yes",
        "   2. No",
    ];
    assert!(parse(&lines, 80).unwrap().remarks.is_empty());
}
