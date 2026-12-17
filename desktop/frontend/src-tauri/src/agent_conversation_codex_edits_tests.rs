use super::*;
use serde_json::json;

fn changed(path: &str, change: Value) -> ToolCall {
    file_changes(&json!({"changes": {path: change}})).remove(0)
}

fn counts(diff: &str) -> (Option<usize>, Option<usize>) {
    let call = changed("/p/a.sql", json!({"type": "update", "unified_diff": diff}));
    (call.added, call.removed)
}

#[test]
fn a_changed_line_that_reads_like_a_header_counts() {
    assert_eq!(
        counts("@@ -1,2 +1,2 @@\n--- Products\n+++ Products\n create table products (\n"),
        (Some(1), Some(1))
    );
    assert_eq!(
        counts("--- a/a.sql\n+++ b/a.sql\n@@ -1 +1 @@\n-x\n+y\n"),
        (Some(1), Some(1))
    );
}

#[test]
fn a_renamed_file_goes_by_its_new_name() {
    let renamed = |from: &str, to: &str| {
        let diff = "@@ -1 +1 @@\n-x\n+y\n";
        changed(
            from,
            json!({"type": "update", "unified_diff": diff, "move_path": to}),
        )
    };
    let call = renamed("/p/src/cart.py", "/p/src/basket.py");
    assert_eq!(
        (
            call.verb.as_str(),
            call.subject.as_str(),
            call.path.as_str()
        ),
        ("Renaming", "basket.py", "/p/src/basket.py")
    );
    assert_eq!(call.note, "from cart.py");
    let moved = renamed("/p/src/cart.py", "/p/lib/cart.py");
    assert_eq!(moved.note, "from src/cart.py");
}
