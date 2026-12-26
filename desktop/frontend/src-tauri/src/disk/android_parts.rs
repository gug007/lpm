//! Parts of Android's tools that nothing here uses: system images no emulator
//! runs, and versions of the NDK no project in lpm names. Google's sdkmanager
//! removes them, so Android Studio knows that they're gone. Its own latest NDK
//! stays, as a build that names none takes one like it.
use super::tools::{output_within, running_programs};
use super::emulators::{self, set, value};
use super::{is_real_dir, last_size, whole_size, Group, Item, Look, Place, SIZES};
use crate::{config, git, osproc, project_size, sys};
use std::cmp::Reverse;
use std::path::{Path, PathBuf};
use std::time::Duration;

pub(super) const PLACE: &str = "android";
const PATIENCE: Duration = Duration::from_secs(5 * 60);
const BY_HAND: &str = "Remove it in Android Studio, in SDK Manager";

struct Part {
    /// As sdkmanager calls it: "ndk;21.9.1234567".
    package: String,
    name: String,
    folder: PathBuf,
}

fn sdk() -> Option<PathBuf> {
    let usual = || {
        let home = dirs::home_dir()?;
        Some(if cfg!(target_os = "macos") {
            home.join("Library/Android/sdk")
        } else if cfg!(windows) {
            dirs::data_local_dir()?.join("Android/Sdk")
        } else {
            home.join("Android/Sdk")
        })
    };
    [set("ANDROID_HOME"), set("ANDROID_SDK_ROOT"), usual()]
        .into_iter()
        .flatten()
        .find(|sdk| is_real_dir(sdk))
}

fn folders_in(folder: &Path) -> Vec<(String, PathBuf)> {
    std::fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| is_real_dir(&entry.path()))
        .filter_map(|entry| Some((entry.file_name().into_string().ok()?, entry.path())))
        .collect()
}

/// `<sdk>/system-images/android-37/google_apis/arm64-v8a` and the like.
fn images(sdk: &Path) -> Vec<Part> {
    let mut images = Vec::new();
    for (api, at) in folders_in(&sdk.join("system-images")) {
        for (kind, at) in folders_in(&at) {
            for (cpu, folder) in folders_in(&at) {
                images.push(Part {
                    package: format!("system-images;{api};{kind};{cpu}"),
                    name: match shown_name(&folder) {
                        Some(name) => format!("{name}, {}", api.replace("android-", "API ")),
                        None => format!("{api} {kind} {cpu}"),
                    },
                    folder,
                });
            }
        }
    }
    images
}

fn shown_name(image: &Path) -> Option<String> {
    let text = std::fs::read_to_string(image.join("package.xml")).ok()?;
    let (_, rest) = text.split_once("<display-name>")?;
    let (name, _) = rest.split_once('<')?;
    Some(name.trim().to_string()).filter(|name| !name.is_empty())
}

/// Each version with the names a project may know it by.
fn ndks(sdk: &Path) -> Vec<(Vec<String>, Part)> {
    folders_in(&sdk.join("ndk"))
        .into_iter()
        .map(|(version, folder)| {
            let release = value(&folder.join("source.properties"), "Pkg.ReleaseName");
            let name = match &release {
                Some(release) => format!("NDK {release} ({version})"),
                None => format!("NDK {version}"),
            };
            let part = Part {
                package: format!("ndk;{version}"),
                name,
                folder,
            };
            (std::iter::once(version).chain(release).collect(), part)
        })
        .collect()
}

fn version(part: &Part) -> Vec<u64> {
    let (_, version) = part.package.split_once(';').unwrap_or_default();
    version.split('.').map(|n| n.parse().unwrap_or(0)).collect()
}

/// Which of `names` the files of the projects here mention, but for what Git
/// ignores in them.
fn named(names: &[String], roots: &[PathBuf]) -> Result<Vec<String>, String> {
    let mut found = Vec::new();
    for root in roots {
        let mut args = vec!["grep", "--no-index", "--exclude-standard", "-ohwF"];
        for name in names {
            args.extend(["-e", name]);
        }
        let out = git::git_command(&root.to_string_lossy(), &args, &[])
            .output()
            .map_err(|e| e.to_string())?;
        // 1 is that there are none.
        if !matches!(out.status.code(), Some(0 | 1)) {
            return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
        }
        let said = String::from_utf8_lossy(&out.stdout);
        found.extend(said.lines().map(str::to_string));
        found.sort_unstable();
        found.dedup();
        if names.iter().all(|name| found.contains(name)) {
            break;
        }
    }
    Ok(found)
}

