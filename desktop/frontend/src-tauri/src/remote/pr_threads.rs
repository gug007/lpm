//! The review comments still open on the branch's pull request, for the
//! phone's Review sheet: listed, replied to and resolved as the desktop's PR
//! card does (review_threads.rs).
use crate::phonefile::repo_file;
use crate::review_threads::ReviewThreads;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;

/// The phone may send `gitReviewThreads`, `gitReviewReply` and `gitReviewResolve`.
pub const FEATURE: &str = "gitReviewThreads";

pub(super) fn handle(out: &SyncSender<String>, t: &str, v: &Value) {
    let out = out.clone();
    let verb = t.to_string();
    let v = v.clone();
    std::thread::spawn(move || {
        let text = |k: &str| v[k].as_str().unwrap_or_default().to_string();
        let (project, thread) = (text("project"), text("thread"));
        let number = v["number"].as_u64().unwrap_or_default();
        let root = crate::config::project_root(&project).map(|(root, _)| root);
        let mut reply = match verb.as_str() {
            "gitReviewThreads" => match root.and_then(|root| open_threads(root, number)) {
                Ok(open) => {
                    json!({ "t": verb, "ok": true, "threads": open.threads, "prompt": open.prompt })
                }
                Err(error) => json!({ "t": verb, "ok": false, "error": error }),
            },
            "gitReviewReply" => answer(
                &verb,
                root.and_then(|root| {
                    crate::review_threads::reply_to_review_thread(
                        root,
                        number,
                        thread.clone(),
                        text("body"),
                    )
                }),
            ),
            _ => answer(
                &verb,
                root.and_then(|root| {
                    crate::review_threads::resolve_review_thread(root, number, thread.clone())
                }),
            ),
        };
        reply["project"] = json!(project);
        reply["number"] = json!(number);
        if verb != "gitReviewThreads" {
            reply["thread"] = json!(thread);
        }
        let _ = out.try_send(reply.to_string());
    });
}

/// A comment's file goes out as a path the phone can ask for, or empty when it
/// leads out of the project: the phone then shows no file to open.
fn open_threads(root: String, number: u64) -> Result<ReviewThreads, String> {
    let mut open = crate::review_threads::pull_request_threads(root.clone(), number)?;
    for thread in &mut open.threads {
        thread.path = repo_file(&root, &thread.path).unwrap_or_default();
    }
    Ok(open)
}

fn answer(verb: &str, r: Result<(), String>) -> Value {
    match r {
        Ok(()) => json!({ "t": verb, "ok": true }),
        Err(error) => json!({ "t": verb, "ok": false, "error": error }),
    }
}
