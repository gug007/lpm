//! The branch a worktree started from an issue is on, and the issue that branch
//! is for: its pull request closes it. Git's own config keeps the link, so it
//! follows the branch through renames, into other checkouts, and goes with it.
use crate::git::git_out;
use serde::Deserialize;
use std::collections::HashSet;
use std::path::Path;
use std::sync::LazyLock;

const KEY: &str = "lpm-issue";
const SLUG_CHARS: usize = 48;

/// The issue a new worktree starts from.
#[derive(Deserialize, Clone, Debug, PartialEq)]
#[serde(from = "RepoIssue")]
pub struct IssueStart {
    pub branch: String,
    /// The repository's issue its pull request closes.
    pub closes: Option<u64>,
}

/// One of the repository's issues, as the New worktree dialog picks it.
#[derive(Deserialize)]
struct RepoIssue {
    number: u64,
    #[serde(default)]
    title: String,
}

impl From<RepoIssue> for IssueStart {
    fn from(issue: RepoIssue) -> Self {
        Self::closing(issue.number, &issue.title)
    }
}

impl IssueStart {
    /// On the issue's own branch, whose pull request closes it.
    pub(crate) fn closing(number: u64, title: &str) -> Self {
        Self {
            branch: name_for(number, title),
            closes: Some(number),
        }
    }

    /// Only on a branch named for an issue, which nothing here closes.
    pub(crate) fn on_branch(branch: String) -> Self {
        Self {
            branch,
            closes: None,
        }
    }
}

/// `431-retry-failed-webhooks`, as GitHub and GitLab name an issue's own branch.
pub(crate) fn name_for(number: u64, title: &str) -> String {
    let slug = slug(title);
    if slug.is_empty() {
        format!("issue-{number}")
    } else {
        format!("{number}-{slug}")
    }
}

/// What the next worktree started from an issue is called:
/// `#431 Retry failed webhooks`, then `#431 Retry failed webhooks 2`
/// (`copyLabels` in src/copyDrafts.ts).
pub(crate) fn label_for(number: u64, title: &str) -> String {
    let taken: HashSet<String> = crate::config::project_names()
        .iter()
        .map(|name| crate::config::project_display_name(name))
        .collect();
    free_label(number, title, &taken)
}

fn free_label(number: u64, title: &str, taken: &HashSet<String>) -> String {
    let label = format!("#{number} {}", title.trim());
    let label = label.trim_end();
    std::iter::once(label.to_string())
        .chain((2..).map(|n| format!("{label} {n}")))
        .find(|label| !taken.contains(label))
        .unwrap_or_default()
}

pub(crate) fn slug(title: &str) -> String {
    let mut slug = String::new();
    for word in plain(title)
        .split(|c: char| !c.is_ascii_alphanumeric())
        .filter(|w| !w.is_empty())
    {
        let joined = slug.len() + word.len() + usize::from(!slug.is_empty());
        if !slug.is_empty() && joined > SLUG_CHARS {
            break;
        }
        if !slug.is_empty() {
            slug.push('-');
        }
        slug.extend(word.chars().take(SLUG_CHARS));
    }
    slug
}

/// Lower-case, Latin letters without their accents as GitLab names an issue's
/// branch (`Résumé` is `resume`), whether typed whole or with combining marks.
fn plain(title: &str) -> String {
    const FOLDS: &[(&str, &str)] = &[
        ("àáâãäåāăą", "a"),
        ("æ", "ae"),
        ("çćĉċč", "c"),
        ("ďđð", "d"),
        ("èéêëēĕėęě", "e"),
        ("ĝğġģ", "g"),
        ("ĥħ", "h"),
        ("ìíîïĩīĭįı", "i"),
        ("ĵ", "j"),
        ("ķ", "k"),
        ("ĺļľŀł", "l"),
        ("ñńņňŉ", "n"),
        ("òóôõöøōŏő", "o"),
        ("œ", "oe"),
        ("ŕŗř", "r"),
        ("śŝşšș", "s"),
        ("ß", "ss"),
        ("ţťŧț", "t"),
        ("þ", "th"),
        ("ùúûüũūŭůűų", "u"),
        ("ŵ", "w"),
        ("ýÿŷ", "y"),
        ("źżž", "z"),
    ];
    let mut out = String::with_capacity(title.len());
    for c in title.to_lowercase().chars() {
        if c.is_ascii() {
            out.push(c);
            continue;
        }
        if ('\u{300}'..='\u{36f}').contains(&c) {
            continue;
        }
        match FOLDS.iter().find(|(from, _)| from.contains(c)) {
            Some((_, to)) => out.push_str(to),
            None => out.push(c),
        }
    }
    out
}

/// `name`, or `name-2` and so on while a branch here or on origin has it.
pub(crate) fn free(repo: &Path, name: &str) -> String {
    free_among(&taken(&repo.to_string_lossy()), name)
}

/// The names of the branches here and on origin.
pub(crate) fn taken(cwd: &str) -> HashSet<String> {
    const SPACES: [&str; 2] = ["refs/heads/", "refs/remotes/origin/"];
    let args = ["for-each-ref", "--format=%(refname)", SPACES[0], SPACES[1]];
    git_out(cwd, &args)
        .unwrap_or_default()
        .lines()
        .filter_map(|full| SPACES.iter().find_map(|space| full.strip_prefix(space)))
        .map(String::from)
        .collect()
}

pub(crate) fn free_among(taken: &HashSet<String>, name: &str) -> String {
    std::iter::once(name.to_string())
        .chain((2..).map(|n| format!("{name}-{n}")))
        .find(|candidate| !taken.contains(candidate))
        .unwrap_or_else(|| name.to_string())
}

pub(crate) fn link(repo: &Path, branch: &str, number: u64) -> Result<(), String> {
    let key = format!("branch.{branch}.{KEY}");
    git_out(
        &repo.to_string_lossy(),
        &["config", &key, &number.to_string()],
    )
    .map(|_| ())
}

/// The issue the checkout's branch was started from.
#[tauri::command(async)]
pub fn branch_issue(cwd: String) -> Option<u64> {
    let branch = git_out(&cwd, &["rev-parse", "--abbrev-ref", "HEAD"]).ok()?;
    of_branch(&cwd, branch.trim())
}

pub(crate) fn of_branch(cwd: &str, branch: &str) -> Option<u64> {
    if branch.is_empty() || branch == "HEAD" {
        return None;
    }
    git_out(cwd, &["config", "--get", &format!("branch.{branch}.{KEY}")])
        .ok()?
        .trim()
        .parse()
        .ok()
}

/// A pull request's text with the line that closes `issue` when it merges,
/// unless it closes it already.
pub(crate) fn with_closing(body: &str, issue: u64) -> String {
    static CLOSES: LazyLock<regex::Regex> = LazyLock::new(|| {
        regex::Regex::new(
            r"(?i)\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+(?:[\w./-]*#|https?://\S+/issues/)(\d+)\b",
        )
        .unwrap()
    });
    let closes = CLOSES
        .captures_iter(body)
        .any(|c| c[1].parse() == Ok(issue));
    match body.trim() {
        _ if closes => body.to_string(),
        "" => format!("Closes #{issue}"),
        text => format!("{text}\n\nCloses #{issue}"),
    }
}

#[cfg(test)]
#[path = "issue_branch_tests.rs"]
mod tests;