fn project_roots() -> Result<Vec<PathBuf>, String> {
    let names = config::try_project_names()?;
    let roots = names.iter().map(|name| project_size::local_root(name));
    let mut roots: Vec<PathBuf> = roots
        .collect::<Result<Vec<_>, _>>()?
        .into_iter()
        .flatten()
        .collect();
    roots.sort_unstable();
    roots.dedup();
    Ok(roots)
}

/// What nothing uses of the parts someone `asks` about, going by the emulators'
/// settings, the projects' files, what the shell names and `lines`, what every
/// program was started with.
fn unused(
    sdk: &Path,
    lines: &[String],
    roots: &[PathBuf],
    asks: impl Fn(&Part) -> bool,
) -> Result<Vec<Part>, String> {
    let chosen = ["ANDROID_NDK_HOME", "ANDROID_NDK_ROOT", "NDK_HOME"].map(set);
    let is_used = |part: &Part| {
        chosen
            .iter()
            .flatten()
            .any(|dir| dir.starts_with(&part.folder))
            || lines
                .iter()
                .any(|line| line.contains(&*part.folder.to_string_lossy()))
    };
    let mut ndks = ndks(sdk);
    ndks.sort_by_key(|(_, part)| Reverse(version(part)));
    let older: Vec<_> = ndks
        .into_iter()
        .skip(1)
        .filter(|(_, part)| asks(part) && !is_used(part))
        .collect();
    let mut unused = Vec::new();
    if !older.is_empty() {
        let names: Vec<String> = older.iter().flat_map(|(names, _)| names.clone()).collect();
        let named = named(&names, roots)?;
        let is_named = |names: &[String]| names.iter().any(|name| named.contains(name));
        let left = older.into_iter().filter(|(names, _)| !is_named(names));
        unused.extend(left.map(|(_, part)| part));
    }
    let mut images = images(sdk);
    images.retain(|part| asks(part) && !is_used(part));
    if !images.is_empty() {
        let used = emulators::images()?;
        images.retain(|part| !used.contains(&part.package.replace(';', "/")));
        unused.extend(images);
    }
    Ok(unused)
}

fn unused_here(asks: impl Fn(&Part) -> bool) -> Result<Option<(PathBuf, Vec<Part>)>, String> {
    let Some(sdk) = sdk() else {
        return Ok(None);
    };
    let unused = unused(&sdk, &running_programs()?, &project_roots()?, asks)?;
    Ok(Some((sdk, unused)))
}

/// Google's own remover, from the SDK or wherever else it was installed.
fn sdkmanager(sdk: &Path) -> Option<PathBuf> {
    let file = if cfg!(windows) {
        "bin/sdkmanager.bat"
    } else {
        "bin/sdkmanager"
    };
    let mut tools = folders_in(&sdk.join("cmdline-tools"));
    tools.sort_by_key(|(version, _)| (version != "latest", Reverse(version.clone())));
    tools
        .into_iter()
        .map(|(_, at)| at.join(file))
        .find(|file| file.is_file())
        .or_else(|| sys::find_on_path("sdkmanager"))
}

