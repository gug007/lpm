use super::*;
use std::time::Duration;

pub(crate) fn write(root: &Path, rel: &str) {
    use std::io::Write;
    let path = root.join(rel);
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    let mut file = std::fs::File::create(path).unwrap();
    file.write_all(&[b'x'; 16 * 1024]).unwrap();
    file.sync_all().unwrap();
}

fn found(root: &Path, others: &[PathBuf]) -> Vec<(String, Kind)> {
    let mut out: Vec<(String, Kind)> = find(root, others)
        .folders
        .into_iter()
        .map(|f| (f.path.to_string_lossy().replace('\\', "/"), f.kind))
        .collect();
    out.sort_by(|a, b| a.0.cmp(&b.0));
    out
}

fn git(root: &Path, args: &[&str]) {
    crate::git::git_out(&root.to_string_lossy(), args).unwrap();
}

fn build(path: &str) -> (String, Kind) {
    (path.into(), Kind::Build)
}

fn packages(path: &str) -> (String, Kind) {
    (path.into(), Kind::Packages)
}

#[test]
fn finds_what_a_build_or_an_install_makes_again() {
    let dir = tempfile::tempdir().unwrap();
    for file in [
        "package.json",
        "node_modules/a/index.js",
        "node_modules/a/node_modules/b/index.js",
        "web/.next/server/x",
        "core/Cargo.toml",
        "core/target/debug/bin",
        "android/settings.gradle.kts",
        "android/.gradle/9.0/x",
        "android/app/build.gradle",
        "android/app/build/outputs/x",
        "kit/Package.swift",
        "kit/.build/debug/x",
        "ios/DerivedData/ModuleCache.noindex/x",
    ] {
        write(dir.path(), file);
    }
    assert_eq!(
        found(dir.path(), &[]),
        vec![
            build("android/.gradle"),
            build("android/app/build"),
            build("core/target"),
            build("ios/DerivedData"),
            build("kit/.build"),
            packages("node_modules"),
            build("web/.next"),
        ]
    );
}

#[test]
fn leaves_folders_only_named_like_one() {
    let dir = tempfile::tempdir().unwrap();
    for file in [
        "build/notes.md",
        "dist/site.html",
        "out/report.pdf",
        "target/list.csv",
        "node_modules/mine.js",
        ".venv/lib/x.py",
        ".build/x",
        ".gradle/x",
        "DerivedData/x",
        ".env",
        "tool/.venv/lib/python3.13/site-packages/numpy/__pycache__/a.pyc",
        "vendor/gems/x/build.gradle",
        "vendor/gems/x/build/a.jar",
    ] {
        write(dir.path(), file);
    }
    assert_eq!(found(dir.path(), &[]), vec![]);
}

#[test]
fn leaves_a_folder_holding_something_git_knows_or_would_add() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    git(root, &["init", "-q"]);
    std::fs::write(root.join(".gitignore"), "target/\nnode_modules/\n").unwrap();
    for file in [
        "a/Cargo.toml",
        "a/target/debug/bin",
        "b/Cargo.toml",
        "b/target/kept.txt",
        "package.json",
        "node_modules/a.js",
        "c/build.gradle",
        "c/build/not-ignored",
    ] {
        write(root, file);
    }
    git(root, &["add", "-f", "b/target/kept.txt"]);
    assert_eq!(
        found(root, &[]),
        vec![build("a/target"), packages("node_modules")]
    );
}

#[test]
fn a_folder_with_a_name_git_reads_as_a_pattern_is_asked_about_as_it_is() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    git(root, &["init", "-q"]);
    std::fs::write(root.join(".gitignore"), "target/\n").unwrap();
    write(root, "app/[id]/Cargo.toml");
    write(root, "app/[id]/target/kept.txt");
    git(root, &["add", "-f", "app/[id]/target/kept.txt"]);
    assert_eq!(found(root, &[]), vec![]);
}

#[test]
fn leaves_the_projects_inside_to_themselves() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    for file in [
        "package.json",
        "node_modules/a.js",
        "apps/web/package.json",
        "apps/web/node_modules/a.js",
        "apps/api/.git/HEAD",
        "apps/api/package.json",
        "apps/api/node_modules/a.js",
        "core/Cargo.toml",
        "core/target/copy/src/main.rs",
    ] {
        write(root, file);
    }
    let others = ["apps/web", "apps/api", "core/target/copy"].map(|other| root.join(other));
    assert_eq!(found(root, &others), vec![packages("node_modules")]);
}

#[test]
fn never_looks_where_git_keeps_its_data() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    git(root, &["init", "-q"]);
    write(root, ".git/refs/heads/Cargo.toml");
    write(root, ".git/refs/heads/target/ci");
    assert_eq!(found(root, &[]), vec![]);
}

#[test]
fn last_used_follows_the_files_and_the_builds() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    write(root, "Cargo.toml");
    write(root, "target/debug/bin");
    let day = Duration::from_secs(24 * 60 * 60);
    let set = |rel: &str, at: SystemTime| {
        let file = std::fs::File::options().write(true).open(root.join(rel));
        file.unwrap().set_modified(at).unwrap();
    };
    let soon = SystemTime::now() + day;
    set("target/debug/bin", soon);
    let at = find(root, &[]).used_at.unwrap();
    assert!(at.duration_since(soon).unwrap_or_default() < Duration::from_secs(1));

    set("target/debug/bin", SystemTime::now() - 40 * day);
    set("Cargo.toml", SystemTime::now() - 40 * day);
    // Put here just now, whatever time the file carries from where it came.
    assert!(find(root, &[]).used_at.unwrap().elapsed().unwrap() < Duration::from_secs(60));
}
