//! What old runs left in iOS simulators. Xcode moves the recording of a test to
//! its result once the test is over, so what is still in the simulator a day later
//! is from a run that was cut off, and no result refers to it. The system's logs
//! are written anew all the time. Only those files go, once they are a day old,
//! and only from a simulator that is off: its apps, sign-ins and settings stay.
use super::simulators::{self, Device};
use super::{caches, unix, unused_for, Group, Item, Look, Place, DAY};
use crate::diskusage;
use crate::foldersize::{self, Measured};
use crate::releases::entries;
use std::path::{Path, PathBuf};

pub(super) const PLACE: &str = "leftovers";
/// Apple's name for what records a test.
#[cfg(target_os = "macos")]
const RECORDER: &str = "com.apple.testmanagerd";
/// Says whose a container is.
#[cfg(target_os = "macos")]
const OWNER: &str = ".com.apple.mobile_container_manager.metadata.plist";
/// Where the logs themselves are, beside what the system keeps to read them.
const LOGS: [&str; 4] = ["HighVolume", "Persist", "Signpost", "Special"];

#[derive(Clone, Copy, Debug, PartialEq)]
enum What {
    Recordings,
    Logs,
}

impl What {
    const ALL: [What; 2] = [What::Recordings, What::Logs];

    fn id(self) -> &'static str {
        match self {
            What::Recordings => "recordings",
            What::Logs => "logs",
        }
    }

    fn name(self) -> &'static str {
        match self {
            What::Recordings => "test recordings",
            What::Logs => "system logs",
        }
    }

    /// The files of it in a simulator's `data`, however new.
    fn files(self, data: &Path) -> Vec<PathBuf> {
        match self {
            What::Recordings => entries(&data.join("Containers/Data/InternalDaemon"))
                .into_iter()
                .filter(|container| is_recorder(container))
                .flat_map(|container| entries(&container.join("tmp/Attachments")))
                .collect(),
            What::Logs => LOGS
                .iter()
                .flat_map(|kind| entries(&data.join("var/db/diagnostics").join(kind)))
                .filter(|file| file.extension().is_some_and(|ending| ending == "tracev3"))
                .collect(),
        }
    }

    fn old(self, data: &Path) -> Vec<(PathBuf, Measured)> {
        let old = |file: PathBuf| {
            let size = measured(&file)?;
            unused_for(size.newest, DAY).then_some((file, size))
        };
        self.files(data).into_iter().filter_map(old).collect()
    }
}

#[cfg(target_os = "macos")]
fn is_recorder(container: &Path) -> bool {
    let said = plist::Value::from_file(container.join(OWNER)).ok();
    let said = said.as_ref().and_then(plist::Value::as_dictionary);
    let owner = said.and_then(|said| said.get("MCMMetadataIdentifier"));
    owner.and_then(plist::Value::as_string) == Some(RECORDER)
}

#[cfg(not(target_os = "macos"))]
fn is_recorder(_: &Path) -> bool {
    false
}

fn measured(path: &Path) -> Option<Measured> {
    let meta = std::fs::symlink_metadata(path).ok()?;
    if meta.is_dir() {
        let mut inside = foldersize::measure(path, &[]);
        inside.newest = inside.newest.max(meta.modified().ok());
        return Some(inside);
    }
    Some(Measured {
        bytes: diskusage::own_bytes(path, &meta),
        newest: meta.modified().ok(),
    })
}

pub(super) fn places() -> Vec<Place> {
    simulators::any()
        .then(|| Place::new(PLACE, "Simulator recordings and logs"))
        .into_iter()
        .collect()
}

pub(super) fn look() -> Result<Look, String> {
    let all = simulators::all()?;
    let off = all.iter().filter(|device| device.is_off);
    Ok(Look::of(off.flat_map(items)))
}

fn items(device: &Device) -> [Item; 2] {
    What::ALL.map(|what| {
        let old = what.old(&device.data);
        let all: Measured = old.into_iter().map(|(_, size)| size).sum();
        Item {
            folder: Some(what.name().into()),
            used_at: all.newest.and_then(unix),
            within: Some(device.id()),
            ..Item::new(
                format!("{PLACE}/{}/{}", device.udid, what.id()),
                Group::Leftovers,
                device.title(),
                all.bytes,
            )
        }
    })
}

/// `which` is a simulator and what of it: "UDID/logs".
pub(super) fn clean(which: &str) -> Result<u64, String> {
    let unknown = || format!("lpm doesn't know the item {which:?}");
    let (udid, what) = which.split_once('/').ok_or_else(unknown)?;
    let mut all = What::ALL.into_iter();
    let what = all.find(|own| own.id() == what).ok_or_else(unknown)?;
    match simulators::one(udid)? {
        Some(device) if !device.is_off => Err("It's open. Close it first.".into()),
        Some(device) => remove(what, &device.data),
        None => Ok(0),
    }
}

fn remove(what: What, data: &Path) -> Result<u64, String> {
    let mut freed = 0;
    for (file, size) in what.old(data) {
        caches::delete(&file)?;
        freed += size.bytes;
    }
    Ok(freed)
}

#[cfg(all(test, target_os = "macos"))]
#[path = "leftovers_tests.rs"]
mod tests;
