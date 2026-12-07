//! A merge request's unresolved discussions, in the shape review_threads.rs
//! gives GitHub's review threads, and replying to and resolving one.
use crate::githost::{glab_api, GitLabRepo};
use crate::review_threads::{comment, sort, ReviewThread};
use serde::Deserialize;

#[derive(Deserialize, Default)]
#[serde(default)]
struct Discussion {
    id: String,
    notes: Vec<Note>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Note {
    id: u64,
    body: String,
    author: Option<Author>,
    created_at: String,
    system: bool,
    resolvable: bool,
    resolved: bool,
    position: Option<Position>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Author {
    username: String,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Position {
    new_path: Option<String>,
    old_path: Option<String>,
    new_line: Option<u64>,
    old_line: Option<u64>,
}

/// The merge request's address and its unresolved discussions, oldest first.
pub(crate) fn open_threads(
    cwd: &str,
    repo: &GitLabRepo,
    iid: u64,
) -> Result<(String, Vec<ReviewThread>), String> {
    let json = glab_api(
        cwd,
        repo,
        &format!("merge_requests/{iid}/discussions?per_page=100"),
        &[],
    )?;
    let url = format!("https://{}/{}/-/merge_requests/{iid}", repo.host, repo.path);
    let threads = parse(&json, &url)?;
    Ok((url, threads))
}

pub(crate) fn reply(
    cwd: &str,
    repo: &GitLabRepo,
    iid: u64,
    discussion: &str,
    body: &str,
) -> Result<(), String> {
    glab_api(
        cwd,
        repo,
        &format!("merge_requests/{iid}/discussions/{discussion}/notes"),
        &["-X", "POST", "-f", &format!("body={body}")],
    )
    .map(|_| ())
}

pub(crate) fn resolve(
    cwd: &str,
    repo: &GitLabRepo,
    iid: u64,
    discussion: &str,
) -> Result<(), String> {
    glab_api(
        cwd,
        repo,
        &format!("merge_requests/{iid}/discussions/{discussion}"),
        &["-X", "PUT", "-F", "resolved=true"],
    )
    .map(|_| ())
}

fn parse(json: &str, mr_url: &str) -> Result<Vec<ReviewThread>, String> {
    let discussions: Vec<Discussion> = serde_json::from_str(json).map_err(|e| e.to_string())?;
    let mut threads: Vec<ReviewThread> = discussions
        .into_iter()
        .filter_map(|d| {
            let notes: Vec<Note> = d.notes.into_iter().filter(|n| !n.system).collect();
            let first = notes.first()?;
            if !first.resolvable || notes.iter().all(|n| n.resolved) {
                return None;
            }
            let place = first.position.as_ref();
            let path = place
                .and_then(|p| p.new_path.clone().or_else(|| p.old_path.clone()))
                .unwrap_or_default();
            let line = place.and_then(|p| p.new_line.or(p.old_line));
            Some(ReviewThread {
                url: format!("{mr_url}#note_{}", first.id),
                id: d.id,
                path,
                line,
                outdated: false,
                comments: notes
                    .into_iter()
                    .map(|n| comment(n.author.map(|a| a.username), &n.body, n.created_at))
                    .collect(),
            })
        })
        .collect();
    sort(&mut threads);
    Ok(threads)
}

#[cfg(test)]
mod tests {
    use super::parse;

    const DISCUSSIONS: &str = r#"[
        {"id":"d1","notes":[{"id":11,"body":"Names with commas break the row.","author":{"username":"maria"},"created_at":"2026-10-01T09:00:00Z","system":false,"resolvable":true,"resolved":false,
          "position":{"new_path":"src/export/csv.ts","old_path":"src/export/csv.ts","new_line":14,"old_line":null}},
          {"id":12,"body":"On it","author":{"username":"dev"},"created_at":"2026-10-01T10:00:00Z","system":false,"resolvable":true,"resolved":false}]},
        {"id":"d2","notes":[{"id":21,"body":"Thanks!","author":{"username":"maria"},"created_at":"2026-09-30T09:00:00Z","system":false,"resolvable":false,"resolved":false}]},
        {"id":"d3","notes":[{"id":31,"body":"Typo","author":{"username":"maria"},"created_at":"2026-09-29T09:00:00Z","system":false,"resolvable":true,"resolved":true}]},
        {"id":"d4","notes":[{"id":41,"body":"Use the helper","author":null,"created_at":"2026-09-28T09:00:00Z","system":false,"resolvable":true,"resolved":false}]}
    ]"#;

    #[test]
    fn keeps_unresolved_discussions_oldest_first() {
        let threads = parse(DISCUSSIONS, "https://gitlab.com/o/r/-/merge_requests/7").unwrap();
        let ids: Vec<&str> = threads.iter().map(|t| t.id.as_str()).collect();
        assert_eq!(ids, ["d4", "d1"]);
        let d1 = &threads[1];
        assert_eq!((d1.path.as_str(), d1.line), ("src/export/csv.ts", Some(14)));
        assert_eq!(d1.url, "https://gitlab.com/o/r/-/merge_requests/7#note_11");
        assert_eq!(d1.comments.len(), 2);
        assert_eq!(threads[0].comments[0].author, "ghost");
        assert_eq!(threads[0].path, "");
    }
}
