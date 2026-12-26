use super::*;
use std::fs;

const DAY: Duration = Duration::from_secs(24 * 60 * 60);
const FILE: usize = 16 * 1024;

/// A file last changed so many hours ago.
fn file(at: PathBuf, hours: u64) -> PathBuf {
    fs::create_dir_all(at.parent().unwrap()).unwrap();
    fs::write(&at, vec![b'x'; FILE]).unwrap();
    // It takes no room until it's on the disk, and Windows flushes only what it may write.
    let written = File::options().write(true).open(&at).unwrap();
    written.sync_all().unwrap();
    aged(&at, hours);
    at
}

fn aged(at: &Path, hours: u64) {
    rebuildable::tests::aged(at, HOUR * hours as u32 + Duration::from_secs(60));
}

/// One build of a crate as Cargo leaves it, from its main file `source` on.
fn build(profile: &Path, name: &str, hash: char, endings: &[&str], source: &str, hours: u64) {
    let hash = hash.to_string().repeat(HASH);
    let mark = format!(".fingerprint/my-{name}-{hash}/invoked.timestamp");
    file(profile.join(mark), hours);
    for ending in endings {
        file(profile.join(format!("deps/{name}-{hash}{ending}")), hours);
    }
    let said = profile.join(format!("deps/{name}-{hash}.d"));
    let line = format!("{}: {source} src/other.rs\n", said.display());
    fs::write(&said, line).unwrap();
    aged(&said, hours);
}

fn target(dir: &Path) -> Target<'_> {
    Target {
        dir,
        skip: &[],
        put_here: None,
    }
}

fn profile(dir: &Path) -> PathBuf {
    let profile = dir.join("debug");
    fs::create_dir_all(profile.join("deps")).unwrap();
    fs::create_dir_all(profile.join(".fingerprint")).unwrap();
    File::create(profile.join(".cargo-lock")).unwrap();
    profile
}

fn hashes(profile: &Path, folder: &str) -> String {
    let mut all: Vec<char> = by_hash(entries(&profile.join(folder)))
        .into_keys()
        .map(|hash| hash.chars().next().unwrap())
        .collect();
    all.sort_unstable();
    all.into_iter().collect()
}

fn trim(dir: &Path, least: Duration) -> (u64, Option<String>) {
    trim_where(dir, least, &|_| Ok(true))
}

/// A child that another test starts holds the lock of the last one for a moment.
fn trim_where(
    dir: &Path,
    least: Duration,
    may_go: &dyn Fn(&[PathBuf]) -> Result<bool, String>,
) -> (u64, Option<String>) {
    for _ in 0..200 {
        let done = target(dir).trim(least, may_go);
        if done.1.as_deref() != Some(BUILDING) {
            return done;
        }
        std::thread::sleep(Duration::from_millis(10));
    }
    panic!("the lock was never let go");
}

#[test]
fn of_the_projects_own_crates_only_the_newest_of_each_kind_stays() {
    let dir = tempfile::tempdir().unwrap();
    let debug = profile(dir.path());
    let program = |hash, hours| build(&debug, "web", hash, &[""], "src/main.rs", hours);
    program('a', 1);
    program('b', 50);
    program('c', 100);
    let lib =
        |hash, endings: &[&str], hours| build(&debug, "web", hash, endings, "src/lib.rs", hours);
    lib('d', &[".rlib", ".rmeta"], 200);
    lib('e', &[".rmeta"], 300);
    lib('f', &[".rmeta"], 400);
    let registry = "/home/me/.cargo/registry/src/index/syn-2.0.1/src/lib.rs";
    build(&debug, "syn", '1', &[".rlib"], registry, 1);
    build(&debug, "syn", '2', &[".rlib"], registry, 500);
    let windows = "C:\\cargo\\registry\\src\\syn\\src\\lib.rs";
    build(&debug, "syn", '3', &[".rlib"], windows, 500);
    file(debug.join("deps/rustcAb12Cd"), 500);

    let promised = target(dir.path()).replaced().bytes(DAY * 3);
    let (freed, problem) = trim(dir.path(), DAY * 3);
    assert_eq!((freed, problem), (promised, None));
    assert!(freed > 0);
    assert_eq!(hashes(&debug, "deps"), "123abde");
    assert_eq!(hashes(&debug, ".fingerprint"), "123abde");
    assert!(debug.join("deps/rustcAb12Cd").exists());

    assert!(trim(dir.path(), DAY).0 > 0);
    assert_eq!(hashes(&debug, "deps"), "123ade");
    assert_eq!(trim(dir.path(), HOUR), (0, None));
}

#[test]
fn what_was_built_around_the_newest_stays_with_it() {
    let dir = tempfile::tempdir().unwrap();
    let debug = profile(dir.path());
    let program = |hash, hours| build(&debug, "web", hash, &[".exe"], "src\\main.rs", hours);
    program('a', 100);
    program('b', 101);
    program('c', 103);
    assert!(trim(dir.path(), DAY).0 > 0);
    assert_eq!(hashes(&debug, "deps"), "ab");
}

