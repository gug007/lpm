use super::*;

fn going() -> AtomicBool {
    AtomicBool::new(false)
}

fn pull(root: &Path) -> Option<String> {
    begin(root).and_then(Pull::finish)
}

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
    assert_eq!(pull(plain.path()), None, "no repository");
    let (dir, _) = repo("https://127.0.0.1:1/shop.git");
    assert_eq!(pull(dir.path()), None, "a branch with no upstream");
}

/// A server that takes the connection and never says a word.
#[test]
fn a_remote_that_never_answers_is_given_up_on() {
    let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let (_dir, cwd) = repo(&format!("http://{}/a.git", server.local_addr().unwrap()));
    let started = Instant::now();
    let gave_up = fetch(&cwd, Duration::from_millis(600), &going());
    assert!(matches!(gave_up, Err(Failure::NoAnswer)));
    assert!(started.elapsed() < Duration::from_secs(10));
}

/// So a copy that can't be made is deleted right away, not once git gives up.
#[test]
fn a_fetch_that_is_stopped_ends_at_once() {
    let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let (_dir, cwd) = repo(&format!("http://{}/a.git", server.local_addr().unwrap()));
    let started = Instant::now();
    let stopped = fetch(&cwd, ANSWER, &AtomicBool::new(true));
    assert!(matches!(stopped, Err(Failure::Stopped)));
    assert!(started.elapsed() < Duration::from_secs(10));
}

#[test]
fn a_remote_that_is_gone_is_said_in_gits_words() {
    let (dir, cwd) = repo("moved.git");
    let Err(Failure::Git(said)) = fetch(&cwd, ANSWER, &going()) else {
        panic!("fetched from nowhere");
    };
    let why = fetch_failure(&said);
    assert!(
        why.starts_with("Git said: 'moved.git' does not appear"),
        "{why}"
    );
    drop(dir);
}

/// `origin` with a commit that its clone `mine` doesn't have yet.
struct Behind(tempfile::TempDir);

impl Behind {
    fn new() -> Self {
        let it = Self(tempfile::tempdir().unwrap());
        std::fs::create_dir(it.at("origin")).unwrap();
        it.git("origin", &["init", "-q", "-b", "main"]);
        it.commit("first");
        it.git("", &["clone", "-q", "origin", "mine"]);
        it.commit("second");
        std::fs::create_dir(it.at("copy")).unwrap();
        it
    }

    fn at(&self, name: &str) -> std::path::PathBuf {
        self.0.path().join(name)
    }

    fn git(&self, name: &str, args: &[&str]) -> String {
        git_out(&self.at(name).to_string_lossy(), args).unwrap()
    }

    fn commit(&self, file: &str) {
        std::fs::write(self.at("origin").join(file), file).unwrap();
        self.git("origin", &["add", "."]);
        let me = ["-c", "user.name=Test", "-c", "user.email=test@example.com"];
        self.git("origin", &[&me[..], &["commit", "-q", "-m", file]].concat());
    }

    fn bring(&self, name: &str) {
        let (mine, copy) = (self.at("mine").join(name), self.at("copy").join(name));
        crate::projects_crud::cp_c_r(&mine, &copy).unwrap();
    }
}

/// The rest of the files come while Git fetches, as in a copy being made.
#[test]
fn a_copy_gets_the_newest_commits_from_its_git_alone() {
    let repos = Behind::new();
    repos.bring(".git");
    let pull = begin(&repos.at("copy")).unwrap();
    repos.bring("first");
    assert_eq!(pull.finish(), None);
    assert!(repos.at("copy").join("second").exists());
    assert_eq!(repos.git("copy", &["status", "--porcelain"]), "");
    assert!(!repos.at("mine").join("second").exists());
}

#[test]
fn a_remote_only_the_projects_own_files_lead_to_is_reached_once_they_are_there() {
    let repos = Behind::new();
    let origin = repos.at("origin");
    repos.git("mine", &["remote", "set-url", "origin", "shop:origin"]);
    repos.git("mine", &["config", "include.path", "../shop.gitconfig"]);
    let leads = format!(
        "[url \"{}\"]\n\tinsteadOf = shop:origin\n",
        origin.to_string_lossy().replace('\\', "/")
    );
    std::fs::write(repos.at("mine").join("shop.gitconfig"), leads).unwrap();
    repos.git("mine", &["config", "core.sshCommand", "false"]);

    repos.bring(".git");
    let pull = begin(&repos.at("copy")).unwrap();
    while !pull.fetching.as_ref().unwrap().is_finished() {
        std::thread::sleep(TICK);
    }
    repos.bring("first");
    repos.bring("shop.gitconfig");
    assert_eq!(pull.finish(), None);
    assert!(repos.at("copy").join("second").exists());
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
