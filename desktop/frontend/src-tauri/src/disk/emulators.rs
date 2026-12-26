//! Android emulators nobody has started for over a month. Deleting one takes its
//! apps and sign-ins with it, so the page never picks one by itself. Android
//! doesn't say when one last ran; the files it writes at every start do.
use super::tools::running_programs;
use super::{is_real_dir, last_size, unix, unused_for, whole_size, Group, Item, Look, Place, DAY, SIZES};
use crate::osproc;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

pub(super) const PLACE: &str = "emulators";
const UNUSED: Duration = Duration::from_secs(30 * DAY.as_secs());
/// Written whenever it starts or runs, whatever Android's tools do besides.
const WRITTEN_AT_START: &[&str] = &[
    "bootcompleted.ini",
    "cache.img.qcow2",
    "emu-launch-params.txt",
    "hardware-qemu.ini",
    "multiinstance.lock",
    "userdata-qemu.img.qcow2",
];
/// Hold the number of the program that runs it, and stay after a crash.
const LOCKS: &[&str] = &["hardware-qemu.ini.lock", "hardware-qemu.ini.lock/pid"];

#[derive(Clone, Debug)]
struct Emulator {
    id: String,
    name: String,
    ini: PathBuf,
    folder: PathBuf,
}

/// The folder the shell names as `name`.
pub(super) fn set(name: &str) -> Option<PathBuf> {
    std::env::var_os(name)
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
}

/// Where Android Studio and its tools keep them.
fn home() -> Option<PathBuf> {
    set("ANDROID_AVD_HOME")
        .or_else(|| set("ANDROID_USER_HOME").map(|dir| dir.join("avd")))
        .or_else(|| dirs::home_dir().map(|home| home.join(".android/avd")))
}

fn all_in(home: &Path) -> Vec<Emulator> {
    let read = std::fs::read_dir(home).into_iter().flatten().flatten();
    read.filter_map(|entry| emulator(home, &entry.path()))
        .collect()
}

/// `Pixel_9.ini` beside the folder `Pixel_9.avd`. One moved elsewhere stays.
fn emulator(home: &Path, ini: &Path) -> Option<Emulator> {
    if ini.extension()? != "ini" {
        return None;
    }
    let id = ini.file_stem()?.to_str()?;
    let folder = home.join(format!("{id}.avd"));
    if !is_real_dir(&folder) || value(ini, "path").is_some_and(|path| !is_same(&path, &folder)) {
        return None;
    }
    let shown = value(&folder.join("config.ini"), "avd.ini.displayname");
    Some(Emulator {
        id: id.into(),
        name: shown.unwrap_or_else(|| id.replace('_', " ")),
        ini: ini.into(),
        folder,
    })
}

fn is_same(a: &str, b: &Path) -> bool {
    match (dunce::canonicalize(a), dunce::canonicalize(b)) {
        (Ok(a), Ok(b)) => a == b,
        _ => false,
    }
}

