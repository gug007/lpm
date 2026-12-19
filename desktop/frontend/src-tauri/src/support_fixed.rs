// Which lpm first has a fix found on lpm's GitHub. A maintainer closing an
// issue by hand usually names the release in a comment ("it's in v0.7.89"),
// often a while after it shipped; otherwise it's the first release tagged
// after the fix reached main, since every release is tagged on main.
use std::sync::LazyLock;

use regex::Regex;
use serde::Deserialize;

use crate::updatechannel::Release;

#[derive(Deserialize, Debug)]
pub(crate) struct Comment {
    #[serde(default)]
    body: String,
    #[serde(default)]
    author_association: String,
}

static VERSION: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\bv?(\d+\.\d+\.\d+)\b").expect("version pattern"));

/// The last release a maintainer names. Other numbers that look like versions,
/// such as the CLI's, aren't releases of the app and are passed over.
fn named<'a>(releases: &'a [Release], comments: &[Comment]) -> Option<&'a Release> {
    comments
        .iter()
        .filter(|c| {
            matches!(
                c.author_association.as_str(),
                "OWNER" | "MEMBER" | "COLLABORATOR"
            )
        })
        .flat_map(|c| VERSION.captures_iter(&c.body))
        .filter_map(|m| releases.iter().find(|r| !r.draft && r.version() == &m[1]))
        .last()
}

/// The first release tagged at or after `at`. GitHub writes both times the
/// same way, so they compare as text.
fn tagged_after<'a>(releases: &'a [Release], at: &str) -> Option<&'a Release> {
    releases
        .iter()
        .filter(|r| !r.draft && r.created_at.as_str() >= at)
        .min_by(|a, b| a.created_at.cmp(&b.created_at))
}

/// The first release with a fix that reached main at `at`, or None while no
/// release has it yet.
pub(crate) fn first_with_fix<'a>(
    releases: &'a [Release],
    at: &str,
    comments: &[Comment],
) -> Option<&'a Release> {
    named(releases, comments).or_else(|| tagged_after(releases, at))
}

#[cfg(test)]
#[path = "support_fixed_tests.rs"]
mod tests;
