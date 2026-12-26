use super::*;

/// A repository in `web`, with worktrees beside it.
struct Repository {
    dir: tempfile::TempDir,
    git: PathBuf,
}

fn git(at: &Path, args: &[&str]) -> String {
    let who = ["-c", "user.name=me", "-c", "user.email=me@example.com"];
    git_out(&at.to_string_lossy(), &[&who, args].concat()).unwrap()
}

/// As if nobody had touched anything in `path` for a month.
fn long_ago(path: &Path) {
    if path.is_dir() {
        let inside = std::fs::read_dir(path).unwrap().flatten();
        inside.for_each(|entry| long_ago(&entry.path()));
    } else {
        let at = SystemTime::now() - Duration::from_secs(30 * DAY.as_secs());
        let file = std::fs::File::options().append(true).open(path).unwrap();
        file.set_modified(at).unwrap();
    }
}

impl Repository {
    fn new() -> Self {
        let dir = tempfile::tempdir().unwrap();
        let root = dunce::canonicalize(dir.path()).unwrap().join("web");
        std::fs::create_dir(&root).unwrap();
        git(&root, &["init", "-q", "-b", "main"]);
        std::fs::write(root.join(".gitignore"), ".env\n*.log\ntarget/\n").unwrap();
        std::fs::write(root.join("a.txt"), "a").unwrap();
        std::fs::write(root.join(".env"), "KEY=1").unwrap();
        git(&root, &["add", "a.txt", ".gitignore"]);
        git(&root, &["commit", "-q", "-m", "first"]);
        let git = root.join(".git");
        Self { dir, git }
    }

    fn root(&self) -> &Path {
        self.git.parent().unwrap()
    }

    fn tree(&self, name: &str, args: &[&str]) -> Worktree {
        let folder = self.root().with_file_name(name);
        let at = folder.to_string_lossy();
        let args = [&["worktree", "add", "-q", &at], args].concat();
        git(self.root(), &args);
        self.find(name)
    }

    fn find(&self, name: &str) -> Worktree {
        let mut all = all_in(&self.git).into_iter();
        all.find(|tree| tree.name == name).unwrap()
    }

    fn age(&self, tree: &Worktree) {
        long_ago(&tree.folder);
        let own = self.git.join("worktrees").join(&tree.name);
        long_ago(&own);
        // The log keeps its new date, as after `git gc`.
        let at = SystemTime::now() - Duration::from_secs(30 * DAY.as_secs());
        let line = format!(
            "0 1 me <me@example.com> {} +0000\tcommit: x\n",
            unix(at).unwrap()
        );
        std::fs::write(own.join("logs/HEAD"), line).unwrap();
    }
}

#[test]
fn one_with_nothing_unsaved_goes_and_its_branch_stays() {
    let repo = Repository::new();
    let tree = repo.tree("task", &["-b", "fix"]);
    std::fs::write(tree.folder.join("b.txt"), "b").unwrap();
    git(&tree.folder, &["add", "."]);
    git(&tree.folder, &["commit", "-q", "-m", "second"]);
    assert_eq!(tree.unsaved(&tree.status().unwrap()), Ok(None));
    let why = remove(&repo.git, &tree).unwrap_err();
    assert!(why.starts_with("Something changed"), "{why}");
    assert!(tree.folder.exists());

    repo.age(&tree);
    remove(&repo.git, &tree).unwrap();
    assert!(!tree.folder.exists() && all_in(&repo.git).is_empty());
    let log = git(repo.root(), &["log", "--format=%s", "fix"]);
    assert_eq!(log.trim(), "second\nfirst");
}

#[test]
fn one_with_a_commit_this_week_was_used() {
    let repo = Repository::new();
    let tree = repo.tree("task", &["-b", "fix"]);
    repo.age(&tree);
    assert!(unused_for(tree.used_by_git(), UNUSED));
    git(
        &tree.folder,
        &["commit", "-q", "--allow-empty", "-m", "second"],
    );
    assert!(!unused_for(tree.used_by_git(), UNUSED));
}

