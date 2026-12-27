//! The phone's Switch Branch sheet, beyond the list itself: each branch's pull
//! request, asked of the host once the list is up.
use crate::branch_links::branch_pulls;
use crate::config;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;

/// The phone may send `gitBranchPulls`.
pub(super) const PULLS_FEATURE: &str = "gitBranchPulls";
/// `gitCreateBranch` takes the `issue` the branch is for.
pub(super) const ISSUE_FEATURE: &str = "gitBranchIssue";

/// Off the read loop: `gh` asks GitHub.
pub(super) fn pulls(out: &SyncSender<String>, project: String) {
    let out = out.clone();
    std::thread::spawn(move || {
        let _ = out.try_send(reply(&project).to_string());
    });
}

fn reply(project: &str) -> Value {
    match config::project_root(project) {
        Ok((cwd, _)) => json!({ "t": "gitBranchPulls", "project": project, "ok": true,
            "pulls": branch_pulls(cwd) }),
        Err(e) => json!({ "t": "gitBranchPulls", "project": project, "ok": false, "error": e }),
    }
}

#[cfg(test)]
mod tests {
    use super::reply;

    #[test]
    fn a_project_nobody_has_is_said_so() {
        let reply = reply("no-such-project-anywhere");
        assert_eq!(reply["t"], "gitBranchPulls");
        assert_eq!(reply["ok"], false);
        assert_eq!(reply["project"], "no-such-project-anywhere");
        assert!(reply["pulls"].is_null());
    }
}
