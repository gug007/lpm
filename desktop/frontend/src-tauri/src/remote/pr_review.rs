//! Reviewing other people's pull requests from the phone (pr_inbox.rs,
//! pr_review_submit.rs): the ones waiting on you, one with its files and
//! discussion, and the review sent back with notes on lines; on your own, who
//! reviews it and bringing its base branch in (pr_branch_update.rs). Each asks
//! GitHub, so it answers on a worker through the out-queue.
use super::review::strings;
use crate::pr_review_submit::LineNote;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;

/// The phone may send `prReviewRequests`, `prReview`, `prFiles`,
/// `prSubmitReview`, `prReviewers`, `prSetReviewers` and `prUpdateBranch`.
pub const FEATURE: &str = "prReview";

pub(super) const VERBS: [&str; 7] = [
    "prReviewRequests",
    "prReview",
    "prFiles",
    "prSubmitReview",
    "prReviewers",
    "prSetReviewers",
    "prUpdateBranch",
];

pub(super) fn handle(out: &SyncSender<String>, t: &str, v: &Value) {
    let out = out.clone();
    let verb = t.to_string();
    let v = v.clone();
    std::thread::spawn(move || {
        let project = v["project"].as_str().unwrap_or_default().to_string();
        let number = v["number"].as_u64().unwrap_or_default();
        let result = crate::config::project_root(&project)
            .and_then(|(root, _)| answer(&verb, &root, number, &v));
        let mut reply = match result {
            Ok(body) => body,
            Err(error) => json!({ "ok": false, "error": error }),
        };
        reply["t"] = json!(verb);
        reply["project"] = json!(project);
        if verb != "prReviewRequests" {
            reply["number"] = json!(number);
        }
        let _ = out.try_send(reply.to_string());
    });
}

fn answer(verb: &str, root: &str, number: u64, v: &Value) -> Result<Value, String> {
    if verb != "prReviewRequests" && number == 0 {
        return Err("Which pull request?".into());
    }
    if crate::githost::gitlab(root).is_some() {
        return Err("Reviewing from your phone works with GitHub pull requests.".into());
    }
    Ok(match verb {
        "prReviewRequests" => json!({ "ok": true, "prs": crate::pr_inbox::review_requests(root)? }),
        "prReview" => {
            let (pr, discussion) = crate::pr_inbox::details(root, number)?;
            json!({ "ok": true, "pr": pr, "discussion": discussion })
        }
        "prFiles" => {
            let read = crate::pr_inbox::files(root, number)?;
            json!({ "ok": true, "files": read.files, "more": read.more, "commit": read.commit })
        }
        "prSubmitReview" => {
            let notes: Vec<LineNote> =
                serde_json::from_value(v["notes"].clone()).unwrap_or_default();
            let text = |k: &str| v[k].as_str().unwrap_or_default();
            crate::pr_review_submit::submit(
                root,
                number,
                text("verdict"),
                text("body"),
                text("commit"),
                &notes,
            )?;
            json!({ "ok": true, "verdict": text("verdict") })
        }
        "prReviewers" => {
            json!({ "ok": true, "reviewers": crate::pr_review_submit::reviewer_choices(root, number)? })
        }
        "prSetReviewers" => {
            crate::pr_review_submit::set_reviewers(
                root,
                number,
                &strings(&v["add"]),
                &strings(&v["remove"]),
            )?;
            json!({ "ok": true })
        }
        _ => {
            let update = crate::pr_branch_update::update(root, number)?;
            json!({ "ok": true, "upToDate": update.up_to_date, "pulled": update.pulled })
        }
    })
}
