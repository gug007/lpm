//! Committing some of a file's changes from the phone: the changes to pick from,
//! and the picks a commit, the look for secrets and an AI message carry.
use crate::gitparts::PickedParts;
use serde_json::{json, Value};

/// The phone may send `gitFileParts`, and `parts` with a `gitCommit` or a
/// `gitScanSecrets`. An older lpm would leave them out of the commit unsaid.
pub const FEATURE: &str = "gitCommitParts";

/// The picks in a message. One that can't be read is an error, so a commit never
/// goes on without it.
pub(super) fn picked(v: &Value) -> Result<Vec<PickedParts>, String> {
    match v.get("parts") {
        None | Some(Value::Null) => Ok(Vec::new()),
        Some(parts) => serde_json::from_value(parts.clone())
            .map_err(|_| "Couldn't read which changes were picked. Try again.".into()),
    }
}

/// The changes in one file, or none when it only goes in whole.
pub(super) fn file_reply(project: &str, root: String, v: &Value) -> Value {
    let path = v["path"].as_str().unwrap_or_default();
    let mut reply = match crate::gitparts::git_file_parts(root, path.to_string()) {
        Ok(found) => {
            // A diff cut short would leave changes out of sight.
            let found = found.filter(|f| !super::cap_git_diff(&f.diff).1);
            json!({ "t": "gitFileParts", "project": project, "ok": true, "file": found })
        }
        Err(error) => super::git_result_reply("gitFileParts", project, Err(error)),
    };
    reply["path"] = json!(path);
    reply["reqId"] = v["reqId"].clone();
    reply
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_pick_that_cannot_be_read_stops_the_commit() {
        assert_eq!(picked(&json!({})).unwrap(), Vec::new());
        assert_eq!(picked(&json!({ "parts": null })).unwrap(), Vec::new());
        let one = json!({ "parts": [{ "path": "a.ts", "stamp": "1:2", "parts": [0, 2] }] });
        assert_eq!(
            picked(&one).unwrap(),
            vec![PickedParts {
                path: "a.ts".into(),
                stamp: "1:2".into(),
                parts: vec![0, 2],
            }]
        );
        assert!(picked(&json!({ "parts": [{ "path": "a.ts" }] })).is_err());
        assert!(picked(&json!({ "parts": "a.ts" })).is_err());
    }
}
