use super::*;
use std::io::Write;

/// One file after another, as the rest of lpm goes through folders.
fn plainly(dir: &Path, skip: &[PathBuf]) -> Measured {
    let mut tally = Tally::default();
    let mut waiting = vec![dir.to_path_buf()];
    while let Some(dir) = waiting.pop() {
        for entry in std::fs::read_dir(dir).into_iter().flatten().flatten() {
            let path = entry.path();
            let Ok(meta) = entry.metadata() else { continue };
            if skip.iter().any(|skip| path.starts_with(skip)) {
                continue;
            }
            if meta.is_dir() {
                waiting.push(path);
            } else if meta.is_file() {
                tally.count(File {
                    bytes: data_bytes(&path, &meta),
                    modified: meta.modified().ok(),
                    links: links(&path, &meta),
                });
            }
        }
    }
    tally.sum()
}

// Flushed, as in `diskusage`: APFS gives data its blocks only then.
fn write(path: &Path, bytes: usize) {
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    let mut file = std::fs::File::create(path).unwrap();
    file.write_all(&vec![7u8; bytes]).unwrap();
    file.sync_all().unwrap();
}

const BIG: usize = 2 * 1024 * 1024;

#[test]
fn a_file_linked_twice_in_the_folder_counts_once() {
    let dir = tempfile::tempdir().unwrap();
    let (app, dep) = (
        dir.path().join("release/app"),
        dir.path().join("release/deps/app-1a"),
    );
    write(&app, BIG);
    let alone = measure(dir.path(), &[]).bytes;
    assert!(alone >= BIG as u64);
    std::fs::create_dir_all(dep.parent().unwrap()).unwrap();
    std::fs::hard_link(&app, &dep).unwrap();
    assert_eq!(measure(dir.path(), &[]).bytes, alone);
}

#[test]
fn a_file_linked_from_elsewhere_stays_on_the_disk() {
    let dir = tempfile::tempdir().unwrap();
    let inside = dir.path().join("target/app");
    write(&inside, BIG);
    std::fs::hard_link(&inside, dir.path().join("elsewhere")).unwrap();
    assert_eq!(measure(&dir.path().join("target"), &[]).bytes, 0);
}

#[test]
fn what_is_skipped_is_not_in_the_folder() {
    let dir = tempfile::tempdir().unwrap();
    let at = |name: &str| dir.path().join(name);
    write(&at("release/app"), BIG);
    write(&at("release/notes"), 64 * 1024);
    write(&at("bundle/dmg/App.dmg"), BIG);
    std::fs::hard_link(at("release/app"), at("bundle/app")).unwrap();
    let left = measure(dir.path(), &[at("bundle"), at("release/notes")]);
    assert_eq!(left.bytes, 0, "the app is still in the bundle");
    let notes = measure(dir.path(), &[at("bundle"), at("release/app")]).bytes;
    assert!((64 * 1024..BIG as u64).contains(&notes), "{notes}");
    let all = [dir.path().to_path_buf()];
    assert_eq!(measure(dir.path(), &all), Measured::default());
}

#[test]
fn nothing_there_is_empty() {
    let dir = tempfile::tempdir().unwrap();
    assert_eq!(measure(dir.path(), &[]), Measured::default());
    let gone = dir.path().join("gone");
    assert_eq!(measure(&gone, &[]), Measured::default());
}

