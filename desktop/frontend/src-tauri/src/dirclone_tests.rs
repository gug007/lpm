use super::*;
use std::fs;

fn write(root: &Path, rel: &str) {
    let path = root.join(rel);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, rel).unwrap();
}

/// Every path under `root`, with what tells a faithful copy from another.
fn listing(root: &Path) -> Vec<(String, u32, String)> {
    let mut found = Vec::new();
    let mut stack = vec![root.to_path_buf()];
    while let Some(dir) = stack.pop() {
        for entry in fs::read_dir(dir).unwrap().flatten() {
            let (path, meta) = (entry.path(), entry.metadata().unwrap());
            let holds = if meta.is_symlink() {
                fs::read_link(&path).unwrap().display().to_string()
            } else if meta.is_dir() {
                stack.push(path.clone());
                String::new()
            } else {
                fs::read_to_string(&path).unwrap()
            };
            let rel = path.strip_prefix(root).unwrap().display().to_string();
            found.push((rel, meta.mode(), holds));
        }
    }
    found.sort();
    found
}

fn copied(make: impl FnOnce(&Path)) -> (tempfile::TempDir, PathBuf, PathBuf) {
    let tmp = tempfile::tempdir().unwrap();
    let (from, to) = (tmp.path().join("node_modules"), tmp.path().join("copy"));
    fs::create_dir(&from).unwrap();
    make(&from);
    copy(&from, &to).unwrap();
    (tmp, from, to)
}

#[test]
fn a_folder_of_many_pieces_is_copied_as_it_is() {
    let (_tmp, from, to) = copied(|root| {
        for package in 0..30 {
            for file in 0..100 {
                write(root, &format!("p{package}/lib/{file}.js"));
            }
        }
        write(root, "bin/run");
        fs::set_permissions(root.join("bin/run"), PermissionsExt::from_mode(0o755)).unwrap();
        std::os::unix::fs::symlink("../bin/run", root.join("p0/run")).unwrap();
        std::os::unix::fs::symlink("nowhere", root.join("dangling")).unwrap();
    });
    assert!(!survey(&from, from.metadata().unwrap().dev()).is_one_piece(OsStr::new("x")));
    assert_eq!(listing(&from), listing(&to));

    fs::write(to.join("p0/lib/0.js"), "changed").unwrap();
    assert_eq!(
        fs::read_to_string(from.join("p0/lib/0.js")).unwrap(),
        "p0/lib/0.js"
    );
}

#[test]
fn only_a_repository_or_a_folder_of_files_goes_whole_when_large() {
    let folder = |entries, files| Folder {
        entries,
        files,
        ..Folder::default()
    };
    let (git, other) = (OsStr::new(".git"), OsStr::new("lib"));
    assert!(folder(PIECE, 0).is_one_piece(other));
    assert!(!folder(PIECE + 1, 0).is_one_piece(other));
    assert!(folder(PIECE + 1, MOSTLY_FILES + 1).is_one_piece(other));
    assert!(folder(PIECE + 1, 0).is_one_piece(git));
    assert!(!folder(LARGE_PIECE + 1, LARGE_PIECE).is_one_piece(git));
    let split = Folder {
        split: true,
        ..folder(1, 0)
    };
    assert!(!split.is_one_piece(git));
}

#[test]
fn a_test_cache_among_the_packages_stays_behind() {
    let (_tmp, _from, to) = copied(|root| {
        write(root, ".vitest-cache/a");
        write(root, "pkg/.vitest-cache/theirs");
        write(root, "pkg/index.js");
    });
    assert!(!to.join(".vitest-cache").exists());
    assert!(to.join("pkg/.vitest-cache/theirs").exists());
    assert!(to.join("pkg/index.js").exists());
}

#[test]
fn a_socket_stays_behind_at_any_depth() {
    let (_tmp, from, to) = copied(|root| {
        write(root, "run/keep");
        drop(std::os::unix::net::UnixListener::bind(root.join("run/s")).unwrap());
    });
    assert!(from.join("run/s").symlink_metadata().is_ok());
    assert!(to.join("run/keep").exists());
    assert!(to.join("run/s").symlink_metadata().is_err());
}

#[test]
fn a_link_is_copied_as_a_link() {
    let tmp = tempfile::tempdir().unwrap();
    write(tmp.path(), "real/file");
    let (link, to) = (tmp.path().join("link"), tmp.path().join("copy"));
    std::os::unix::fs::symlink("real", &link).unwrap();
    copy(&link, &to).unwrap();
    assert_eq!(fs::read_link(&to).unwrap(), Path::new("real"));
}

#[test]
fn what_is_gone_is_left_out_and_what_is_there_is_kept() {
    let tmp = tempfile::tempdir().unwrap();
    write(tmp.path(), "from/file");
    write(tmp.path(), "to/mine");
    let at = |rel: &str| tmp.path().join(rel);
    assert_eq!(copy(&at("deleted"), &at("nothing")), Ok(()));
    assert!(copy(&at("from"), &at("to")).is_err());
    assert_eq!(listing(&at("to")).len(), 1);
}

#[test]
fn a_split_folder_keeps_its_attributes_and_mode() {
    let set = |path: &Path| {
        let ok = std::process::Command::new("/usr/bin/xattr")
            .args(["-w", "cx.lpm.test", "kept"])
            .arg(path)
            .status()
            .unwrap();
        assert!(ok.success());
    };
    let (_tmp, _from, to) = copied(|root| {
        write(root, ".vitest-cache/a");
        write(root, "pkg/index.js");
        set(root);
        fs::set_permissions(root, PermissionsExt::from_mode(0o500)).unwrap();
    });
    let read = std::process::Command::new("/usr/bin/xattr")
        .args(["-p", "cx.lpm.test"])
        .arg(&to)
        .output()
        .unwrap();
    assert_eq!(String::from_utf8_lossy(&read.stdout).trim(), "kept");
    assert_eq!(to.metadata().unwrap().mode() & 0o777, 0o500);
    for dir in [&_from, &to] {
        fs::set_permissions(dir, PermissionsExt::from_mode(0o700)).unwrap();
    }
}
