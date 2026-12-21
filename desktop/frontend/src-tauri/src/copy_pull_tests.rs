use super::*;

/// A repository with no commits, whose origin is at `url`.
fn repo(url: &str) -> (tempfile::TempDir, String) {
    let dir = tempfile::tempdir().unwrap();
    let cwd = dir.path().to_string_lossy().into_owned();
    git_out(&cwd, &["init", "-q"]).unwrap();
    git_out(&cwd, &["remote", "add", "origin", url]).unwrap();
    (dir, cwd)
}

#[test]
fn a_copy_with_nothing_to_pull_from_says_nothing() {
    let plain = tempfile::tempdir().unwrap();
    assert_eq!(pull_latest(plain.path()), None, "no repository");
    let (dir, _) = repo("https://127.0.0.1:1/shop.git");
    assert_eq!(pull_latest(dir.path()), None, "a branch with no upstream");
}

/// A server that takes the connection and never says a word.
#[test]
fn a_remote_that_never_answers_is_given_up_on() {
    let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let (_dir, cwd) = repo(&format!("http://{}/a.git", server.local_addr().unwrap()));
    let started = Instant::now();
    let gave_up = fetch(&cwd, Duration::from_millis(600));
    assert!(matches!(gave_up, Err(Failure::NoAnswer)));
    assert!(started.elapsed() < Duration::from_secs(10));
}

#[test]
fn a_remote_that_is_gone_is_said_in_gits_words() {
    let (dir, cwd) = repo("moved.git");
    let Err(Failure::Git(said)) = fetch(&cwd, ANSWER) else {
        panic!("fetched from nowhere");
    };
    let why = fetch_failure(&said);
    assert!(
        why.starts_with("Git said: 'moved.git' does not appear"),
        "{why}"
    );
    drop(dir);
}

#[test]
fn a_failed_fetch_is_put_in_words() {
    let offline = "fatal: unable to access 'https://x.test/a.git/': Could not resolve host: x.test";
    assert_eq!(
        fetch_failure(offline),
        "Network error: could not reach the repository host."
    );
    assert_eq!(
        fetch_failure("remote: Counting objects: 100%\rremote: done\nerror: bad pack\n"),
        "Git said: bad pack"
    );
    assert_eq!(fetch_failure(""), "Git couldn't fetch the new commits.");
}

#[test]
fn a_branch_with_commits_of_its_own_is_told_from_work_in_the_way() {
    assert!(moved_apart(
        "hint: Diverging branches can't be fast-forwarded, you need to either:\nfatal: Not possible to fast-forward, aborting."
    ));
    assert!(!moved_apart(
        "Updating 1a2b..3c4d\nFast-forward\nerror: Your local changes to the following files would be overwritten by merge:\n\tREADME.md"
    ));
}

#[test]
fn copies_left_behind_are_told_in_one_line() {
    let copy = |name: &str| (name.to_string(), "origin didn't answer.".to_string());
    assert_eq!(summary(&[]), None);
    assert_eq!(
        summary(&[copy("shop-a")]).as_deref(),
        Some("Couldn't pull the latest changes into shop-a. origin didn't answer.")
    );
    assert_eq!(
        summary(&[copy("shop-a"), copy("shop-b")]).as_deref(),
        Some("Couldn't pull the latest changes into 2 copies. origin didn't answer.")
    );
}
