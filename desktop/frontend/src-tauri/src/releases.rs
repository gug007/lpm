//! The finished apps a build leaves among its files: Android releases with what
//! makes their crash reports readable, Tauri's installers, and Xcode archives. A
//! build from newer code doesn't make them again, so wherever lpm deletes build
//! files, these stay, and their size isn't part of what it says that frees.
use std::ffi::OsStr;
use std::path::{Path, PathBuf};

/// Where the Android build puts what it's asked for, under `build/outputs`.
const ANDROID: &[&str] = &["apk", "bundle", "mapping", "native-debug-symbols"];
const APPS: &[&str] = &[
    "aab",
    "apk",
    "app",
    "appimage",
    "deb",
    "dmg",
    "exe",
    "ipa",
    "msi",
    "pkg",
    "rpm",
    "xcarchive",
];
/// Xcode archives sit near the top; its own folders below hold thousands.
const XCODE_DEPTH: usize = 4;

/// The finished releases in the build folder `dir`, as files, or as folders that
/// stay whole.
pub(crate) fn kept_in(dir: &Path) -> Vec<PathBuf> {
    let mut kept = Vec::new();
    for made in ANDROID {
        android(&dir.join("outputs").join(made), true, &mut kept);
    }
    installers(dir, &mut kept);
    if looks_like_xcode(dir) {
        archives(dir, XCODE_DEPTH, &mut kept);
    }
    kept
}

/// How many apps are in what [`kept_in`] found, for "Kept 2 finished app builds".
pub(crate) fn apps_in(kept: &[PathBuf]) -> usize {
    let is_app = |path: &Path| {
        let ending = path.extension().and_then(OsStr::to_str).unwrap_or("");
        APPS.contains(&ending.to_ascii_lowercase().as_str())
    };
    let of = |path: &PathBuf| match is_app(path) {
        true => 1,
        // `bundle/dmg/App.dmg`
        false => entries(path)
            .iter()
            .flat_map(|by_kind| entries(by_kind))
            .filter(|path| is_app(path))
            .count(),
    };
    kept.iter().map(of).sum()
}

/// Remove `dir`, or everything in it around what is `kept`.
pub(crate) fn remove_around(
    dir: &Path,
    kept: &[PathBuf],
    remove: &dyn Fn(&Path) -> Result<(), String>,
) -> Result<(), String> {
    if !kept.iter().any(|kept| kept.starts_with(dir)) {
        return remove(dir);
    }
    for path in entries(dir) {
        if kept.contains(&path) {
            continue;
        }
        if is_real_dir(&path) {
            remove_around(&path, kept, remove)?;
        } else {
            remove(&path)?;
        }
    }
    Ok(())
}

/// Delete what is in the build folder `dir`, but not a finished release.
pub(crate) fn clear(dir: &Path) -> Result<(), String> {
    remove_around(dir, &kept_in(dir), &delete)
}

/// Delete a file or a folder for good.
pub(crate) fn delete(path: &Path) -> Result<(), String> {
    if is_real_dir(path) {
        return crate::config::remove_folder(path);
    }
    match std::fs::remove_file(path) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
            Err(format!("{}: {e}", path.display()))
        }
        _ => Ok(()),
    }
}

/// Every file but those of a debug or test build: a release can have any name.
/// What it's for is the name of the folder it's in, or its own with none.
fn android(dir: &Path, top: bool, kept: &mut Vec<PathBuf>) {
    for path in entries(dir) {
        let is_dir = is_real_dir(&path);
        let name = path.file_stem().and_then(OsStr::to_str).unwrap_or("");
        if (is_dir || top) && is_for_testing(name) {
            continue;
        }
        if is_dir {
            android(&path, false, kept);
        } else {
            kept.push(path);
        }
    }
}

/// `debug`, `freeDebug`, `androidTest`, `app-debug`, but not a `latest`.
fn is_for_testing(name: &str) -> bool {
    let last = name.rsplit(['-', '_']).next().unwrap_or(name);
    ["debug", "androidTest", "unitTest"]
        .iter()
        .any(|kind| last == *kind || name.split('-').any(|part| part == *kind))
        || ["Debug", "AndroidTest", "UnitTest"]
            .iter()
            .any(|kind| last.ends_with(kind))
}

/// Tauri's `target/release/bundle`, or `target/<platform>/release/bundle`.
fn installers(dir: &Path, kept: &mut Vec<PathBuf>) {
    for profile in entries(dir) {
        // `outputs/bundle` is Android's.
        let name = profile.file_name().and_then(OsStr::to_str);
        if matches!(name, Some("debug" | "outputs")) || !is_real_dir(&profile) {
            continue;
        }
        let deeper = profile.join("release");
        for bundle in [profile.join("bundle"), deeper.join("bundle")] {
            if is_real_dir(&bundle) && apps_in(std::slice::from_ref(&bundle)) > 0 {
                kept.push(bundle);
            }
        }
    }
}

/// Whether Xcode builds in `dir`, whatever it's called.
pub(crate) fn looks_like_xcode(dir: &Path) -> bool {
    dir.join("ModuleCache.noindex").is_dir()
}

fn archives(dir: &Path, depth: usize, kept: &mut Vec<PathBuf>) {
    for path in entries(dir) {
        let ending = path.extension().and_then(OsStr::to_str);
        if matches!(ending, Some("ipa" | "xcarchive")) {
            kept.push(path);
        } else if depth > 1 && ending != Some("noindex") && is_real_dir(&path) {
            archives(&path, depth - 1, kept);
        }
    }
}