#[cfg(unix)]
#[test]
fn many_workers_find_what_one_does() {
    use std::os::unix::fs::{symlink, PermissionsExt};
    let dir = tempfile::tempdir().unwrap();
    let at = |name: &str| dir.path().join(name);
    for i in 0..60 {
        write(&at(&format!("d{}/e{i}/f{i}", i % 7)), i * 1000);
        write(&at(&format!("d{}/ünïcode {i}", i % 5)), 10);
    }
    let old = std::fs::File::options()
        .write(true)
        .open(at("d0/e0/f0"))
        .unwrap();
    old.set_modified(SystemTime::UNIX_EPOCH + std::time::Duration::from_millis(1_500))
        .unwrap();
    std::fs::hard_link(at("d1/e1/f1"), at("d2/linked")).unwrap();
    std::fs::hard_link(at("d3/e3/f3"), at("d4/linked")).unwrap();
    std::fs::hard_link(at("d3/e3/f3"), at("linked again")).unwrap();
    symlink(at("d5"), at("d6/link to a folder")).unwrap();
    symlink(at("d5/e5/f5"), at("d6/link to a file")).unwrap();
    std::fs::create_dir(at("empty")).unwrap();
    #[cfg(target_os = "macos")]
    for (from, to) in [("d1/e8/f8", "d2/clone"), ("d3/e59/f59", "d5/clone")] {
        let cloned = std::process::Command::new("/bin/cp")
            .arg("-c")
            .args([at(from), at(to)])
            .status()
            .unwrap();
        assert!(cloned.success());
    }
    write(&at("locked/secret"), 5000);
    let lock = |mode| {
        let mode = std::fs::Permissions::from_mode(mode);
        std::fs::set_permissions(at("locked"), mode).unwrap();
    };
    lock(0o000);
    let skips = [
        vec![],
        vec![at("d1")],
        vec![at("d4/linked"), at("d5/e5")],
        vec![at("d2/clone"), at("not there")],
    ];
    let compared: Vec<_> = skips
        .iter()
        .map(|skip| (measure(dir.path(), skip), plainly(dir.path(), skip)))
        .collect();
    let gentle = gently(|| measure(dir.path(), &[]));
    lock(0o755);
    assert_eq!(gentle, compared[0].1);
    for ((quick, plain), skip) in compared.iter().zip(&skips) {
        assert_eq!(quick, plain, "without {skip:?}");
        assert!(plain.bytes > 0 && plain.newest.is_some());
    }
}

/// The time of the newest file is kept to the nanosecond, before 1970 too.
#[cfg(target_os = "macos")]
#[test]
fn a_bulk_reading_has_the_same_times_and_sizes() {
    let dir = tempfile::tempdir().unwrap();
    let name = |i: u64| format!("a file with a long name so one call isn't enough {i}");
    for i in 0..1500u64 {
        std::fs::write(dir.path().join(name(i)), [1u8; 100]).unwrap();
    }
    let first = std::fs::File::options()
        .write(true)
        .open(dir.path().join(name(0)))
        .unwrap();
    first
        .set_modified(SystemTime::UNIX_EPOCH - std::time::Duration::from_millis(2_250))
        .unwrap();
    first.sync_all().unwrap();
    let Some(quick) = bulk::Reader::default().list(dir.path(), &[]) else {
        return;
    };
    let plain = one_by_one(dir.path(), &[]);
    let all = |found: &Listing| {
        let mut all: Vec<_> = found.files.iter().map(|f| (f.modified, f.bytes)).collect();
        all.sort();
        all
    };
    assert_eq!(quick.files.len(), 1500);
    assert_eq!(all(&quick), all(&plain));
}

/// `FOLDER=/a/project/target cargo test folder_from_outside -- --ignored --nocapture`
#[test]
#[ignore = "reads a folder of yours"]
fn a_folder_from_outside_measures_the_same() {
    let Some(folder) = std::env::var_os("FOLDER").map(PathBuf::from) else {
        return;
    };
    let timed = |what: &str, look: &dyn Fn() -> Measured| {
        let start = std::time::Instant::now();
        let found = look();
        println!("{what}: {:?} in {:.2?}", found, start.elapsed());
        found
    };
    let quick = || measure(&folder, &[]);
    let plain = || plainly(&folder, &[]);
    if std::env::var_os("PLAIN_FIRST").is_some() {
        timed("one by one", &plain);
    }
    let first = timed("measure", &quick);
    let reference = timed("one by one", &plain);
    timed("measure", &quick);
    timed("one by one", &plain);
    assert_eq!(first, reference);
}
