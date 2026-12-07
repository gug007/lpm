//! The review comments still open on a pull request, for the PR card and the
//! phone's Review sheet: each unresolved thread on a line of the diff, a reply
//! to it, and resolving it, through `gh api graphql` (GitLab: gitlab_threads.rs).
use crate::githost::Forge;
use crate::pull_request::gh_out;
use serde::{Deserialize, Serialize};

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ReviewThreads {
    /// Oldest first.
    pub threads: Vec<ReviewThread>,
    /// What an agent is told to address them; empty when none are open.
    pub prompt: String,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ReviewThread {
    /// What a reply or resolve names it by: GitHub's node id, GitLab's discussion id.
    pub id: String,
    pub path: String,
    pub line: Option<u64>,
    /// The lines it was left on have changed since.
    pub outdated: bool,
    pub url: String,
    /// Oldest first; never empty.
    pub comments: Vec<ThreadComment>,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ThreadComment {
    pub author: String,
    pub body: String,
    pub created_at: String,
}

const THREADS: &str = "query($owner:String!,$repo:String!,$number:Int!){repository(owner:$owner,name:$repo){pullRequest(number:$number){url reviewThreads(first:100){nodes{id isResolved isOutdated path line originalLine comments(first:50){nodes{author{login} body createdAt url}}}}}}}";
const REPLY: &str = "mutation($thread:ID!,$body:String!){addPullRequestReviewThreadReply(input:{pullRequestReviewThreadId:$thread,body:$body}){comment{id}}}";
const RESOLVE: &str =
    "mutation($thread:ID!){resolveReviewThread(input:{threadId:$thread}){thread{isResolved}}}";

#[tauri::command(async)]
pub fn pull_request_threads(cwd: String, number: u64) -> Result<ReviewThreads, String> {
    let forge = crate::githost::forge(&cwd);
    let (url, threads) = match &forge {
        Forge::GitLab(repo) => crate::gitlab_threads::open_threads(&cwd, repo, number)?,
        Forge::GitHub => open_threads(&gh_out(
            &cwd,
            &[
                "api",
                "graphql",
                "-F",
                "owner={owner}",
                "-F",
                "repo={repo}",
                "-F",
                &format!("number={number}"),
                "-f",
                &format!("query={THREADS}"),
            ],
        )?)?,
    };
    let prompt = prompt(&forge, number, &url, &threads);
    Ok(ReviewThreads { threads, prompt })
}

#[tauri::command(async)]
pub fn reply_to_review_thread(
    cwd: String,
    number: u64,
    thread: String,
    body: String,
) -> Result<(), String> {
    let body = body.trim();
    if body.is_empty() {
        return Err("Write a reply first.".into());
    }
    if let Some(repo) = crate::githost::gitlab(&cwd) {
        return crate::gitlab_threads::reply(&cwd, &repo, number, &thread, body);
    }
    gh_out(
        &cwd,
        &[
            "api",
            "graphql",
            "-f",
            &format!("query={REPLY}"),
            "-f",
            &format!("thread={thread}"),
            "-f",
            &format!("body={body}"),
        ],
    )
    .map(|_| ())
}

#[tauri::command(async)]
pub fn resolve_review_thread(cwd: String, number: u64, thread: String) -> Result<(), String> {
    if let Some(repo) = crate::githost::gitlab(&cwd) {
        return crate::gitlab_threads::resolve(&cwd, &repo, number, &thread);
    }
    gh_out(
        &cwd,
        &[
            "api",
            "graphql",
            "-f",
            &format!("query={RESOLVE}"),
            "-f",
            &format!("thread={thread}"),
        ],
    )
    .map(|_| ())
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Nodes<T> {
    nodes: Vec<T>,
}

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
struct GhThread {
    id: String,
    is_resolved: bool,
    is_outdated: bool,
    path: String,
    line: Option<u64>,
    original_line: Option<u64>,
    comments: Nodes<GhComment>,
}

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
struct GhComment {
    author: Option<GhUser>,
    body: String,
    created_at: String,
    url: String,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct GhUser {
    login: String,
}

/// The pull request's address and its unresolved threads, from the `THREADS` answer.
fn open_threads(json: &str) -> Result<(String, Vec<ReviewThread>), String> {
    let v: serde_json::Value = serde_json::from_str(json).map_err(|e| e.to_string())?;
    let pr = &v["data"]["repository"]["pullRequest"];
    if pr.is_null() {
        return Err("GitHub didn't find this pull request.".into());
    }
    let url = pr["url"].as_str().unwrap_or_default().to_string();
    let nodes: Nodes<GhThread> =
        serde_json::from_value(pr["reviewThreads"].clone()).map_err(|e| e.to_string())?;
    let mut threads: Vec<ReviewThread> = nodes
        .nodes
        .into_iter()
        .filter(|t| !t.is_resolved && !t.comments.nodes.is_empty())
        .map(|t| ReviewThread {
            url: t.comments.nodes[0].url.clone(),
            id: t.id,
            path: t.path,
            line: t.line.or(t.original_line),
            outdated: t.is_outdated,
            comments: t
                .comments
                .nodes
                .into_iter()
                .map(|c| comment(c.author.map(|a| a.login), &c.body, c.created_at))
                .collect(),
        })
        .collect();
    sort(&mut threads);
    Ok((url, threads))
}

pub(crate) fn comment(author: Option<String>, body: &str, created_at: String) -> ThreadComment {
    ThreadComment {
        author: author
            .filter(|a| !a.is_empty())
            .unwrap_or_else(|| "ghost".into()),
        body: body.trim().to_string(),
        created_at,
    }
}

/// ISO 8601 timestamps sort as text.
pub(crate) fn sort(threads: &mut [ReviewThread]) {
    threads.sort_by(|a, b| a.comments[0].created_at.cmp(&b.comments[0].created_at));
}

/// Where a thread sits, as `src/csv.ts:14`.
fn place(t: &ReviewThread) -> String {
    match t.line {
        Some(line) => format!("{}:{line}", t.path),
        None => t.path.clone(),
    }
}

pub(crate) fn prompt(forge: &Forge, number: u64, url: &str, threads: &[ReviewThread]) -> String {
    if threads.is_empty() {
        return String::new();
    }
    let pr = match forge {
        Forge::GitLab(_) => format!("merge request !{number}"),
        Forge::GitHub => format!("pull request #{number}"),
    };
    let noun = if threads.len() == 1 {
        "review comment is"
    } else {
        "review comments are"
    };
    let mut out = vec![format!(
        "{} {noun} still open on {pr} ({url}). Make the changes they ask for, or tell me why one shouldn't be made. Leave replying and resolving to me.",
        threads.len()
    )];
    for (i, t) in threads.iter().enumerate() {
        let outdated = if t.outdated { " (outdated)" } else { "" };
        out.push(String::new());
        out.push(format!("{}. {}{outdated}", i + 1, place(t)));
        for c in &t.comments {
            out.push(format!(
                "   {}: {}",
                c.author,
                c.body.replace('\n', "\n   ")
            ));
        }
    }
    out.join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    const ANSWER: &str = r#"{"data":{"repository":{"pullRequest":{"url":"https://github.com/o/r/pull/212","reviewThreads":{"nodes":[
        {"id":"PRRT_2","isResolved":false,"isOutdated":true,"path":"src/routes/export.ts","line":null,"originalLine":30,
         "comments":{"nodes":[{"author":{"login":"maria"},"body":"Stream this instead.","createdAt":"2026-10-02T09:00:00Z","url":"https://github.com/o/r/pull/212#discussion_r2"}]}},
        {"id":"PRRT_1","isResolved":false,"isOutdated":false,"path":"src/export/csv.ts","line":14,"originalLine":12,
         "comments":{"nodes":[
            {"author":{"login":"maria"},"body":" Names with commas break the row. ","createdAt":"2026-10-01T09:00:00Z","url":"https://github.com/o/r/pull/212#discussion_r1"},
            {"author":null,"body":"Quoting now?","createdAt":"2026-10-01T10:00:00Z","url":"u"}]}},
        {"id":"PRRT_3","isResolved":true,"isOutdated":false,"path":"README.md","line":3,"originalLine":3,
         "comments":{"nodes":[{"author":{"login":"maria"},"body":"Typo","createdAt":"2026-09-30T09:00:00Z","url":"u"}]}},
        {"id":"PRRT_4","isResolved":false,"isOutdated":false,"path":"a.ts","line":1,"originalLine":1,"comments":{"nodes":[]}}
    ]}}}}}"#;

    #[test]
    fn keeps_open_threads_with_comments_oldest_first() {
        let (url, threads) = open_threads(ANSWER).unwrap();
        assert_eq!(url, "https://github.com/o/r/pull/212");
        let ids: Vec<&str> = threads.iter().map(|t| t.id.as_str()).collect();
        assert_eq!(ids, ["PRRT_1", "PRRT_2"]);
        let first = &threads[0];
        assert_eq!(first.line, Some(14));
        assert_eq!(first.url, "https://github.com/o/r/pull/212#discussion_r1");
        assert_eq!(first.comments[0].body, "Names with commas break the row.");
        assert_eq!(first.comments[1].author, "ghost");
        assert_eq!(threads[1].line, Some(30));
        assert!(threads[1].outdated);
    }

    #[test]
    fn a_missing_pull_request_says_so() {
        let answer = r#"{"data":{"repository":{"pullRequest":null}}}"#;
        assert!(open_threads(answer).is_err());
    }

    #[test]
    fn the_prompt_lists_each_thread_where_it_sits() {
        let (url, threads) = open_threads(ANSWER).unwrap();
        let text = prompt(&Forge::GitHub, 212, &url, &threads);
        assert!(text.starts_with(
            "2 review comments are still open on pull request #212 (https://github.com/o/r/pull/212)."
        ));
        assert!(text.contains("1. src/export/csv.ts:14\n   maria: Names with commas break the row.\n   ghost: Quoting now?"));
        assert!(text.contains("2. src/routes/export.ts:30 (outdated)"));
        assert_eq!(prompt(&Forge::GitHub, 212, &url, &[]), "");
    }
}