/// Java, which sdkmanager needs: the one that's set, Android Studio's, or one of
/// Homebrew's. None when the system has its own.
fn java_home() -> Result<Option<PathBuf>, String> {
    let has_java = |home: &PathBuf| {
        let java = if cfg!(windows) {
            "bin/java.exe"
        } else {
            "bin/java"
        };
        home.join(java).is_file()
    };
    if let Some(home) = set("JAVA_HOME").filter(has_java) {
        return Ok(Some(home));
    }
    // A Mac has a /usr/bin/java that only says that there is none.
    let own = sys::find_on_path("java")
        .is_some_and(|java| cfg!(not(target_os = "macos")) || java != Path::new("/usr/bin/java"));
    if own {
        return Ok(None);
    }
    let home = dirs::home_dir().unwrap_or_default();
    let mut places: Vec<PathBuf> = Vec::new();
    if cfg!(target_os = "macos") {
        let studio = "Applications/Android Studio.app/Contents/jbr/Contents/Home";
        places.extend([Path::new("/").join(studio), home.join(studio)]);
        for base in [Path::new("/"), &home] {
            let versions = folders_in(&base.join("Library/Java/JavaVirtualMachines"));
            places.extend(versions.iter().map(|(_, at)| at.join("Contents/Home")));
        }
        for brew in ["/opt/homebrew/opt", "/usr/local/opt"] {
            for version in ["openjdk", "openjdk@21", "openjdk@17"] {
                let jdk = format!("{version}/libexec/openjdk.jdk/Contents/Home");
                places.push(Path::new(brew).join(jdk));
            }
        }
    } else if cfg!(windows) {
        places.extend(set("ProgramFiles").map(|all| all.join("Android/Android Studio/jbr")));
    } else {
        places.extend([
            PathBuf::from("/opt/android-studio/jbr"),
            PathBuf::from("/usr/local/android-studio/jbr"),
            home.join("android-studio/jbr"),
        ]);
    }
    places
        .into_iter()
        .find(has_java)
        .map(Some)
        .ok_or_else(|| "Android's sdkmanager needs Java, which lpm couldn't find".into())
}

pub(super) fn places() -> Vec<Place> {
    let any = sdk().is_some_and(|sdk| !ndks(&sdk).is_empty() || !images(&sdk).is_empty());
    any.then(|| Place::for_good(PLACE, "Android tools"))
        .into_iter()
        .collect()
}

pub(super) fn look() -> Result<Look, String> {
    let Some((sdk, unused)) = unused_here(|_| true)? else {
        return Ok(Look::default());
    };
    let can_remove = sdkmanager(&sdk).is_some() && java_home().is_ok();
    let items = unused.into_iter().map(|part| {
        let bytes = whole_size(&part.folder);
        SIZES.keep(part.folder, bytes);
        let is_ndk = part.package.starts_with("ndk;");
        let note = match is_ndk {
            true => "No project in lpm names it",
            false => "No emulator uses it",
        };
        Item {
            note: Some(note.into()),
            busy: (!can_remove).then(|| BY_HAND.into()),
            ..Item::new(
                format!("android/{}", part.package),
                Group::Android,
                part.name,
                bytes,
            )
        }
    });
    Ok(Look::of(items.collect::<Vec<_>>()))
}

pub(super) fn clean(package: &str) -> Result<u64, String> {
    let Some((sdk, unused)) = unused_here(|part| part.package == package)? else {
        return Ok(0);
    };
    let Some(part) = unused.into_iter().next() else {
        return Err("It's in use by now, so it stays.".into());
    };
    let bytes = last_size(&part.folder, || whole_size(&part.folder));
    let manager = sdkmanager(&sdk).ok_or_else(|| format!("{BY_HAND}."))?;
    uninstall(&manager, java_home()?, &sdk, &part)?;
    Ok(bytes)
}

fn uninstall(manager: &Path, java: Option<PathBuf>, sdk: &Path, part: &Part) -> Result<(), String> {
    let mut remove = osproc::command(manager);
    remove
        .arg(format!("--sdk_root={}", sdk.display()))
        .args(["--uninstall", &part.package]);
    if let Some(java) = java {
        remove.env("JAVA_HOME", java);
    }
    let said = output_within(remove, PATIENCE)
        .map_err(|why| format!("Android's sdkmanager couldn't remove it: {why}"))?;
    // It calls that a success, too.
    if part.folder.exists() {
        let why = said.lines().rev().find(|line| line.contains("Warning"));
        let why = why.map_or("it's still there", |line| {
            line.rsplit("Warning:").next().unwrap_or(line).trim()
        });
        return Err(format!("Android's sdkmanager couldn't remove it: {why}"));
    }
    Ok(())
}

#[cfg(test)]
#[path = "android_parts_tests.rs"]
mod tests;
