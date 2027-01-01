//! What merging a branch would run into, told before it starts.
use crate::git::{branch_rev, git_command};

/// The files that would conflict if `branch` were merged here, from a trial merge that
/// touches neither the working tree nor the index. None when Git can't tell, as before
/// 2.38.
#[tauri::command(async)]
pub fn merge_trial(cwd: String, branch: String) -> Option<Vec<String>> {
    let source = branch_rev(&cwd, branch.trim());
    let trial = git_command(
        &cwd,
        &[
            "merge-tree",
            "--write-tree",
            "--name-only",
            "--no-messages",
            "-z",
            "HEAD",
            &source,
        ],
        &[],
    )
    .output()
    .ok()?;
    match trial.status.code() {
        Some(0) => Some(Vec::new()),
        Some(1) => conflicted(&String::from_utf8_lossy(&trial.stdout)),
        _ => None,
    }
}

/// The names after the tree the merge would make.
fn conflicted(out: &str) -> Option<Vec<String>> {
    let mut files: Vec<String> = out
        .split('\0')
        .skip(1)
        .filter(|name| !name.is_empty())
        .map(str::to_string)
        .collect();
    files.dedup();
    (!files.is_empty()).then_some(files)
}

#[cfg(test)]
mod tests {
    use super::merge_trial;
    use crate::git::git_out;
    use std::path::Path;

    fn git(root: &str, args: &[&str]) -> String {
        git_out(root, args).unwrap()
    }

    fn commit(root: &str, file: &str, text: &str) {
        std::fs::write(Path::new(root).join(file), text).unwrap();
        git(root, &["add", "-A"]);
        git(root, &["commit", "-q", "-m", "Change"]);
    }

    fn trial(root: &str, branch: &str) -> Option<Vec<String>> {
        merge_trial(root.into(), branch.into())
    }

    #[test]
    fn names_what_would_conflict_and_touches_nothing() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().to_str().unwrap();
        git(root, &["init", "-q", "-b", "main"]);
        git(root, &["config", "user.email", "lpm@example.com"]);
        git(root, &["config", "user.name", "lpm"]);
        git(root, &["config", "commit.gpgsign", "false"]);
        commit(root, "billing é.ts", "start");
        commit(root, "schema.rb", "start");
        git(root, &["checkout", "-q", "-b", "clean"]);
        commit(root, "new.ts", "new");
        git(root, &["checkout", "-q", "-b", "clash", "main"]);
        commit(root, "billing é.ts", "theirs");
        commit(root, "schema.rb", "theirs");
        git(root, &["checkout", "-q", "main"]);
        commit(root, "billing é.ts", "ours");
        commit(root, "schema.rb", "ours");
        std::fs::write(dir.path().join("schema.rb"), "unsaved work").unwrap();
        let before = git(root, &["status", "--porcelain"]);

        assert_eq!(trial(root, "clean"), Some(vec![]));
        assert_eq!(
            trial(root, "clash"),
            Some(vec!["billing é.ts".into(), "schema.rb".into()])
        );
        assert_eq!(trial(root, "gone"), None);
        assert_eq!(git(root, &["status", "--porcelain"]), before);
    }
}
