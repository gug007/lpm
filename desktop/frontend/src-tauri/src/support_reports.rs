// Reports already on lpm's GitHub that look like the one the user is about to
// make: searched before a support chat copies anything, so a known bug is
// joined instead of found again. Asked without an account, with only the few
// words of the report the caller picked.
use serde::{Deserialize, Serialize};

use crate::lpm_skill_sources::github_client;
use crate::support_sandbox::SOURCE_REPO;

const MAX_TERMS: usize = 6;
const MAX_RESULTS: usize = 5;

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SupportReport {
    pub number: u64,
    pub title: String,
    pub url: String,
    pub open: bool,
    pub pull: bool,
    pub merged: bool,
    pub comments: u64,
}

#[derive(Deserialize)]
struct Found {
    items: Vec<Item>,
}

#[derive(Deserialize)]
struct Item {
    number: u64,
    title: String,
    html_url: String,
    state: String,
    #[serde(default)]
    comments: u64,
    pull_request: Option<Pull>,
}

#[derive(Deserialize)]
struct Pull {
    merged_at: Option<String>,
}

/// A word GitHub's search reads as a word, never as a qualifier such as `repo:`.
fn plain(term: &str) -> bool {
    (2..=40).contains(&term.len())
        && term
            .chars()
            .all(|c| c.is_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

pub(crate) fn query(terms: &[String]) -> Option<String> {
    let words: Vec<&str> = terms
        .iter()
        .map(String::as_str)
        .filter(|t| plain(t))
        .take(MAX_TERMS)
        .collect();
    (!words.is_empty()).then(|| format!("repo:{SOURCE_REPO} {}", words.join(" ")))
}

pub(crate) fn parse(json: &str) -> Result<Vec<SupportReport>, String> {
    let found: Found = serde_json::from_str(json).map_err(|e| e.to_string())?;
    Ok(found
        .items
        .into_iter()
        .take(MAX_RESULTS)
        .map(|item| SupportReport {
            number: item.number,
            title: item.title,
            url: item.html_url,
            open: item.state == "open",
            merged: item
                .pull_request
                .as_ref()
                .is_some_and(|p| p.merged_at.is_some()),
            pull: item.pull_request.is_some(),
            comments: item.comments,
        })
        .collect())
}

/// lpm's issues and pull requests holding every one of `terms`, best match first.
#[tauri::command(async)]
pub fn search_support_reports(terms: Vec<String>) -> Result<Vec<SupportReport>, String> {
    let Some(q) = query(&terms) else {
        return Ok(Vec::new());
    };
    let url = format!(
        "https://api.github.com/search/issues?q={}&per_page={MAX_RESULTS}",
        urlencoding::encode(&q)
    );
    let response = github_client()?
        .get(url)
        .header("Accept", "application/vnd.github+json")
        .send()
        .map_err(|_| "GitHub couldn't be reached.".to_string())?;
    if !response.status().is_success() {
        return Err(format!("GitHub answered {}.", response.status()));
    }
    parse(&response.text().map_err(|e| e.to_string())?)
}

#[cfg(test)]
#[path = "support_reports_tests.rs"]
mod tests;
