// A push that catches up when origin moved on: a background commit & push
// shouldn't fail just because someone else pushed to the branch in the meantime.
use crate::git::{git_merge_conflicts, git_out, git_push, pull_out, push_out};

/// Ends the message for a push origin refused because it has commits we don't;
/// the app offers Pull and push on it (gitPushErrors.ts).
const PULL_FIRST: &str = "Pull first, then push.";

/// `git push -u origin HEAD`; when origin rejects it only because it has commits
/// we don't, rebase onto them and push once more. Returns whether it rebased.
/// A rebase that stops on conflicts is aborted, so the repo is never left
/// mid-rebase and the local commits stay as they were, unpushed.
#[tauri::command(async)]
pub fn git_push_rebasing(cwd: String, flags: Vec<String>) -> Result<bool, String> {
    let rejected = match push_out(&cwd, &flags) {
        Ok(()) => return Ok(false),
        Err(e) if is_behind_rejection(&e) => explain_push(&e),
        Err(e) => return Err(explain_push(&e)),
    };
    // Detached HEAD (e.g. an interactive rebase stopped mid-way) isn't ours to rebase.
    let branch = git_out(&cwd, &["symbolic-ref", "--short", "HEAD"]).map_err(|_| rejected)?;
    if let Err(e) = pull_out(
        &cwd,
        &["pull", "--rebase", "--autostash", "origin", &branch],
    ) {
        let conflicts = git_merge_conflicts(cwd.clone());
        let _ = git_out(&cwd, &["rebase", "--abort"]);
        if conflicts.is_empty() {
            return Err(format!("pulling new commits from origin/{branch}: {e}"));
        }
        return Err(format!(
            "new commits on origin/{branch} conflict with yours in {} — your commit is kept locally; pull, resolve, then push",
            conflicts.join(", ")
        ));
    }
    git_push(cwd, flags).map(|()| true)
}

/// A failed push in words: origin being ahead says so and what to do, and
/// git's "To <remote>" heading, which says nothing about what went wrong, is
/// left out so the reason comes first.
pub(crate) fn explain_push(stderr: &str) -> String {
    if is_behind_rejection(stderr) {
        return match rejected_branch(stderr) {
            Some(branch) => format!("origin/{branch} has commits you don't have yet. {PULL_FIRST}"),
            None => format!("origin has commits you don't have yet. {PULL_FIRST}"),
        };
    }
    let lines: Vec<&str> = stderr.lines().collect();
    let kept: Vec<&str> = lines
        .iter()
        .enumerate()
        .filter(|(i, line)| {
            !(line.starts_with("To ") && lines.get(i + 1).is_some_and(|next| next.starts_with(' ')))
        })
        .map(|(_, line)| *line)
        .collect();
    if kept.is_empty() {
        return stderr.to_string();
    }
    kept.join("\n").trim().to_string()
}

/// The branch on origin in " ! [rejected]   HEAD -> main (fetch first)".
fn rejected_branch(stderr: &str) -> Option<&str> {
    let line = stderr.lines().find(|l| l.contains("[rejected]"))?;
    let (_, to) = line.split_once(" -> ")?;
    let branch = to.split_once(" (").map_or(to, |(b, _)| b).trim();
    (!branch.is_empty()).then_some(branch)
}

/// Git's "[rejected] … (fetch first)" / "(non-fast-forward)" — origin is ahead.
/// These markers are not translated, so matching them is locale-safe.
fn is_behind_rejection(stderr: &str) -> bool {
    stderr.contains("[rejected]")
        && (stderr.contains("(fetch first)") || stderr.contains("(non-fast-forward)"))
}

#[cfg(test)]
mod tests {
    use super::{explain_push, git_push_rebasing, is_behind_rejection};
    use crate::git::git_out;
    use std::path::Path;

    struct Repos {
        _dir: tempfile::TempDir,
        mine: String,
        theirs: String,
    }

