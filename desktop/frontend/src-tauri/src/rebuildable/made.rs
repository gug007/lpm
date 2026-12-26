//! The folders each tool makes again, by the file of the project they are beside,
//! or by the mark the tool left in them.
use crate::copy_space::freeable_dir;
use crate::releases;
use std::path::Path;

const GRADLE: &[&str] = &[
    "build.gradle",
    "build.gradle.kts",
    "settings.gradle",
    "settings.gradle.kts",
];
const DART: &[&str] = &["pubspec.yaml"];
/// What a tool writes at the start of the CACHEDIR.TAG in a cache (bford.info/cachedir).
const TAG: &[u8] = b"Signature: 8a477f597d28d172789f06886806bc55";

pub(super) fn is_build(dir: &Path, name: &str) -> bool {
    let Some(at) = dir.parent() else {
        return false;
    };
    let beside = |files: &[&str]| files.iter().any(|file| at.join(file).is_file());
    let is_made = match name {
        "build" => beside(GRADLE) || beside(DART),
        ".gradle" => beside(GRADLE),
        ".dart_tool" => beside(DART),
        ".build" => beside(&["Package.swift"]),
        "bin" | "obj" => holds_file(at, &["csproj", "fsproj", "vbproj"]),
        "Library" | "Temp" => is_closed_unity(at),
        "DerivedData" => releases::looks_like_xcode(dir),
        _ => freeable_dir(dir, name),
    };
    is_made || made_by(dir).is_some() || is_tagged(dir)
}

/// Only a folder with one of these in it can be a build by its tool's own word.
pub(crate) const MARKS: &[&str] = &[".rustc_info.json", "ModuleCache.noindex"];

/// The tool that says it builds in `dir`: agents often give that folder a name of
/// their own. None for one with a finished app in it, which stays as it is.
pub(crate) fn made_by(dir: &Path) -> Option<&'static str> {
    let cargo = || dir.join(".rustc_info.json").is_file() && dir.join("CACHEDIR.TAG").is_file();
    let xcode = || releases::looks_like_xcode(dir) && dir.join("Build").is_dir();
    let tool = match () {
        _ if cargo() => "Cargo",
        _ if xcode() => "Xcode",
        _ => return None,
    };
    releases::kept_in(dir).is_empty().then_some(tool)
}

/// Whether `dir` directly holds a file with one of these endings.
pub(crate) fn holds_file(dir: &Path, endings: &[&str]) -> bool {
    let read = std::fs::read_dir(dir).into_iter().flatten().flatten();
    read.map(|entry| entry.path()).any(|path| {
        let ending = path.extension().and_then(|ending| ending.to_str());
        ending.is_some_and(|ending| endings.contains(&ending)) && path.is_file()
    })
}

/// Unity keeps a file there for as long as the project is open in it.
fn is_closed_unity(at: &Path) -> bool {
    at.join("ProjectSettings/ProjectVersion.txt").is_file()
        && at.join("Assets").is_dir()
        && !at.join("Temp/UnityLockfile").exists()
}

/// A cache by its tool's own word, in a repository: there, Git says whether it
/// ignores all of it (`locate`). Tools that make Python environments leave the
/// mark in them, too, and nothing brings those back.
fn is_tagged(dir: &Path) -> bool {
    use std::io::Read;
    let Ok(tag) = std::fs::File::open(dir.join("CACHEDIR.TAG")) else {
        return false;
    };
    let mut start = Vec::new();
    let is_read = tag.take(TAG.len() as u64).read_to_end(&mut start).is_ok();
    is_read
        && start == TAG
        && !dir.join("pyvenv.cfg").exists()
        && dir.ancestors().skip(1).any(|up| up.join(".git").exists())
        && releases::kept_in(dir).is_empty()
}