/// What `key=` or `key = ` is in one of Android's files.
pub(super) fn value(file: &Path, key: &str) -> Option<String> {
    let text = std::fs::read_to_string(file).ok()?;
    text.lines()
        .filter_map(|line| line.split_once('='))
        .find(|(name, _)| name.trim() == key)
        .map(|(_, value)| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

/// The system images the emulators here run, relative to Android's tools:
/// "system-images/android-37/google_apis/arm64-v8a". Also the ones of emulators
/// kept elsewhere, and of those Gradle makes for its tests. An error when one
/// doesn't say.
pub(super) fn images() -> Result<HashSet<String>, String> {
    let Some(home) = home() else {
        return Ok(HashSet::new());
    };
    let mut images = images_in(&home)?;
    images.extend(images_in(&home.join("gradle-managed"))?);
    Ok(images)
}

fn images_in(home: &Path) -> Result<HashSet<String>, String> {
    let mut images = HashSet::new();
    for entry in std::fs::read_dir(home).into_iter().flatten().flatten() {
        let path = entry.path();
        let folder = match path.extension().and_then(|end| end.to_str()) {
            Some("avd") => path,
            Some("ini") => match value(&path, "path") {
                Some(folder) => PathBuf::from(folder),
                None => continue,
            },
            _ => continue,
        };
        // What's left of a deleted emulator has no settings, and can't start.
        let config = folder.join("config.ini");
        if std::fs::metadata(&config).is_err_and(|e| e.kind() == std::io::ErrorKind::NotFound) {
            continue;
        }
        let image = value(&config, "image.sysdir.1").ok_or_else(|| {
            format!(
                "{} doesn't say which system image it uses",
                folder.display()
            )
        })?;
        let image = image.replace('\\', "/");
        let at = image.find("system-images/").unwrap_or(0);
        images.insert(image[at..].trim_end_matches('/').to_string());
    }
    Ok(images)
}

impl Emulator {
    fn started(&self) -> Option<SystemTime> {
        let written = |name: &&str| {
            let meta = std::fs::metadata(self.folder.join(name)).ok()?;
            meta.modified().ok()
        };
        WRITTEN_AT_START.iter().filter_map(written).max()
    }

    /// Whether it runs, going by the program its lock names and by `lines`, what
    /// every program was started with.
    fn is_running(&self, lines: &[String]) -> bool {
        let holder = |lock: &&str| {
            let said = std::fs::read_to_string(self.folder.join(lock)).ok()?;
            said.trim_matches(|c: char| !c.is_ascii_digit())
                .parse()
                .ok()
        };
        let started_with = |line: &String| {
            (line.contains("emulator") || line.contains("qemu"))
                && line
                    .split_whitespace()
                    .any(|word| word == self.id || word.strip_prefix('@') == Some(&*self.id))
        };
        lines.iter().any(started_with)
            || LOCKS
                .iter()
                .filter_map(holder)
                .any(|pid: u32| osproc::is_alive(pid) && lines.iter().any(|l| l.contains("qemu")))
    }

    fn may_go(&self, lines: &[String]) -> bool {
        unused_for(self.started(), UNUSED) && !self.is_running(lines)
    }
}

pub(super) fn places() -> Vec<Place> {
    let any = home().is_some_and(|home| !all_in(&home).is_empty());
    any.then(|| Place::for_good(PLACE, "Android emulators"))
        .into_iter()
        .collect()
}

pub(super) fn look() -> Result<Look, String> {
    let all = home().map(|home| all_in(&home)).unwrap_or_default();
    let lines = running_programs()?;
    let item = |emulator: Emulator| {
        let bytes = whole_size(&emulator.folder);
        SIZES.keep(emulator.folder.clone(), bytes);
        Item {
            used_at: emulator.started().and_then(unix),
            ..Item::new(
                format!("emulator/{}", emulator.id),
                Group::Emulators,
                emulator.name,
                bytes,
            )
        }
    };
    let unused = all.into_iter().filter(|e| e.may_go(&lines));
    Ok(Look::of(unused.map(item)))
}

pub(super) fn clean(id: &str) -> Result<u64, String> {
    let all = home().map(|home| all_in(&home)).unwrap_or_default();
    let Some(emulator) = all.into_iter().find(|e| e.id == id) else {
        return Ok(0);
    };
    let bytes = last_size(&emulator.folder, || whole_size(&emulator.folder));
    if !emulator.may_go(&running_programs()?) {
        return Err("It was started since, so it stays.".into());
    }
    crate::config::remove_folder(&emulator.folder)?;
    let _ = std::fs::remove_file(&emulator.ini);
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn made(home: &Path, id: &str, days: u64) -> Emulator {
        let folder = home.join(format!("{id}.avd"));
        std::fs::create_dir_all(&folder).unwrap();
        let ini = home.join(format!("{id}.ini"));
        std::fs::write(
            &ini,
            format!("path={}\ntarget=android-37\n", folder.display()),
        )
        .unwrap();
        std::fs::write(
            folder.join("config.ini"),
            "avd.ini.displayname = Pixel 11\n",
        )
        .unwrap();
        let params = std::fs::File::create(folder.join("emu-launch-params.txt")).unwrap();
        let at = SystemTime::now() - Duration::from_secs(days * DAY.as_secs());
        params.set_modified(at).unwrap();
        emulator(home, &ini).unwrap()
    }

    #[test]
    fn one_not_started_for_a_month_may_go() {
        let home = tempfile::tempdir().unwrap();
        let old = made(home.path(), "Pixel_11", 45);
        assert_eq!(old.name, "Pixel 11");
        assert!(old.may_go(&[]));
        assert!(!made(home.path(), "Pixel_10", 3).may_go(&[]));
        assert_eq!(all_in(home.path()).len(), 2);
    }

    #[test]
    fn one_that_runs_stays_however_it_was_started() {
        let home = tempfile::tempdir().unwrap();
        let old = made(home.path(), "Pixel_11", 45);
        for line in [
            "/sdk/emulator/qemu/darwin-aarch64/qemu-system-aarch64 -avd Pixel_11 -gpu host",
            "/sdk/emulator/emulator @Pixel_11",
        ] {
            assert!(!old.may_go(&[line.into()]), "{line}");
        }
        assert!(old.may_go(&["qemu-system-aarch64 -avd Pixel_11_Pro".into()]));
        assert!(old.may_go(&["claude delete the Pixel_11".into()]));
        std::fs::write(
            old.folder.join("hardware-qemu.ini.lock"),
            std::process::id().to_string(),
        )
        .unwrap();
        assert!(!old.may_go(&["qemu-system-aarch64 -netdelay none".into()]));
    }

    #[test]
    fn one_kept_elsewhere_or_without_its_folder_is_not_offered() {
        let home = tempfile::tempdir().unwrap();
        let elsewhere = tempfile::tempdir().unwrap();
        let moved = made(home.path(), "Moved", 45);
        std::fs::write(&moved.ini, format!("path={}\n", elsewhere.path().display())).unwrap();
        std::fs::write(home.path().join("Gone.ini"), "path=/nowhere\n").unwrap();
        assert!(all_in(home.path()).is_empty());
    }

    #[test]
    fn says_which_images_are_in_use_wherever_the_emulator_is() {
        let home = tempfile::tempdir().unwrap();
        let elsewhere = tempfile::tempdir().unwrap();
        let image = "system-images/android-37/google_apis/arm64-v8a";
        let config = |folder: &Path, image: &str| {
            std::fs::create_dir_all(folder).unwrap();
            let said = format!("abi.type=arm64-v8a\nimage.sysdir.1 = {image}\n");
            std::fs::write(folder.join("config.ini"), said).unwrap();
        };
        config(&home.path().join("Pixel_11.avd"), &format!("{image}/"));
        config(
            elsewhere.path(),
            r"system-images\android-36\default\x86_64\",
        );
        let ini = format!("path={}\n", elsewhere.path().display());
        std::fs::write(home.path().join("Moved.ini"), ini).unwrap();
        std::fs::write(home.path().join("Gone.ini"), "path=/nowhere\n").unwrap();
        let images = images_in(home.path()).unwrap();
        assert_eq!(images.len(), 2);
        assert!(images.contains(image));
        assert!(images.contains("system-images/android-36/default/x86_64"));

        let odd = home.path().join("Odd.avd");
        std::fs::create_dir_all(&odd).unwrap();
        assert_eq!(images_in(home.path()).unwrap().len(), 2);
        std::fs::write(odd.join("config.ini"), "hw.ramSize=2048\n").unwrap();
        assert!(images_in(home.path()).is_err());
    }
}
