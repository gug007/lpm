//! The files a Codex change made, deleted, edited and renamed.
use crate::agent_conversation::{base_name, str_of, ToolCall, What};
use serde_json::Value;

/// Each file of a change, in the order of their paths.
pub(crate) fn file_changes(item: &Value) -> Vec<ToolCall> {
    let Some(changes) = item.get("changes").and_then(Value::as_object) else {
        return Vec::new();
    };
    changes
        .iter()
        .map(|(path, change)| file_change(path, change))
        .collect()
}

fn file_change(path: &str, change: &Value) -> ToolCall {
    let kind = str_of(change, "type");
    let renamed = renamed_to(change);
    let (doing, done) = match kind {
        "add" => ("Creating", "Created"),
        "delete" => ("Deleting", "Deleted"),
        _ if renamed.is_some() => ("Renaming", "Renamed"),
        _ => ("Editing", "Edited"),
    };
    let mut call = ToolCall::file(What::Edit, doing, renamed.unwrap_or(path)).then(done);
    if renamed.is_some() {
        call.note = format!("from {}", old_name(path, &call.subject));
    }
    match kind {
        "add" => call.added = Some(str_of(change, "content").lines().count()),
        "delete" => {}
        _ => {
            let (added, removed) = diff_counts(str_of(change, "unified_diff"));
            (call.added, call.removed) = (Some(added), Some(removed));
        }
    }
    call
}

/// What the file was called, with its folder when only that changed.
fn old_name<'a>(path: &'a str, new_name: &str) -> &'a str {
    let name = base_name(path);
    if name != new_name {
        return name;
    }
    let folder = path[..path.len() - name.len()].trim_end_matches(['/', '\\']);
    &path[folder.len() - base_name(folder).len()..]
}

/// Where a change left the file, when it isn't where it was.
pub(crate) fn renamed_to(change: &Value) -> Option<&str> {
    Some(str_of(change, "move_path")).filter(|path| !path.is_empty())
}

/// Lines added and removed. A removed line can itself start with "--", as a SQL
/// comment does, which reads like a file's header: headers only come ahead of
/// the first hunk.
fn diff_counts(diff: &str) -> (usize, usize) {
    let hunks = || diff.lines().skip_while(|line| !line.starts_with("@@"));
    let counted = |sign: char| hunks().filter(|line| line.starts_with(sign)).count();
    (counted('+'), counted('-'))
}

#[cfg(test)]
#[path = "agent_conversation_codex_edits_tests.rs"]
mod tests;
