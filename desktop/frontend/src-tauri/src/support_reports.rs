// A report already on lpm's GitHub that looks like the one the user is about to
// make: searched before a support chat copies anything, so a known bug is
// joined, or a fixed one updated past, instead of found again. Asked without
// an account, with only the few words of the report the caller picked.
use std::time::{Duration, Instant};

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};

use crate::lpm_skill_sources::github_client;
use crate::support_fixed::{first_with_fix, Comment};
use crate::support_sandbox::SOURCE_REPO;
use crate::updatechannel::{Channel, Release, API as RELEASES};
use crate::updates::{current_version, newer};

const MAX_TERMS: usize = 3;
/// Enough close matches to hold both an open report and a fixed one.
const PER_PAGE: usize = 10;
// Past this the chat goes on without knowing: a slow GitHub mustn't hold it up.
const WAIT: Duration = Duration::from_secs(8);

#[derive(Serialize, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct SupportMatches {
    /// The best open issue or pull request.
    open: Option<SupportReport>,
    /// The best one fixed on main that this app doesn't have yet.
    fixed: Option<FixedReport>,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SupportReport {
    number: u64,
    title: String,
    url: String,
    pull: bool,
    comments: u64,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct FixedReport {
    number: u64,
    title: String,
    url: String,
    pull: bool,
    /// When it was merged, or closed as done.
    at: String,
    /// The first lpm with the fix; None while no release has it.
    version: Option<String>,
    /// That release is a Beta build.
    beta: bool,
    /// The lpm this app's update installs, when that one has the fix.
    update: Option<String>,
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
    #[serde(default)]
    comments: u64,
    #[serde(default)]
    state: String,
    #[serde(default)]
    state_reason: Option<String>,
    #[serde(default)]
    closed_at: Option<String>,
    pull_request: Option<Pull>,
}

#[derive(Deserialize)]
struct Pull {
    #[serde(default)]
    merged_at: Option<String>,
}

impl Item {
    /// When the fix reached main: a pull request's merge, or an issue closed
    /// as done. Closed as not planned, or unmerged, isn't a fix.
    fn fixed_at(&self) -> Option<&str> {
        if self.state == "open" {
            return None;
        }
        match &self.pull_request {
            Some(pull) => pull.merged_at.as_deref(),
            None if self.state_reason.as_deref() == Some("completed") => self.closed_at.as_deref(),
            None => None,
        }
    }

    fn report(self) -> SupportReport {
        SupportReport {
            pull: self.pull_request.is_some(),
            number: self.number,
            title: self.title,
            url: self.html_url,
            comments: self.comments,
        }
    }
}

/// A word GitHub's search reads as a word, never as a qualifier such as `repo:`.
fn plain(term: &str) -> bool {
    (2..=40).contains(&term.len())
        && term
            .chars()
            .all(|c| c.is_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

fn query(terms: &[String]) -> Option<String> {
    let words: Vec<&str> = terms
        .iter()
        .map(String::as_str)
        .filter(|t| plain(t))
        .take(MAX_TERMS)
        .collect();
    (!words.is_empty()).then(|| format!("repo:{SOURCE_REPO} {}", words.join(" ")))
}

/// The best open match and the best fixed one, in GitHub's order.
fn pick(items: Vec<Item>) -> (Option<Item>, Option<Item>) {
    let (mut open, mut fixed) = (None, None);
    for item in items {
        if item.state == "open" {
            open = open.or(Some(item));
        } else if fixed.is_none() && item.fixed_at().is_some() {
            fixed = Some(item);
        }
    }
    (open, fixed)
}

/// What the card says about `item`'s fix, or None when this app already has
/// it: then the user's bug is another one.
fn fixed_report(
    item: Item,
    releases: &[Release],
    comments: &[Comment],
    current: &str,
    update: impl FnOnce(&str) -> Option<String>,
) -> Option<FixedReport> {
    let at = item.fixed_at()?.to_string();
    let release = first_with_fix(releases, &at, comments);
    if let Some(release) = release {
        if current != "dev" && !newer(release.version(), current) {
            return None;
        }
    }
    Some(FixedReport {
        version: release.map(|r| r.version().to_string()),
        beta: release.is_some_and(|r| r.prerelease),
        update: release.and_then(|r| update(r.version())),
        pull: item.pull_request.is_some(),
        number: item.number,
        title: item.title,
        url: item.html_url,
        at,
    })
}

/// The release this app's update installs, out of `releases`, if it has
/// `version`: what an update check would offer, without asking GitHub again.
fn update_with(releases: &[Release], version: &str, current: &str) -> Option<String> {
    let choice =
        crate::updatechannel::choose(releases, Channel::current(), &crate::updates::download);
    let newest = choice.newest?.version;
    (current != "dev" && newer(&newest, current) && !newer(version, &newest)).then_some(newest)
}

fn get<T: DeserializeOwned>(url: &str, deadline: Instant) -> Result<T, String> {
    let left = deadline.saturating_duration_since(Instant::now());
    if left.is_zero() {
        return Err("GitHub took too long.".into());
    }
    let response = github_client()?
        .get(url)
        .header("Accept", "application/vnd.github+json")
        .timeout(left)
        .send()
        .map_err(|_| "GitHub couldn't be reached.".to_string())?;
    if !response.status().is_success() {
        return Err(format!("GitHub answered {}.", response.status()));
    }
    serde_json::from_str(&response.text().map_err(|e| e.to_string())?).map_err(|e| e.to_string())
}

/// lpm's best-matching open issue or pull request holding every one of
/// `terms`, and the best one already fixed in an lpm newer than this app.
#[tauri::command(async)]
pub fn search_support_reports(terms: Vec<String>) -> Result<SupportMatches, String> {
    let Some(q) = query(&terms) else {
        return Ok(SupportMatches::default());
    };
    crate::updates::run_off_worker(move || {
        let deadline = Instant::now() + WAIT;
        let url = format!(
            "https://api.github.com/search/issues?q={}&per_page={PER_PAGE}",
            urlencoding::encode(&q)
        );
        let found: Found = get(&url, deadline)?;
        let (open, fixed) = pick(found.items);
        let fixed = fixed.and_then(|item| {
            let releases: Vec<Release> = get(&format!("{RELEASES}?per_page=100"), deadline).ok()?;
            let comments: Vec<Comment> = match item.pull_request {
                None if item.comments > 0 => {
                    let url = format!(
                        "https://api.github.com/repos/{SOURCE_REPO}/issues/{}/comments?per_page=100",
                        item.number
                    );
                    get(&url, deadline).unwrap_or_default()
                }
                _ => Vec::new(),
            };
            let current = current_version();
            let current = current.trim_start_matches('v');
            fixed_report(item, &releases, &comments, current, |version| {
                update_with(&releases, version, current)
            })
        });
        Ok(SupportMatches {
            open: open.map(Item::report),
            fixed,
        })
    })
}

#[cfg(test)]
#[path = "support_reports_tests.rs"]
mod tests;
