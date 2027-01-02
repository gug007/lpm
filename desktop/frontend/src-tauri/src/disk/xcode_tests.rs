use super::*;
use std::io::Write;

const A: &str = "Shop-abcdefghijklmnopqrstuvwxyzab";
const B: &str = "Shop-zzcdefghijklmnopqrstuvwxyzab";

// Flushed, as in `diskusage`: APFS gives data its blocks only then.
fn write(path: PathBuf) {
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    let mut file = std::fs::File::create(path).unwrap();
    file.write_all(&vec![b'x'; 64 * 1024]).unwrap();
    file.sync_all().unwrap();
}

fn said(base: &Path) -> Vec<(String, String, usize)> {
    let all = all_in(base);
    all.iter()
        .map(|b| (b.id.clone(), b.title(), b.parts.len()))
        .collect()
}

#[test]
fn each_app_has_a_line_and_what_they_share_one_more() {
    let dir = tempfile::tempdir().unwrap();
    let base = dir.path();
    let notes = "Notes-app-abcdefghijklmnopqrstuvwxyzab";
    for file in [
        &format!("{notes}/Build/x"),
        "mine/Build/x",
        "ModuleCache.noindex/x",
        "SDKStatCaches.noindex/x",
        "SDKExplicitPrecompiledModules/x",
        ".DS_Store",
    ] {
        write(base.join(file));
    }
    assert_eq!(
        said(base),
        [
            (format!("xcode/{notes}"), "Xcode · Notes-app".into(), 1),
            ("xcode/mine".into(), "Xcode · mine".into(), 1),
            ("xcode/shared".into(), "Xcode".into(), 4),
        ]
    );
}

#[test]
fn two_copies_of_an_app_are_told_apart() {
    let dir = tempfile::tempdir().unwrap();
    for app in [A, B] {
        write(dir.path().join(app).join("Build/x"));
    }
    let titles: Vec<String> = said(dir.path()).into_iter().map(|b| b.1).collect();
    assert_eq!(titles, [format!("Xcode · {A}"), format!("Xcode · {B}")]);
}

#[test]
fn only_letters_as_xcode_writes_them_are_taken_off_the_name() {
    assert_eq!(app_name(A), "Shop");
    for name in ["Shop", "my-shop", "Shop-ABCDEFGHIJKLMNOPQRSTUVWXYZAB"] {
        assert_eq!(app_name(name), name);
    }
}

#[test]
fn finds_the_open_files_of_the_folder_and_no_other() {
    let base = Path::new("/me/DerivedData");
    let said = "p12\nfcwd\nn/\nf3\nn/me/DerivedData/Shop-a/Index.noindex/data.mdb\n\
                f4\nn/me/DerivedData-old/x\nf5\nn->0xabc\n";
    let found = files_in(base, said);
    assert_eq!(
        found,
        [PathBuf::from(
            "/me/DerivedData/Shop-a/Index.noindex/data.mdb"
        )]
    );
}

#[cfg(target_os = "macos")]
#[test]
fn a_file_someone_has_open_is_seen() {
    let dir = tempfile::tempdir().unwrap();
    let base = dunce::canonicalize(dir.path()).unwrap();
    write(base.join("Shop/data"));
    assert!(open_in(&base).unwrap().is_empty());
    let mut reads = osproc::command("tail");
    let mut reads = reads.arg("-f").arg(base.join("Shop/data"));
    reads = reads.stdout(std::process::Stdio::null());
    let mut reads = reads.spawn().unwrap();
    let seen = (0..50).any(|_| {
        std::thread::sleep(Duration::from_millis(50));
        !open_in(&base).unwrap().is_empty()
    });
    reads.kill().unwrap();
    reads.wait().unwrap();
    assert!(seen);
}

#[test]
fn cleaning_one_app_leaves_the_others() {
    let dir = tempfile::tempdir().unwrap();
    let base = dir.path();
    for file in [
        &format!("{A}/Build/x"),
        &format!("{B}/Build/x"),
        "M.noindex/x",
    ] {
        write(base.join(file));
    }
    let build = all_in(base)
        .into_iter()
        .find(|b| b.id.ends_with(A))
        .unwrap();
    assert!(build.bytes() >= 64 * 1024 && !build.is_old());
    build.remove().unwrap();
    assert!(!base.join(A).exists() && base.join(B).exists());
    assert!(base.join("M.noindex/x").exists());
}
