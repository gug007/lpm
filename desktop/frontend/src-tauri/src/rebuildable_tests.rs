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

/// Sets the time of a file back.
pub(crate) fn aged(at: &Path, ago: Duration) {
    let file = std::fs::File::options().write(true).open(at).unwrap();
    file.set_modified(SystemTime::now() - ago).unwrap();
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
fn knows_the_folders_of_dart_dotnet_and_unity() {
    let dir = tempfile::tempdir().unwrap();
    for file in [
        "phone/pubspec.yaml",
        "phone/.dart_tool/package_config.json",
        "phone/build/app/x",
        "net/api/Api.csproj",
        "net/api/bin/Debug/api.dll",
        "net/api/obj/project.assets.json",
        "game/ProjectSettings/ProjectVersion.txt",
        "game/Assets/Player.cs",
        "game/Library/ArtifactDB",
        "game/Library/PackageCache/a/bin/x",
        "game/Temp/x",
    ] {
        write(dir.path(), file);
    }
    let known = || found(dir.path(), &[]).into_iter().map(|(path, _)| path);
    let others = [
        "net/api/bin",
        "net/api/obj",
        "phone/.dart_tool",
        "phone/build",
    ];
    let closed = ["game/Library", "game/Temp"];
    assert!(known().eq([&closed[..], &others].concat()));
    write(dir.path(), "game/Temp/UnityLockfile");
    assert!(known().eq(others), "it's open in Unity");
}

#[test]
fn takes_a_cache_by_its_own_word_where_git_ignores_it() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    let tag = |folder: &str, says: &str| {
        write(root, &format!("{folder}/data"));
        std::fs::write(root.join(folder).join("CACHEDIR.TAG"), says).unwrap();
    };
    let real = "Signature: 8a477f597d28d172789f06886806bc55\n# made by a tool";
    for folder in ["a-cache", "seen", "env", ".venv"] {
        tag(folder, real);
    }
    tag("odd", "Signature: something else");
    write(root, "env/pyvenv.cfg");
    write(root, ".venv/pyvenv.cfg");
    assert_eq!(found(root, &[]), [], "Git can't be asked");

    git(root, &["init", "-q"]);
    let ignored = "a-cache\nodd\nenv\n.venv\n";
    std::fs::write(root.join(".gitignore"), ignored).unwrap();
    assert_eq!(found(root, &[]), [build("a-cache")]);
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
        ".dart_tool/x",
        "bin/deploy.sh",
        "obj/model.obj",
        "Library/book.txt",
        "Pods/x",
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

#[test]
fn each_folder_has_a_time_of_its_own_and_a_copied_one_counts_as_new() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    for file in ["a/Cargo.toml", "a/target/x", "b/Cargo.toml", "b/target/x"] {
        write(root, file);
    }
    let day = Duration::from_secs(24 * 60 * 60);
    let soon = SystemTime::now() + day;
    let set = |rel: &str, at: SystemTime| {
        let file = std::fs::File::options().write(true).open(root.join(rel));
        file.unwrap().set_modified(at).unwrap();
    };
    set("a/target/x", soon);
    set("b/target/x", SystemTime::now() - 40 * day);
    let folders = find(root, &[]).folders;
    let used = |path: &str| {
        let folder = folders.iter().find(|f| f.path == Path::new(path)).unwrap();
        folder.used_at.unwrap()
    };
    assert!(used("a/target") > SystemTime::now() + day / 2);
    assert!(used("b/target").elapsed().unwrap() < Duration::from_secs(60));
    assert_eq!(last_change(&root.join("a/target")), Some(used("a/target")));
}
