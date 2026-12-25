//! The copies whose pull request has merged, for the phone's offer to remove them.
//! The sidebar's rule (`readMergedCopy` in mergedCopies.ts), read here since the
//! window may be closed or hidden. It runs `gh` or `glab` once per copy, so it
//! answers on a worker, one copy at a time.
use super::RemoteHub;
use crate::pull_request::PullRequestInfo;
use crate::rt::AppHandle;
use crate::services::ServiceState;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::mpsc::SyncSender;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::Manager;

/// The phone may send `mergedCopies`.
pub(super) const FEATURE: &str = "mergedCopies";

/// A copy found not merged isn't looked up again for this long, as in the sidebar.
const RECHECK: Duration = Duration::from_secs(5 * 60);

/// When each copy, by its folder, was last found not merged. A merged one is read
/// every time: new work in it takes it out of the offer.
#[derive(Default)]
pub(super) struct Lookups(Mutex<HashMap<String, Instant>>);

struct Copy {
    project: String,
    root: String,
}

pub(super) fn handle(hub: &RemoteHub, app: &AppHandle, out: &SyncSender<String>, v: &Value) {
    let (hub, app, out) = (hub.clone(), app.clone(), out.clone());
    let fresh = v["fresh"].as_str().unwrap_or_default().to_string();
    std::thread::spawn(move || {
        let services = app.state::<ServiceState>().snapshot();
        let projects = crate::config::list_projects(&services).unwrap_or_default();
        let copies = if checks_origin() {
            copies(&projects)
        } else {
            Vec::new()
        };
        let merged = hub.inner.merged_copies.read(copies, &fresh, |copy| {
            let pr = crate::pull_request::branch_pull_request(copy.root.clone())?;
            merged(&pr, || {
                let (status, files) = crate::git::git_status_and_files(&copy.root);
                status.is_git_repo
                    && files.is_empty()
                    && crate::copy_only_here::of_project(&copy.project)
                        .is_none_or(|only| only.off_head == 0 && only.stashes == 0)
            })
        });
        let _ = out.try_send(json!({ "t": "mergedCopies", "copies": merged }).to_string());
    });
}

/// Off stops the sidebar's own look at each copy's pull request too.
fn checks_origin() -> bool {
    crate::config::load_settings()["checkOrigin"] != false
}

/// The copies on this computer's own disk, but for any on its way out.
fn copies(projects: &[Value]) -> Vec<Copy> {
    let text = |p: &Value, key: &str| p[key].as_str().unwrap_or_default().to_string();
    projects
        .iter()
        .filter(|p| !text(p, "parentName").is_empty() && !text(p, "root").is_empty())
        .filter(|p| p["isRemote"] != true && text(p, "configError").is_empty())
        .map(|p| Copy {
            project: text(p, "name"),
            root: text(p, "root"),
        })
        .filter(|copy| !super::remove_copy::is_going(&copy.project))
        .collect()
}

/// A merged pull request that holds all of the copy's commits, or None. `clean`:
/// no uncommitted or untracked files, and no stashes or commits on another branch
/// that only the copy has, so removing it loses nothing.
fn merged(pr: &PullRequestInfo, clean: impl FnOnce() -> bool) -> Option<Value> {
    (pr.state == "MERGED" && pr.head_merged).then(|| {
        let mut merged = json!({ "number": pr.number, "title": pr.title, "clean": clean() });
        if let Some(host) = pr.host {
            merged["host"] = json!(host);
        }
        merged
    })
}

impl Lookups {
    /// The merged ones among `copies`, `fresh` looked up again whatever is known.
    /// Phones asking at once take turns, so the second finds the first's answers.
    fn read(
        &self,
        copies: Vec<Copy>,
        fresh: &str,
        look_up: impl Fn(&Copy) -> Option<Value>,
    ) -> Vec<Value> {
        let mut not_merged = self.0.lock().unwrap_or_else(|e| e.into_inner());
        not_merged.retain(|root, at| {
            at.elapsed() < RECHECK && copies.iter().any(|c| c.root == *root && c.project != fresh)
        });
        let mut found = Vec::new();
        for copy in copies {
            if not_merged.contains_key(&copy.root) {
                continue;
            }
            match look_up(&copy) {
                Some(mut merged) => {
                    merged["project"] = json!(copy.project);
                    found.push(merged);
                }
                None => {
                    not_merged.insert(copy.root, Instant::now());
                }
            }
        }
        found
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    fn copy(name: &str) -> Copy {
        Copy {
            project: name.into(),
            root: format!("/{name}"),
        }
    }

    #[test]
    fn a_merged_pull_request_with_every_commit_says_whose_it_is() {
        let pr = |state: &str, head_merged: bool, host| PullRequestInfo {
            number: 41,
            state: state.into(),
            head_merged,
            host,
            ..Default::default()
        };
        let on_github = merged(&pr("MERGED", true, None), || true).unwrap();
        assert_eq!(on_github, json!({ "number": 41, "title": "", "clean": true }));
        let on_gitlab = merged(&pr("MERGED", true, Some("gitlab")), || false).unwrap();
        assert_eq!(on_gitlab["host"], "gitlab");
        assert_eq!(on_gitlab["clean"], false);
        assert_eq!(merged(&pr("MERGED", false, None), || true), None);
        assert_eq!(merged(&pr("OPEN", true, None), || true), None);
    }

    #[test]
    fn only_a_copy_on_this_computers_disk_is_looked_up() {
        let projects = [
            json!({ "name": "shop", "root": "/shop" }),
            json!({ "name": "shop-copy", "root": "/shop-copy", "parentName": "shop" }),
            json!({ "name": "far", "root": "/far", "parentName": "shop", "isRemote": true }),
            json!({ "name": "bad", "root": "/bad", "parentName": "shop", "configError": "no" }),
        ];
        let names: Vec<String> = copies(&projects).into_iter().map(|c| c.project).collect();
        assert_eq!(names, ["shop-copy"]);
    }

    #[test]
    fn a_copy_not_merged_waits_and_a_merged_one_is_read_every_time() {
        let lookups = Lookups::default();
        let asked = RefCell::new(Vec::new());
        let read = |fresh: &str| {
            asked.borrow_mut().clear();
            let found = lookups.read(vec![copy("done"), copy("open")], fresh, |copy| {
                asked.borrow_mut().push(copy.root.clone());
                (copy.root == "/done").then(|| json!({ "number": 7, "title": "Fix", "clean": true }))
            });
            (found, asked.borrow().clone())
        };
        let (found, asked_first) = read("");
        assert_eq!(asked_first, ["/done", "/open"]);
        assert_eq!(
            found,
            [json!({ "project": "done", "number": 7, "title": "Fix", "clean": true })]
        );
        assert_eq!(read("").1, ["/done"]);
        assert_eq!(
            read("open").1,
            ["/done", "/open"],
            "just merged from the phone"
        );
    }
}