    fn setup() -> Repos {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().to_string_lossy().to_string();
        git_out(&root, &["init", "-q", "--bare", "-b", "main", "origin.git"]).unwrap();
        let clone = |name: &str| {
            git_out(&root, &["clone", "-q", "origin.git", name]).unwrap();
            let path = format!("{root}/{name}");
            for (k, v) in [
                ("user.name", "lpm"),
                ("user.email", "lpm@localhost"),
                ("commit.gpgsign", "false"),
            ] {
                git_out(&path, &["config", k, v]).unwrap();
            }
            path
        };
        let mine = clone("mine");
        commit(&mine, "shared.txt", "base\n");
        git_out(&mine, &["push", "-q", "-u", "origin", "main"]).unwrap();
        let theirs = clone("theirs");
        Repos {
            _dir: dir,
            mine,
            theirs,
        }
    }

    fn commit(repo: &str, file: &str, body: &str) {
        std::fs::write(Path::new(repo).join(file), body).unwrap();
        git_out(repo, &["add", file]).unwrap();
        git_out(repo, &["commit", "-q", "-m", file]).unwrap();
    }

    fn origin_log(repo: &str) -> String {
        git_out(repo, &["fetch", "-q", "origin"]).unwrap();
        git_out(repo, &["log", "--format=%s", "origin/main"]).unwrap()
    }

    #[test]
    fn a_push_origin_already_accepts_does_not_rebase() {
        let r = setup();
        commit(&r.mine, "mine.txt", "mine\n");
        assert_eq!(git_push_rebasing(r.mine.clone(), vec![]), Ok(false));
        assert_eq!(origin_log(&r.mine), "mine.txt\nshared.txt");
    }

    #[test]
    fn when_origin_moved_on_it_rebases_and_pushes_both() {
        let r = setup();
        commit(&r.theirs, "theirs.txt", "theirs\n");
        git_out(&r.theirs, &["push", "-q"]).unwrap();
        commit(&r.mine, "mine.txt", "mine\n");
        std::fs::write(Path::new(&r.mine).join("wip.txt"), "untouched\n").unwrap();
        git_out(&r.mine, &["add", "wip.txt"]).unwrap();

        assert_eq!(git_push_rebasing(r.mine.clone(), vec![]), Ok(true));
        assert_eq!(origin_log(&r.mine), "mine.txt\ntheirs.txt\nshared.txt");
        assert_eq!(
            git_out(&r.mine, &["status", "--porcelain"]).unwrap(),
            "A  wip.txt",
            "uncommitted work survives the autostash"
        );
    }

    #[test]
    fn a_conflicting_rebase_is_rolled_back_and_nothing_is_pushed() {
        let r = setup();
        commit(&r.theirs, "shared.txt", "theirs\n");
        git_out(&r.theirs, &["push", "-q"]).unwrap();
        commit(&r.mine, "shared.txt", "mine\n");
        let before = git_out(&r.mine, &["rev-parse", "HEAD"]).unwrap();

        let err = git_push_rebasing(r.mine.clone(), vec![]).unwrap_err();
        assert!(err.contains("conflict with yours in shared.txt"), "{err}");
        assert_eq!(git_out(&r.mine, &["rev-parse", "HEAD"]).unwrap(), before);
        assert_eq!(
            git_out(&r.mine, &["symbolic-ref", "--short", "HEAD"]).unwrap(),
            "main",
            "not left mid-rebase"
        );
        assert_eq!(origin_log(&r.mine), "shared.txt\nshared.txt");
    }

