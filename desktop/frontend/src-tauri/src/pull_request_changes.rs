//! What a pull request changes, read without checking it out: its commits are
//! fetched into the repository, with no branch, worktree or ref of their own,
//! and compared with where it left its base branch.
use crate::git::{changed_files_between, command_out, git_out, ChangedFile};
use crate::gitbringapply::has_object;
use crate::githost::origin_parts;
use crate::gitorigin::quiet_git_command;
use crate::pr_watch_github::ask;
use serde::{Deserialize, Serialize};

const QUERY: &str = "\
query($owner:String!,$name:String!,$number:Int!){\
repository(owner:$owner,name:$name){url pullRequest(number:$number){\
baseRefName baseRefOid headRefOid}}}";

#[derive(Serialize)]
pub struct PullChanges {
    /// The commit the pull request's own work comes after.
    pub base: String,
    pub head: String,
    pub files: Vec<ChangedFile>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Ends {
    base_ref_name: String,
    base_ref_oid: String,
    head_ref_oid: String,
}

/// What pull request `number` of `cwd`'s repository changes, as it is now.
#[tauri::command(async)]
pub fn pull_request_changes(cwd: String, number: u64) -> Result<PullChanges, String> {
    let (repository, ends) = parse(&ask(&cwd, QUERY, &["-F", &format!("number={number}")])?)?;
    if !has_object(&cwd, &ends.head_ref_oid) || !has_object(&cwd, &ends.base_ref_oid) {
        fetch(
            &cwd,
            &source_of(&cwd, &repository),
            number,
            &ends.base_ref_name,
        )?;
    }
    between(&cwd, &ends.base_ref_oid, &ends.head_ref_oid)
}

fn parse(json: &str) -> Result<(String, Ends), String> {
    let unreadable = |e: String| format!("Couldn't read GitHub's answer: {e}");
    let reply: serde_json::Value =
        serde_json::from_str(json).map_err(|e| unreadable(e.to_string()))?;
    let repository = &reply["data"]["repository"];
    let ends =
        Ends::deserialize(&repository["pullRequest"]).map_err(|e| unreadable(e.to_string()))?;
    let url = repository["url"].as_str().unwrap_or_default().to_string();
    Ok((url, ends))
}

/// The remote `url`'s repository goes by here, whose sign-in already works, or
/// the URL itself. The path alone tells them apart: an SSH remote can name its
/// host by an alias.
fn source_of(cwd: &str, url: &str) -> String {
    let wanted = origin_parts(url).map(|(_, path)| path.to_lowercase());
    git_out(cwd, &["remote", "-v"])
        .unwrap_or_default()
        .lines()
        .filter_map(|line| {
            let mut words = line.split_whitespace();
            Some((words.next()?, words.next()?))
        })
        .find(|(_, at)| {
            wanted.is_some() && origin_parts(at).map(|(_, p)| p.to_lowercase()) == wanted
        })
        .map_or_else(|| url.to_string(), |(name, _)| name.to_string())
}

/// Brings the commits alone: with no refmap, not even a remote branch moves.
fn fetch(cwd: &str, from: &str, number: u64, base: &str) -> Result<(), String> {
    let command = quiet_git_command(
        cwd,
        &[
            "fetch",
            "--quiet",
            "--no-tags",
            "--no-recurse-submodules",
            "--no-write-fetch-head",
            "--refmap=",
            from,
            &format!("refs/pull/{number}/head"),
            &format!("refs/heads/{base}"),
        ],
    );
    command_out(command, "git").map(|_| ())
}

fn between(cwd: &str, base_tip: &str, head: &str) -> Result<PullChanges, String> {
    let base = git_out(cwd, &["merge-base", base_tip, head]).map_err(|_| {
        "Couldn't find where this pull request left its base branch. If you cloned only \
         part of the history, run git fetch --unshallow, then try again."
            .to_string()
    })?;
    let files = changed_files_between(cwd, &base, head)?;
    Ok(PullChanges {
        base,
        head: head.to_string(),
        files,
    })
}

#[cfg(test)]
#[path = "pull_request_changes_tests.rs"]
mod tests;
