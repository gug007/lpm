//! What changed since the last commit, as git's own diff text.

use crate::git::{git_out, path_args};

/// The settings of the user's own Git that would change a diff's text: colours,
/// another diff tool, other path prefixes. lpm and the AI read Git's usual form.
pub(crate) const PLAIN: [&str; 4] = [
    "--no-color",
    "--no-ext-diff",
    "--src-prefix=a/",
    "--dst-prefix=b/",
];

/// `git diff HEAD` over `paths`, or over the whole repository when none are
/// given. Before the first commit there is no HEAD to compare with, so it's an
/// empty tree instead, and every staged file reads as new.
pub(crate) fn diff_head(cwd: &str, options: &[&str], paths: &[&str]) -> Result<String, String> {
    let against = |rev: &str| {
        let verb = [&["--no-optional-locks", "diff", rev], &PLAIN[..], options].concat();
        git_out(cwd, &path_args(&verb, paths))
    };
    against("HEAD").or_else(|e| match empty_tree(cwd) {
        Some(tree) => against(&tree),
        None => Err(e),
    })
}

fn empty_tree(cwd: &str) -> Option<String> {
    if git_out(cwd, &["rev-parse", "-q", "--verify", "HEAD"]).is_ok() {
        return None;
    }
    git_out(cwd, &["hash-object", "-t", "tree", "/dev/null"]).ok()
}

#[cfg(test)]
#[path = "githeaddiff_tests.rs"]
mod tests;