fn entries(dir: &Path) -> Vec<PathBuf> {
    // A folder that is a link leads out of the build folder.
    if !is_real_dir(dir) {
        return Vec::new();
    }
    let read = std::fs::read_dir(dir).into_iter().flatten();
    read.flatten().map(|entry| entry.path()).collect()
}

fn is_real_dir(path: &Path) -> bool {
    std::fs::symlink_metadata(path).is_ok_and(|meta| meta.is_dir())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write(root: &Path, files: &[&str]) {
        for file in files {
            let path = root.join(file);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, "x").unwrap();
        }
    }

    fn left(root: &Path) -> Vec<String> {
        fn go(root: &Path, dir: &Path, out: &mut Vec<String>) {
            for path in entries(dir) {
                match is_real_dir(&path) {
                    true => go(root, &path, out),
                    false => out.push(
                        path.strip_prefix(root)
                            .unwrap()
                            .to_string_lossy()
                            .replace('\\', "/"),
                    ),
                }
            }
        }
        let mut out = Vec::new();
        go(root, root, &mut out);
        out.sort();
        out
    }

    fn cleaned(files: &[&str]) -> (Vec<String>, usize) {
        let dir = tempfile::tempdir().unwrap();
        let build = dir.path().join("build");
        write(&build, files);
        let kept = kept_in(&build);
        remove_around(&build, &kept, &delete).unwrap();
        (left(&build), apps_in(&kept))
    }

    #[test]
    fn an_android_release_stays_with_what_reads_its_crashes() {
        let (left, apps) = cleaned(&[
            "intermediates/classes.dex",
            "outputs/apk/debug/app-debug.apk",
            "outputs/apk/androidTest/debug/app-debug-androidTest.apk",
            "outputs/apk/release/app-release.apk",
            "outputs/bundle/latestRelease/app-latest-release.aab",
            "outputs/bundle/freeDebug/app-free-debug.aab",
            "outputs/mapping/release/mapping.txt",
            "outputs/mapping/freeDebug/mapping.txt",
            "outputs/native-debug-symbols/release/native-debug-symbols.zip",
            "outputs/logs/manifest-merger-release-report.txt",
        ]);
        assert_eq!(
            left,
            [
                "outputs/apk/release/app-release.apk",
                "outputs/bundle/latestRelease/app-latest-release.aab",
                "outputs/mapping/release/mapping.txt",
                "outputs/native-debug-symbols/release/native-debug-symbols.zip",
            ]
        );
        assert_eq!(apps, 2);
    }

    #[test]
    fn a_flavor_keeps_its_release_and_loses_its_debug_build() {
        let (left, apps) = cleaned(&[
            "outputs/apk/free/release/app-free-release.apk",
            "outputs/apk/free/debug/app-free-debug.apk",
            "outputs/apk/paid/staging/app-paid-staging.apk",
        ]);
        assert_eq!(
            left,
            [
                "outputs/apk/free/release/app-free-release.apk",
                "outputs/apk/paid/staging/app-paid-staging.apk",
            ]
        );
        assert_eq!(apps, 2);
    }

    #[test]
    fn installers_stay_and_the_program_they_came_from_goes() {
        let (left, apps) = cleaned(&[
            "debug/app",
            "debug/bundle/dmg/App.dmg",
            "release/app",
            "release/deps/app-1a2b",
            "release/bundle/dmg/App.dmg",
            "x86_64-pc-windows-msvc/release/bundle/nsis/App.exe",
            "x86_64-pc-windows-msvc/release/app.exe",
        ]);
        assert_eq!(
            left,
            [
                "release/bundle/dmg/App.dmg",
                "x86_64-pc-windows-msvc/release/bundle/nsis/App.exe",
            ]
        );
        assert_eq!(apps, 2);
    }

    #[test]
    fn an_xcode_archive_stays() {
        let (left, apps) = cleaned(&[
            "ModuleCache.noindex/a.pcm",
            "Build/Products/Debug/App.app/App",
            "App.xcarchive/Info.plist",
            "export/App.ipa",
        ]);
        assert_eq!(left, ["App.xcarchive/Info.plist", "export/App.ipa"]);
        assert_eq!(apps, 2);
    }

    #[test]
    fn a_folder_without_a_release_goes_whole() {
        let dir = tempfile::tempdir().unwrap();
        let build = dir.path().join("target");
        write(&build, &["debug/app", "release/app", "CACHEDIR.TAG"]);
        let kept = kept_in(&build);
        assert!(kept.is_empty());
        remove_around(&build, &kept, &delete).unwrap();
        assert!(!build.exists());
    }

    #[cfg(unix)]
    #[test]
    fn a_link_out_of_the_folder_is_not_followed() {
        let dir = tempfile::tempdir().unwrap();
        let (build, elsewhere) = (dir.path().join("build"), dir.path().join("mine"));
        write(&elsewhere, &["release/app-release.apk"]);
        write(&build, &["outputs/apk/release/app-release.apk", "x"]);
        std::os::unix::fs::symlink(&elsewhere, build.join("outputs/bundle")).unwrap();
        remove_around(&build, &kept_in(&build), &delete).unwrap();
        assert_eq!(left(&build), ["outputs/apk/release/app-release.apk"]);
        assert!(elsewhere.join("release/app-release.apk").exists());
    }
}