#[test]
fn a_copy_of_the_project_counts_as_new() {
    let dir = tempfile::tempdir().unwrap();
    let debug = profile(dir.path());
    for (hash, hours) in [('a', 1), ('b', 500)] {
        build(&debug, "web", hash, &[""], "src/main.rs", hours);
    }
    // Copied with the time it had, as all files are.
    file(dir.path().join("CACHEDIR.TAG"), 900);
    let copied = Target::at(dir.path(), &[]);
    assert_eq!(copied.replaced().bytes(DAY), 0);
    assert!(target(dir.path()).replaced().bytes(DAY) > 0);
}

#[test]
fn object_files_written_once_more_go_and_the_newest_stay() {
    let dir = tempfile::tempdir().unwrap();
    let debug = profile(dir.path());
    let hash = "a".repeat(HASH);
    build(&debug, "web", 'a', &[""], "src/main.rs", 0);
    let object = |time: &str, part: &str, hours| {
        let name = format!("deps/web-{hash}.{part}.{time}.rcgu.o");
        file(debug.join(name), hours)
    };
    let newest = [object("0new", "p1", 0), object("0new", "p2", 5)];
    // The build before it changed one part, and shares the other with the newest.
    let shared = debug.join(format!("deps/web-{hash}.p2.0old.rcgu.o"));
    fs::hard_link(&newest[1], &shared).unwrap();
    let old = [object("0old", "p1", 3), shared];
    let just_now = object("0mid", "p1", 0);
    aged(&just_now, 0);
    let fixed = file(
        debug.join(format!("deps/web-{hash}.web.1f-cgu.0.rcgu.o")),
        900,
    );

    let (freed, problem) = trim(dir.path(), DAY * 30);
    assert_eq!(problem, None);
    if cfg!(unix) {
        assert_eq!(freed, FILE as u64, "the shared one frees nothing");
    }
    assert!(old.iter().all(|file| !file.exists()));
    assert!(newest
        .iter()
        .chain([&fixed, &just_now])
        .all(|file| file.exists()));
}

#[test]
fn a_replaced_build_goes_with_its_last_object_files() {
    let dir = tempfile::tempdir().unwrap();
    let debug = profile(dir.path());
    for (hash, hours) in [('a', 1), ('b', 90)] {
        build(&debug, "web", hash, &[""], "src/main.rs", hours);
        let hash = hash.to_string().repeat(HASH);
        for (time, hours) in [("t1", hours + 9), ("t2", hours)] {
            let name = format!("deps/web-{hash}.p.{time}.rcgu.o");
            file(debug.join(name), hours);
        }
    }
    let promised = target(dir.path()).replaced().bytes(DAY);
    assert_eq!(trim(dir.path(), DAY), (promised, None));
    assert_eq!(hashes(&debug, "deps"), "a");
    let left = entries(&debug.join("deps"));
    assert_eq!(left.len(), 3, "{left:?}");
}

#[test]
fn of_what_builds_go_on_from_the_newest_stays() {
    let dir = tempfile::tempdir().unwrap();
    let debug = profile(dir.path());
    for (id, hours) in [("web-1new", 2), ("web-2old", 80), ("api-3one", 900)] {
        file(
            debug.join(format!("incremental/{id}/s-1/query-cache.bin")),
            hours,
        );
    }
    assert!(trim(dir.path(), DAY).0 > 0);
    let mut left: Vec<String> = entries(&debug.join("incremental"))
        .iter()
        .map(|dir| dir.file_name().unwrap().to_string_lossy().into_owned())
        .collect();
    left.sort_unstable();
    assert_eq!(left, ["api-3one", "web-1new"]);
}

#[test]
fn past_the_limit_an_hour_is_old_enough() {
    let dir = tempfile::tempdir().unwrap();
    let one = Old::of(vec![file(dir.path().join("one"), 5)]);
    let mut found = Replaced::default();
    found.own.add(&one.tally);
    found.old.push(one);
    assert_eq!(found.bytes(DAY), 0);
    let least = |is_full| least_age(DAY, is_full);
    assert_eq!((least(false), least(true)), (DAY, HOUR));
    assert!(found.bytes(least(true)) > 0);
}

#[test]
fn a_profile_cargo_builds_in_stays_as_it_is() {
    let dir = tempfile::tempdir().unwrap();
    let debug = profile(dir.path());
    let release = dir.path().join("x86_64-pc-windows-gnu/release");
    for profile in [&debug, &release] {
        for (hash, hours) in [('a', 1), ('b', 90)] {
            build(profile, "web", hash, &[""], "src/main.rs", hours);
        }
    }
    let theirs = File::options().write(true).open(debug.join(".cargo-lock"));
    let theirs = theirs.unwrap();
    assert!(fsperm::try_lock_exclusive(&theirs).unwrap());
    let done = target(dir.path()).trim(DAY, &|_| Ok(true));
    assert_eq!(done, (0, Some(BUILDING.into())));

    File::create(release.join(".cargo-lock")).unwrap();
    assert!(trim(dir.path(), DAY).0 > 0);
    assert_eq!(hashes(&debug, "deps"), "ab");
    assert_eq!(hashes(&release, "deps"), "a");
}

