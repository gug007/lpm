//! Finding commits of the current branch for the History view: by message,
//! author, hash or the name of a file they changed.
use std::collections::HashSet;

use crate::git::git_out;
use crate::git_history::{parse_log, unpushed_commits, GitHistory, LOG_FORMAT};

const MAX_FOUND: usize = 200;
// As short as Git takes a hash.
const MIN_HASH: usize = 4;

/// The commits `query` finds, newest first. Every word has to be in the
/// message; an author, a hash or a file name is matched by the whole query.
#[tauri::command(async)]
pub fn git_history_search(cwd: String, query: String) -> Result<GitHistory, String> {
    let query = query.trim();
    if query.is_empty() {
        return Ok(GitHistory {
            commits: Vec::new(),
            has_more: false,
        });
    }
    let greps: Vec<String> = query
        .split_whitespace()
        .map(|word| format!("--grep={word}"))
        .collect();
    let mut message = vec!["--all-match"];
    message.extend(greps.iter().map(String::as_str));
    let author = format!("--author={query}");
    let author = [author.as_str()];
    let path = names(query);
    let file = ["--full-history", "--", path.as_str()];
    let (logs, unpushed) = std::thread::scope(|scope| {
        let by_hash = scope.spawn(|| by_hash(&cwd, query));
        let by_author = scope.spawn(|| log(&cwd, &author));
        let by_file = scope.spawn(|| log(&cwd, &file));
        let unpushed = scope.spawn(|| unpushed_commits(&cwd));
        let by_message = log(&cwd, &message);
        let logs = [
            by_hash.join().unwrap_or_default(),
            by_message,
            by_author.join().unwrap_or_default(),
            by_file.join().unwrap_or_default(),
        ];
        (logs, unpushed.join().unwrap_or_default())
    });
    Ok(merge(logs, &unpushed))
}

fn log(cwd: &str, which: &[&str]) -> String {
    let count = (MAX_FOUND + 1).to_string();
    let mut args = vec!["log", "-i", "-F", "-n", &count, LOG_FORMAT, "HEAD"];
    args.extend(which);
    git_out(cwd, &args).unwrap_or_default()
}

/// The commit a short hash names, when the branch has it.
fn by_hash(cwd: &str, query: &str) -> String {
    let hash = query.len() >= MIN_HASH && query.bytes().all(|b| b.is_ascii_hexdigit());
    if !hash || git_out(cwd, &["merge-base", "--is-ancestor", query, "HEAD"]).is_err() {
        return String::new();
    }
    git_out(cwd, &["log", "-n", "1", LOG_FORMAT, query, "--"]).unwrap_or_default()
}

/// The paths with `query` anywhere in them, whatever its case.
fn names(query: &str) -> String {
    let mut spec = String::from(":(top,icase)*");
    for c in query.chars() {
        if matches!(c, '*' | '?' | '[' | '\\') {
            spec.push('\\');
        }
        spec.push(c);
    }
    spec.push('*');
    spec
}

fn merge<const N: usize>(logs: [String; N], unpushed: &HashSet<String>) -> GitHistory {
    let mut seen = HashSet::new();
    let mut has_more = false;
    let mut commits = Vec::new();
    for log in &logs {
        let mut found = parse_log(log, unpushed);
        has_more |= found.len() > MAX_FOUND;
        found.truncate(MAX_FOUND);
        commits.extend(found.into_iter().filter(|c| seen.insert(c.hash.clone())));
    }
    commits.sort_by_key(|c| std::cmp::Reverse(c.time));
    GitHistory { commits, has_more }
}

#[cfg(test)]
#[path = "git_history_search_tests.rs"]
mod tests;
