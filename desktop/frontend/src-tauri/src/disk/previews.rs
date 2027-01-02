//! The pictures of lock screens and wallpapers that iOS simulators keep, almost
//! all of them the same few over and over. iOS makes the ones it needs again.
//! Only those folders go, and only in a simulator that is off: its apps,
//! sign-ins and settings stay.
use super::simulators::{self, Device};
use super::{is_real_dir, last_size, unused_for, whole_size, Group, Item, Look, Place, DAY, SIZES};
use std::path::{Path, PathBuf};

pub(super) const PLACE: &str = "previews";
/// What iOS calls the folder with a wallpaper's pictures.
const PICTURES: &str = "SnapshotCache.cachedb";
/// The pictures are this deep below [`store`] at most.
const DEPTH: usize = 9;

pub(super) fn places() -> Vec<Place> {
    simulators::any()
        .then(|| Place::new(PLACE, "Simulator pictures"))
        .into_iter()
        .collect()
}

fn store(data: &Path) -> PathBuf {
    data.join("Library/Application Support/PRBPosterExtensionDataStore")
}

fn pictures(data: &Path) -> Vec<PathBuf> {
    let mut found = Vec::new();
    collect(&store(data), DEPTH, &mut found);
    found
}

fn collect(dir: &Path, depth: usize, found: &mut Vec<PathBuf>) {
    let read = is_real_dir(dir).then(|| std::fs::read_dir(dir));
    for entry in read.into_iter().flatten().flatten().flatten() {
        let path = entry.path();
        if !is_real_dir(&path) {
            continue;
        }
        if entry.file_name() == PICTURES {
            found.push(path);
        } else if depth > 1 {
            collect(&path, depth - 1, found);
        }
    }
}

fn size(data: &Path) -> u64 {
    pictures(data).iter().map(|dir| whole_size(dir)).sum()
}

fn item(device: &Device) -> Item {
    let bytes = size(&device.data);
    SIZES.keep(store(&device.data), bytes);
    Item {
        used_at: device.opened.and_then(super::unix),
        tick: unused_for(device.opened, DAY),
        within: Some(device.id()),
        ..Item::new(
            format!("previews/{}", device.udid),
            Group::Previews,
            device.title(),
            bytes,
        )
    }
}

pub(super) fn look() -> Result<Look, String> {
    let off = simulators::all()?.into_iter().filter(|d| d.is_off);
    Ok(Look::of(off.map(|device| item(&device))))
}

/// The same for one simulator, without going through the pictures of the rest.
pub(super) fn look_at(udid: &str) -> Result<Look, String> {
    Ok(look_in(simulators::one(udid)?))
}

fn look_in(device: Option<Device>) -> Look {
    match device {
        Some(device) if !device.is_off => Look::left_alone("It's open", true),
        device => Look::of(device.as_ref().map(item)),
    }
}

pub(super) fn clean(udid: &str) -> Result<u64, String> {
    let Some(device) = simulators::one(udid)? else {
        return Ok(0);
    };
    let bytes = last_size(&store(&device.data), || size(&device.data));
    if !simulators::one(udid)?.is_some_and(|device| device.is_off) {
        return Err("It's open. Close it first.".into());
    }
    for dir in pictures(&device.data) {
        crate::config::remove_folder(&dir)?;
    }
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[test]
    fn only_the_pictures_are_found() {
        let data = tempfile::tempdir().unwrap();
        let write = |rel: &str| {
            let path = data.path().join(rel);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, "x").unwrap();
        };
        let version = "61/Extensions/com.apple.X/descriptors/A/versions/1";
        let posters = "Library/Application Support/PRBPosterExtensionDataStore";
        write(&format!(
            "{posters}/{version}/scratch/SnapshotCache.cachedb/1.png"
        ));
        write(&format!("{posters}/{version}/contents/wallpaper.plist"));
        write("Containers/Data/SnapshotCache.cachedb/mine.png");
        let found = pictures(data.path());
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(found[0].ends_with("scratch/SnapshotCache.cachedb"));
        crate::config::remove_folder(&found[0]).unwrap();
        assert!(pictures(data.path()).is_empty());
        assert!(data
            .path()
            .join(posters)
            .join(version)
            .join("contents/wallpaper.plist")
            .exists());
        assert!(data
            .path()
            .join("Containers/Data/SnapshotCache.cachedb/mine.png")
            .exists());
    }

    fn device(data: &Path, days_ago: Option<u32>, is_off: bool) -> Device {
        let picture = store(data).join("61/SnapshotCache.cachedb/1.png");
        std::fs::create_dir_all(picture.parent().unwrap()).unwrap();
        // Flushed, as in `diskusage`: APFS gives data its blocks only then.
        let mut file = std::fs::File::create(picture).unwrap();
        file.write_all(&vec![7; 2_000_000]).unwrap();
        file.sync_all().unwrap();
        Device {
            udid: "1".into(),
            name: "iPhone 17".into(),
            runtime: "com.apple.CoreSimulator.SimRuntime.iOS-27-0".into(),
            opened: days_ago.map(|days| std::time::SystemTime::now() - DAY * days),
            is_off,
            data: data.into(),
            bytes: 0,
        }
    }

    #[test]
    fn ticks_the_ones_nobody_opened_in_the_last_day() {
        let data = tempfile::tempdir().unwrap();
        let ticked = |days_ago| item(&device(data.path(), days_ago, true)).tick;
        assert!(ticked(Some(2)));
        assert!(!ticked(Some(0)));
        assert!(!ticked(None));
    }

    #[test]
    fn a_simulator_that_is_open_keeps_its_pictures() {
        let data = tempfile::tempdir().unwrap();
        let off = look_in(Some(device(data.path(), Some(2), true)));
        assert_eq!(off.items[0].id, "previews/1");
        assert!(off.items[0].tick && off.left_alone.is_none());
        let open = look_in(Some(device(data.path(), Some(2), false)));
        assert!(open.items.is_empty() && open.left_alone.is_some());
        assert_eq!(look_in(None), Look::default());
    }

    #[test]
    fn a_simulator_without_any_has_none() {
        let data = tempfile::tempdir().unwrap();
        assert!(pictures(data.path()).is_empty());
    }
}