#[test]
fn what_runs_or_is_refused_stays() {
    let dir = tempfile::tempdir().unwrap();
    let debug = profile(dir.path());
    for (hash, hours) in [('a', 1), ('b', 90), ('c', 95)] {
        build(&debug, "web", hash, &[""], "src/main.rs", hours);
    }
    let runs = format!("web-{}", "b".repeat(HASH));
    let is_free = |paths: &[PathBuf]| Ok(!paths.iter().any(|path| path.ends_with(&runs)));
    assert!(trim_where(dir.path(), DAY, &is_free).0 > 0);
    assert_eq!(hashes(&debug, "deps"), "ab");
    let no = |_: &[PathBuf]| Err("Web is running.".to_string());
    let done = trim_where(dir.path(), DAY, &no);
    assert_eq!(done, (0, Some("Web is running.".into())));
}

#[test]
fn a_platform_is_a_folder_with_profiles_of_its_own() {
    let dir = tempfile::tempdir().unwrap();
    profile(dir.path());
    let windows = dir.path().join("x86_64-pc-windows-gnu");
    profile(&windows);
    file(dir.path().join("doc/web/index.html"), 1);
    assert_eq!(platforms(dir.path()), std::slice::from_ref(&windows));
    let one = [windows.clone()];
    let some = Target {
        skip: &one,
        ..target(dir.path())
    };
    assert_eq!(some.profiles(), [dir.path().join("debug")]);
    assert_eq!(
        lock_platform(&windows).unwrap().len(),
        usize::from(cfg!(unix))
    );
}

#[test]
fn reads_the_main_file_a_build_names_first() {
    let first = |said: &str| first_source(said);
    let said = "/web/target/debug/deps/web-01.d: src/main.rs src/a.rs\n\nsrc/main.rs:\n";
    assert_eq!(first(said).as_deref(), Some("src/main.rs"));
    let said = "/my\\ web/web-01.d: my\\ app/main.rs src/a.rs\n";
    assert_eq!(first(said).as_deref(), Some("my\\ app/main.rs"));
    let said = "C:\\web\\web-01.d: src\\lib.rs\r\n";
    assert_eq!(first(said).as_deref(), Some("src\\lib.rs"));
    assert_eq!(first("/web/web-01.d:\n"), None);
    assert_eq!(first(""), None);
}

/// With Cargo itself: what is left builds again, and nothing is built twice.
#[test]
#[ignore = "runs Cargo: takes a while"]
fn cargo_goes_on_from_what_is_left() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    fs::create_dir_all(root.join("src")).unwrap();
    let version = |version: &str| {
        let manifest =
            format!("[package]\nname = \"web\"\nversion = \"{version}\"\nedition = \"2021\"\n");
        fs::write(root.join("Cargo.toml"), manifest).unwrap();
    };
    let main = |word: &str| {
        let text = format!("fn main() {{ println!(\"{word}\"); }}\n#[test] fn t() {{}}\n");
        fs::write(root.join("src/main.rs"), text).unwrap();
    };
    let cargo = |args: &[&str]| {
        let mut command = crate::osproc::command("cargo");
        command
            .args(args)
            .current_dir(root)
            .env_remove("CARGO_TARGET_DIR");
        let out = command.output().unwrap();
        let said = String::from_utf8_lossy(&out.stderr).into_owned();
        assert!(out.status.success(), "{said}");
        (
            String::from_utf8_lossy(&out.stdout).trim().to_string(),
            said,
        )
    };
    let older = |dir: &Path| {
        let mut left = vec![dir.to_path_buf()];
        while let Some(dir) = left.pop() {
            for path in entries(&dir) {
                match is_real_dir(&path) {
                    true => left.push(path),
                    false => aged(&path, 100),
                }
            }
        }
    };
    version("0.1.0");
    main("one");
    cargo(&["build"]);
    cargo(&["test", "--no-run"]);
    older(&root.join("target"));
    version("0.2.0");
    main("two");
    cargo(&["build"]);
    main("three");
    cargo(&["build"]);
    let target_dir = root.join("target");
    let debug = target_dir.join("debug");
    let before = entries(&debug.join("deps")).len();
    let (freed, problem) = trim(&target_dir, DAY);
    assert_eq!(problem, None);
    assert!(freed > 0 && entries(&debug.join("deps")).len() < before);
    let (said, how) = cargo(&["run"]);
    assert_eq!(said, "three");
    assert!(!how.contains("Compiling"), "{how}");
    cargo(&["test"]);
    main("four");
    assert_eq!(cargo(&["run"]).0, "four");
    version("0.1.0");
    main("one");
    assert_eq!(cargo(&["run"]).0, "one");
}
