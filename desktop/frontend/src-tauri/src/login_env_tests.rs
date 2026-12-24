use super::*;

#[test]
fn reads_what_is_set_past_a_banner() {
    let mut values = vec![""; NAMES.len()];
    values[0] = "/opt/homebrew/bin:/usr/bin";
    values[2] = "/work/codex";
    let said = format!("Welcome!\n{START}{}{END}bye", values.join(NEXT));
    let env = parse(&said).unwrap();
    assert_eq!(env.len(), 2, "unset ones are left out");
    assert_eq!(env["PATH"], "/opt/homebrew/bin:/usr/bin");
    assert_eq!(env["CODEX_HOME"], "/work/codex");
    assert!(parse(&format!("{START}/usr/bin")).is_none(), "cut short");
}

#[cfg(unix)]
#[test]
fn one_shell_answers_for_every_variable() {
    let env = read_shell("/bin/sh", LIMIT).unwrap();
    assert!(env["PATH"].contains("/bin"));
}

#[cfg(unix)]
#[test]
fn a_shell_that_never_answers_is_given_up_on() {
    use std::os::unix::fs::PermissionsExt;
    let dir = tempfile::tempdir().unwrap();
    let shell = dir.path().join("shell");
    std::fs::write(&shell, "#!/bin/sh\nexec sleep 30\n").unwrap();
    std::fs::set_permissions(&shell, PermissionsExt::from_mode(0o755)).unwrap();
    let started = std::time::Instant::now();
    assert!(read_shell(shell.to_str().unwrap(), Duration::from_millis(300)).is_none());
    assert!(started.elapsed() < Duration::from_secs(10));
}

#[cfg(unix)]
#[test]
fn login_shell_order_outranks_hardcoded_dirs() {
    let login = "/home/u/.local/bin:/home/u/.nvm/bin:relative:/gone:/opt/homebrew/bin:/usr/bin";
    let own = "/opt/homebrew/bin:/usr/local/bin:/home/u/.local/bin:/usr/bin:/bin";
    let merged = login_path_first(login, own, |dir| dir != "/gone");
    assert_eq!(
        merged,
        "/home/u/.local/bin:/home/u/.nvm/bin:/opt/homebrew/bin:/usr/bin:/usr/local/bin:/bin"
    );
}

#[cfg(unix)]
#[test]
fn a_kept_path_counts_only_for_the_shell_it_came_from() {
    let text = "/bin/zsh\n/opt/homebrew/bin:/usr/bin";
    assert_eq!(
        kept::parse(text, "/bin/zsh").as_deref(),
        Some("/opt/homebrew/bin:/usr/bin")
    );
    assert_eq!(kept::parse(text, "/bin/bash"), None);
    assert_eq!(kept::parse("/bin/zsh\n", "/bin/zsh"), None);
    assert_eq!(kept::parse("", "/bin/zsh"), None);
}

#[cfg(unix)]
#[test]
#[ignore = "sets LPM_DIR and PATH for the whole process: run it alone"]
fn a_launch_starts_with_the_path_of_the_one_before() {
    let dir = tempfile::tempdir().unwrap();
    std::env::set_var(crate::config::DIR_ENV, dir.path());
    let launch = || {
        std::env::set_var("PATH", "/usr/bin:/bin");
        let started = std::time::Instant::now();
        use_login_path();
        (started.elapsed(), std::env::var("PATH").unwrap())
    };

    let (first, _) = launch();
    assert!(first < Duration::from_secs(3), "{first:?}");
    let login = exported("PATH").unwrap();
    let kept = || kept::read(&login_shell());
    while kept().is_none() {
        std::thread::sleep(Duration::from_millis(20));
    }
    assert_eq!(kept().as_deref(), Some(login.as_str()));

    let (second, path) = launch();
    assert!(second < Duration::from_millis(100), "{second:?}");
    assert!(path.len() > "/usr/bin:/bin".len(), "{path}");
}