#[test]
fn one_with_work_only_there_stays_and_says_what() {
    let repo = Repository::new();
    let changed = repo.tree("changed", &["-b", "one"]);
    std::fs::write(changed.folder.join("a.txt"), "more").unwrap();
    std::fs::write(changed.folder.join("new.txt"), "new").unwrap();
    let said = |tree: &Worktree| {
        let status = tree.status().unwrap();
        tree.unsaved(&status).unwrap().unwrap_or_default()
    };
    assert_eq!(said(&changed), "2 files not committed");

    let alone = repo.tree("alone", &["--detach"]);
    assert_eq!(said(&alone), "");
    std::fs::write(alone.folder.join("b.txt"), "b").unwrap();
    git(&alone.folder, &["add", "."]);
    git(&alone.folder, &["commit", "-q", "-m", "on no branch"]);
    assert_eq!(said(&alone), "1 commit on no branch");

    let halfway = repo.tree("halfway", &["-b", "two"]);
    std::fs::write(repo.git.join("worktrees/halfway/MERGE_HEAD"), "").unwrap();
    std::fs::write(halfway.folder.join("new.txt"), "new").unwrap();
    assert_eq!(
        said(&halfway),
        "A merge isn't finished, 1 file not committed"
    );

    let locked = repo.tree("locked", &["-b", "three"]);
    git(repo.root(), &["worktree", "lock", "../locked"]);
    assert_eq!(said(&locked), "Locked in Git");

    for tree in [&changed, &alone, &halfway, &locked] {
        repo.age(tree);
        let why = remove(&repo.git, tree).unwrap_err();
        assert!(why.starts_with("It stays: "), "{why}");
        assert!(tree.folder.join("a.txt").exists());
    }
}

#[test]
fn names_an_ignored_file_the_project_does_not_have() {
    let repo = Repository::new();
    let tree = repo.tree("task", &["-b", "fix"]);
    let note = || tree.only_there(&tree.status().unwrap(), repo.root());
    std::fs::write(tree.folder.join(".env"), "KEY=1").unwrap();
    std::fs::write(tree.folder.join("dev.log"), "x").unwrap();
    assert_eq!(note(), None);
    std::fs::write(tree.folder.join(".env"), "KEY=2").unwrap();
    assert_eq!(note().unwrap(), "Has a .env of its own");
}

#[test]
fn a_file_that_was_renamed_counts_once_and_ignored_folders_do_not() {
    let said = "R  new.txt\0old.txt\0 M a.txt\0?? b/\0!! .env\0!! node_modules/\0";
    let status = Status {
        not_committed: 3,
        ignored: vec![".env".into()],
    };
    assert_eq!(Status::of(said), status);
    assert_eq!(Status::of(""), Status::default());
}

#[test]
fn a_folder_that_is_gone_or_belongs_to_another_repository_is_not_listed() {
    let repo = Repository::new();
    let gone = repo.tree("gone", &["-b", "one"]);
    std::fs::remove_dir_all(&gone.folder).unwrap();
    let taken = repo.tree("taken", &["-b", "two"]);
    std::fs::remove_dir_all(&taken.folder).unwrap();
    std::fs::create_dir(&taken.folder).unwrap();
    git(&taken.folder, &["init", "-q"]);
    assert!(all_in(&repo.git).is_empty());
}

#[test]
fn a_project_and_one_that_holds_a_project_are_left_out() {
    let repo = Repository::new();
    let [copy, around, _free] = ["copy", "around", "free"].map(|n| repo.tree(n, &["-b", n]));
    let mut all = Vec::new();
    add(&mut all, "web".into(), repo.root().to_path_buf());
    let projects = [copy.folder.clone(), around.folder.join("apps/site")];
    let left = left_in(&all[0], &projects);
    let names: Vec<&str> = left.iter().map(|tree| tree.name.as_str()).collect();
    assert_eq!(names, ["free"]);
}

#[test]
fn a_repository_goes_by_the_project_that_holds_it() {
    let repo = Repository::new();
    let copy = repo.tree("copy", &["-b", "one"]);
    let mut all = Vec::new();
    add(&mut all, "a-copy".into(), copy.folder.clone());
    add(&mut all, "web".into(), repo.root().to_path_buf());
    add(&mut all, "web-again".into(), repo.root().to_path_buf());
    add(&mut all, "no-git".into(), repo.dir.path().to_path_buf());
    let said: Vec<&str> = all.iter().map(|repo| repo.project.as_str()).collect();
    assert_eq!(said, ["web"]);
}

#[test]
fn one_inside_the_project_takes_what_was_built_there_with_it() {
    let repo = Repository::new();
    let at = repo.root().join(".claude/worktrees/task");
    let at = at.to_string_lossy();
    git(repo.root(), &["worktree", "add", "-q", &at, "-b", "one"]);
    let inside = inside("web", repo.root());
    let task = PathBuf::from(".claude/worktrees/task");
    assert_eq!(inside, [(task, "worktree/web/task".to_string())]);

    let tree = |folder: &str| Worktree {
        name: "x".into(),
        folder: folder.into(),
        about: PathBuf::new(),
    };
    let title = |folder: &str| tree(folder).title(repo.root());
    assert_eq!(title("/me/worktrees/agent-a1"), "agent-a1");
    assert_eq!(title("/me/worktrees/4623/web"), "4623/web");
}