    /// What a `git fetch` running alongside the next one leaves in FETCH_HEAD:
    /// each empties the file as it starts and adds its lines as it ends, so the
    /// branch is listed twice and the pull refuses to go on. Only the next fetch.
    #[cfg(unix)]
    fn fetch_alongside_next_fetch(r: &Repos) {
        let root = Path::new(&r.mine).parent().unwrap();
        let _ = std::fs::remove_file(root.join("alongside.done"));
        let sha = git_out(&r.theirs, &["rev-parse", "HEAD"]).unwrap();
        let script = root.join("alongside.sh");
        std::fs::write(
            &script,
            format!(
                "if [ ! -e '{done}' ]; then\n  : > '{done}'\n  printf '%s\\t\\tbranch main of elsewhere\\n' {sha} >> '{fetch_head}'\nfi\nexec git upload-pack \"$@\"\n",
                done = root.join("alongside.done").display(),
                fetch_head = Path::new(&r.mine).join(".git").join("FETCH_HEAD").display(),
            ),
        )
        .unwrap();
        let uploadpack = format!("sh '{}'", script.display());
        git_out(
            &r.mine,
            &["config", "remote.origin.uploadpack", &uploadpack],
        )
        .unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn a_fetch_running_alongside_the_catch_up_does_not_stop_the_push() {
        let r = setup();
        commit(&r.theirs, "theirs.txt", "theirs\n");
        git_out(&r.theirs, &["push", "-q"]).unwrap();
        commit(&r.mine, "mine.txt", "mine\n");
        fetch_alongside_next_fetch(&r);

        assert_eq!(git_push_rebasing(r.mine.clone(), vec![]), Ok(true));
        assert_eq!(origin_log(&r.mine), "mine.txt\ntheirs.txt\nshared.txt");
    }

    #[cfg(unix)]
    #[test]
    fn a_fetch_running_alongside_a_pull_does_not_stop_it() {
        let r = setup();
        commit(&r.theirs, "theirs.txt", "theirs\n");
        git_out(&r.theirs, &["push", "-q"]).unwrap();
        let base = git_out(&r.mine, &["rev-parse", "HEAD"]).unwrap();

        for strategy in ["ff-only", "rebase"] {
            git_out(&r.mine, &["reset", "-q", "--hard", &base]).unwrap();
            fetch_alongside_next_fetch(&r);
            assert_eq!(
                crate::git::pull_branch(r.mine.clone(), strategy.into(), vec![]),
                Ok(()),
                "{strategy}"
            );
            assert_eq!(
                git_out(&r.mine, &["log", "--format=%s"]).unwrap(),
                "theirs.txt\nshared.txt",
                "{strategy}"
            );
        }
    }

    #[test]
    fn a_push_origin_refused_for_being_ahead_says_so() {
        let r = setup();
        commit(&r.theirs, "theirs.txt", "theirs\n");
        git_out(&r.theirs, &["push", "-q"]).unwrap();
        commit(&r.mine, "mine.txt", "mine\n");
        assert_eq!(
            crate::git::git_push(r.mine.clone(), vec![]),
            Err("origin/main has commits you don't have yet. Pull first, then push.".into())
        );
    }

    #[test]
    fn a_push_error_leads_with_the_reason_not_the_remote() {
        assert_eq!(
            explain_push(
                "To github.com:acme/web.git\n ! [remote rejected] HEAD -> main (protected branch hook declined)\nerror: failed to push some refs to 'github.com:acme/web.git'"
            ),
            "! [remote rejected] HEAD -> main (protected branch hook declined)\nerror: failed to push some refs to 'github.com:acme/web.git'"
        );
        assert_eq!(
            explain_push("fatal: Authentication failed for 'https://github.com/acme/web.git/'"),
            "fatal: Authentication failed for 'https://github.com/acme/web.git/'"
        );
        assert_eq!(
            explain_push(" ! [rejected]        main (fetch first)"),
            "origin has commits you don't have yet. Pull first, then push."
        );
    }

    #[test]
    fn only_an_origin_ahead_rejection_counts() {
        assert!(is_behind_rejection(
            " ! [rejected]        HEAD -> main (fetch first)\nerror: failed to push some refs"
        ));
        assert!(is_behind_rejection(
            " ! [rejected]        HEAD -> main (non-fast-forward)"
        ));
        assert!(!is_behind_rejection(
            " ! [rejected]        HEAD -> main (stale info)"
        ));
        assert!(!is_behind_rejection(
            " ! [remote rejected] HEAD -> main (protected branch hook declined)"
        ));
    }
}
