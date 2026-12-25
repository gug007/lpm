use super::*;

fn answer(problem: &str, rest: &[&str]) -> Vec<u8> {
    let mut out = b"Welcome to the build VM\n".to_vec();
    out.extend_from_slice(MARK);
    for field in [&[problem], rest].concat() {
        out.extend_from_slice(field.as_bytes());
        out.push(0);
    }
    out
}

#[test]
fn reads_the_answer_behind_a_banner() {
    let out = answer("", &["/srv\n", "yes", "web", "Api", "a\nb", "", "3"]);
    let listing = parse(&out).unwrap().listing.unwrap();
    assert_eq!(listing.path, "/srv");
    assert_eq!(listing.parent.as_deref(), Some("/"));
    assert_eq!(listing.dirs, ["a\nb", "Api", "web"]);
    assert_eq!((listing.total, listing.readable), (3, true));
}

#[test]
fn an_answer_that_was_cut_off_is_no_answer() {
    let out = answer("", &["/srv\n", "yes", "web"]);
    assert_eq!(parse(&out), None);
    assert_eq!(parse(b"This account is currently not available.\n"), None);
    assert_eq!(parse(b""), None);
}

#[test]
fn a_problem_can_come_alone_or_with_the_home_folder() {
    let alone = parse(&answer("denied", &[])).unwrap();
    assert_eq!(alone.problem, Some(Problem::Denied));
    assert_eq!(alone.listing, None);
    let home = parse(&answer("missing", &["/home/d\n", "yes", "", "0"])).unwrap();
    assert_eq!(home.problem, Some(Problem::Missing));
    assert_eq!(home.listing.unwrap().path, "/home/d");
}

#[test]
fn the_top_of_the_disk_has_nothing_above_it() {
    assert_eq!(parent("/"), None);
    assert_eq!(parent("/srv").as_deref(), Some("/"));
    assert_eq!(parent("/srv/web").as_deref(), Some("/srv"));
}

// The command itself, run the way sshd hands it to a login shell.
#[cfg(unix)]
mod on_a_disk {
    use super::*;
    use std::os::unix::fs::{symlink, PermissionsExt};
    use std::path::Path;

    fn ask_in(shell: &str, home: &Path, path: &str, or_home: bool) -> Option<Answer> {
        let out = std::process::Command::new(shell)
            .args(["-c", &command(path, or_home)])
            .current_dir(home)
            .env("HOME", home)
            .output()
            .unwrap();
        parse(&out.stdout)
    }

    fn ask(home: &Path, path: &str) -> Answer {
        ask_in("/bin/sh", home, path, false).unwrap()
    }

    fn dirs(home: &Path, path: &str) -> Vec<String> {
        ask(home, path).listing.unwrap().dirs
    }

    fn home() -> tempfile::TempDir {
        let home = tempfile::tempdir().unwrap();
        for dir in [
            "srv/web app/logs",
            "srv/it's $HOME `id`",
            "srv/api",
            "srv/.git",
        ] {
            std::fs::create_dir_all(home.path().join(dir)).unwrap();
        }
        std::fs::write(home.path().join("srv/notes.txt"), "").unwrap();
        symlink("api", home.path().join("srv/current")).unwrap();
        symlink("nowhere", home.path().join("srv/broken")).unwrap();
        home
    }

    #[test]
    fn folders_and_links_to_folders_are_listed_and_nothing_else() {
        let home = home();
        let srv = dirs(home.path(), "~/srv");
        assert_eq!(srv, ["api", "current", "it's $HOME `id`", "web app"]);
        assert_eq!(dirs(home.path(), "srv"), srv, "from the home folder");
        assert_eq!(dirs(home.path(), "~"), ["srv"]);
        assert_eq!(dirs(home.path(), ""), ["srv"]);
        assert_eq!(dirs(home.path(), "~/srv/web app/"), ["logs"]);
        let empty = ask(home.path(), "~/srv/api").listing.unwrap();
        assert_eq!((empty.dirs.len(), empty.total), (0, 0));
    }

    #[test]
    fn a_link_keeps_its_own_path() {
        let home = home();
        let listing = ask(home.path(), "~/srv/current").listing.unwrap();
        assert!(listing.path.ends_with("/srv/current"), "{}", listing.path);
        assert!(listing.parent.unwrap().ends_with("/srv"));
    }

    #[test]
    fn nothing_in_a_path_runs() {
        let home = home();
        let made = home.path().join("made");
        for path in [
            format!("$(touch {})", made.display()),
            format!("`touch {}`", made.display()),
            format!("'; touch {}; '", made.display()),
            format!("\"; touch {} #", made.display()),
            format!("x\ntouch {}", made.display()),
            format!("\\'; touch {}; \\'", made.display()),
            "-P".into(),
            "-".into(),
        ] {
            let got = ask(home.path(), &path);
            assert_eq!(got.problem, Some(Problem::Missing), "{path}");
            assert!(!made.exists(), "{path}");
        }
        let odd = "~/srv/it's $HOME `id`";
        assert!(ask(home.path(), odd).listing.is_some());
    }

    #[test]
    fn what_is_wrong_with_a_path_is_told_apart() {
        let home = home();
        assert_eq!(ask(home.path(), "/no/such").problem, Some(Problem::Missing));
        let file = ask(home.path(), "~/srv/notes.txt");
        assert_eq!(file.problem, Some(Problem::NotAFolder));
        let broken = ask(home.path(), "~/srv/broken");
        assert_eq!(broken.problem, Some(Problem::Missing));
        let or_home = ask_in("/bin/sh", home.path(), "~/gone", true).unwrap();
        assert_eq!(or_home.problem, Some(Problem::Missing));
        assert_eq!(or_home.listing.unwrap().dirs, ["srv"]);
    }

    #[test]
    fn a_locked_folder_is_not_a_missing_one() {
        let home = home();
        let api = home.path().join("srv/api");
        std::fs::create_dir(api.join("inside")).unwrap();
        let mode = |m| std::fs::set_permissions(&api, PermissionsExt::from_mode(m)).unwrap();
        mode(0o000);
        // Root opens anything, as in a container's test run.
        if std::fs::read_dir(&api).is_ok() {
            mode(0o755);
            return;
        }
        let locked = ask(home.path(), "~/srv/api").problem;
        let below = ask(home.path(), "~/srv/api/inside").problem;
        mode(0o111);
        let blind = ask(home.path(), "~/srv/api").listing.unwrap();
        mode(0o755);
        assert_eq!(locked, Some(Problem::Denied));
        assert_eq!(below, Some(Problem::Denied));
        assert!(!blind.readable && blind.dirs.is_empty());
    }

    #[test]
    fn thousands_are_counted_and_only_so_many_sent() {
        let home = tempfile::tempdir().unwrap();
        let many = MAX_NAMES + 20;
        for n in 0..many {
            std::fs::create_dir(home.path().join(format!("customer-{n:05}"))).unwrap();
        }
        let listing = ask(home.path(), "").listing.unwrap();
        assert_eq!((listing.dirs.len(), listing.total), (MAX_NAMES, many));
    }

    #[test]
    fn every_login_shell_here_reads_it_the_same() {
        let home = home();
        let want = ask(home.path(), "~/srv");
        let shells = ["bash", "zsh", "dash", "fish", "tcsh", "ksh"];
        for shell in shells.map(|s| format!("/bin/{s}")) {
            if Path::new(&shell).exists() {
                let got = ask_in(&shell, home.path(), "~/srv", false);
                assert_eq!(got.as_ref(), Some(&want), "{shell}");
            }
        }
    }
}
