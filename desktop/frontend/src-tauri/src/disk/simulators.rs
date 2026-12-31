//! Simulators: the ones nobody has opened for over a month, and the rest, for
//! people to see what those take. Deleting one takes its apps and sign-ins with
//! it, so the page never picks one by itself.
use super::tools::output_within;
use super::{unix, unused_for, Group, Item, Look, Place, DAY};
use crate::osproc;
use crate::ttl_cache::TtlCache;
use serde_json::Value;
use std::path::PathBuf;
use std::time::{Duration, SystemTime};

pub(super) const PLACE: &str = "simulators";
pub(super) const PREFIX: &str = "simulator";
/// Xcode makes many that were never opened, and hold next to nothing.
const MUCH: u64 = 100_000_000;
pub(super) const UNUSED: Duration = Duration::from_secs(30 * DAY.as_secs());

/// Whether this computer has any.
pub(super) fn any() -> bool {
    dirs::home_dir()
        .filter(|_| cfg!(target_os = "macos"))
        .map(|home| home.join("Library/Developer/CoreSimulator/Devices"))
        .and_then(|devices| std::fs::read_dir(devices).ok())
        .is_some_and(|devices| devices.flatten().any(|d| d.path().is_dir()))
}

pub(super) fn places() -> Vec<Place> {
    any()
        .then(|| Place::for_good(PLACE, "Simulators"))
        .into_iter()
        .collect()
}

/// Runs Xcode's simulator tool. Without Xcode's tools `xcrun` opens a window
/// that offers to install them, so it isn't asked then.
pub(super) fn simctl(args: &[&str], patience: Duration) -> Result<String, String> {
    if !cfg!(target_os = "macos") {
        return Err("Simulators are only on a Mac.".into());
    }
    let mut tools = osproc::command("/usr/bin/xcode-select");
    tools.arg("-p");
    if !osproc::succeeds_within(tools, Duration::from_secs(10)) {
        return Err("Xcode's tools aren't set up.".into());
    }
    let mut ask = osproc::command("/usr/bin/xcrun");
    ask.arg("simctl").args(args);
    Ok(output_within(ask, patience)?)
}

#[derive(Clone, Debug)]
pub(super) struct Device {
    pub udid: String,
    pub name: String,
    /// `com.apple.CoreSimulator.SimRuntime.iOS-27-0`
    pub runtime: String,
    pub opened: Option<SystemTime>,
    pub is_off: bool,
    pub data: PathBuf,
    pub bytes: u64,
}

impl Device {
    pub fn id(&self) -> String {
        format!("{PREFIX}/{}", self.udid)
    }

    pub fn title(&self) -> String {
        match system(&self.runtime) {
            Some(system) => format!("{} ({system})", self.name),
            None => self.name.clone(),
        }
    }

    fn item(&self) -> Item {
        let group = match unused_for(self.opened, UNUSED) {
            true => Group::Simulators,
            false => Group::Recent,
        };
        Item {
            used_at: self.opened.and_then(unix),
            busy: (!self.is_off).then(|| "Open now".into()),
            ..Item::new(self.id(), group, self.title(), self.bytes)
        }
    }
}

pub(super) fn all() -> Result<Vec<Device>, String> {
    let said = simctl(&["list", "-j", "devices"], Duration::from_secs(60))?;
    let listed = serde_json::from_str(&said).map_err(|e| e.to_string())?;
    Ok(devices_in(&listed))
}

fn devices_in(listed: &Value) -> Vec<Device> {
    let runtimes = listed["devices"].as_object();
    runtimes
        .into_iter()
        .flatten()
        .flat_map(|(runtime, devices)| {
            let devices = devices.as_array().into_iter().flatten();
            devices.filter_map(move |device| read(runtime, device))
        })
        .collect()
}

fn read(runtime: &str, device: &Value) -> Option<Device> {
    let text = |key: &str| device[key].as_str().map(str::to_string);
    Some(Device {
        udid: text("udid")?,
        name: text("name")?,
        runtime: runtime.into(),
        opened: text("lastUsedAt")
            .and_then(|at| chrono::DateTime::parse_from_rfc3339(&at).ok())
            .map(SystemTime::from),
        is_off: device["state"] == "Shutdown",
        data: text("dataPath").unwrap_or_default().into(),
        bytes: device["dataPathSize"].as_u64()?,
    })
}

/// Which ones were listed, as they were then.
static LISTED: TtlCache<String, Option<SystemTime>> = TtlCache::new(DAY);

pub(super) fn look() -> Result<Look, String> {
    let devices = all()?;
    for device in &devices {
        LISTED.keep(device.udid.clone(), device.opened);
    }
    let items = devices.iter().map(Device::item);
    Ok(Look::of(items.filter(|item| {
        item.group == Group::Simulators || item.bytes >= MUCH
    })))
}

pub(super) fn one(udid: &str) -> Result<Option<Device>, String> {
    Ok(all()?.into_iter().find(|device| device.udid == udid))
}

fn as_listed(udid: &str) -> Result<Device, String> {
    let device = one(udid)?.filter(may_go);
    device.ok_or_else(|| "It was opened or changed since, so it stays.".into())
}

pub(super) fn clean(udid: &str) -> Result<u64, String> {
    let device = as_listed(udid)?;
    simctl(&["delete", udid], Duration::from_secs(5 * 60))?;
    LISTED.forget(&device.udid);
    Ok(device.bytes)
}

/// Empties it, so it's as new; its name and ID stay.
pub(super) fn reset(udid: &str) -> Result<u64, String> {
    let device = as_listed(udid)?;
    simctl(&["erase", udid], Duration::from_secs(5 * 60))?;
    LISTED.forget(&device.udid);
    let left = one(udid).ok().flatten().map_or(0, |device| device.bytes);
    Ok(device.bytes.saturating_sub(left))
}

/// Whether it is off, and nobody opened it since the page listed it.
fn may_go(device: &Device) -> bool {
    let listed = LISTED.get_or(device.udid.clone(), || None);
    device.is_off
        && (unused_for(device.opened, UNUSED) || (device.opened == listed && listed.is_some()))
}

/// "iOS 27.0" from `com.apple.CoreSimulator.SimRuntime.iOS-27-0`.
pub(super) fn system(runtime: &str) -> Option<String> {
    let (_, last) = runtime.rsplit_once('.')?;
    let (name, version) = last.split_once('-')?;
    // One made for a single phone has its name after the version.
    let numbers = version
        .split('-')
        .take_while(|part| part.parse::<u32>().is_ok());
    Some(format!("{name} {}", numbers.collect::<Vec<_>>().join(".")))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn device(name: &str, state: &str, days_ago: Option<u64>) -> Value {
        let at = days_ago.map(|days| {
            let at = SystemTime::now() - Duration::from_secs(days * DAY.as_secs());
            chrono::DateTime::<chrono::Utc>::from(at).to_rfc3339()
        });
        json!({
            "name": name, "udid": name, "state": state,
            "lastUsedAt": at, "dataPathSize": 5_000_000_000u64,
        })
    }

    #[test]
    fn unused_ones_are_apart_from_the_ones_in_use() {
        let listed = json!({ "devices": {
            "com.apple.CoreSimulator.SimRuntime.iOS-27-0": [
                device("old", "Shutdown", Some(45)),
                device("recent", "Shutdown", Some(3)),
                device("open", "Booted", Some(0)),
                device("never said", "Shutdown", None),
            ],
            "com.apple.CoreSimulator.SimRuntime.watchOS-13-1": [],
        }});
        let items: Vec<Item> = devices_in(&listed).iter().map(Device::item).collect();
        let said: Vec<_> = items
            .iter()
            .map(|i| (i.name.as_str(), i.group, i.busy.as_deref()))
            .collect();
        assert_eq!(
            said,
            [
                ("old (iOS 27.0)", Group::Simulators, None),
                ("recent (iOS 27.0)", Group::Recent, None),
                ("open (iOS 27.0)", Group::Recent, Some("Open now")),
                ("never said (iOS 27.0)", Group::Recent, None),
            ]
        );
        assert_eq!(items[0].id, "simulator/old");
        assert!(items.iter().all(|i| !i.tick && i.bytes == 5_000_000_000));
    }

    #[test]
    fn one_opened_since_it_was_listed_stays() {
        let read = |id: &str, state: &str, days: Option<u64>| {
            super::read("iOS-27-0", &device(id, state, days)).unwrap()
        };
        assert!(may_go(&read("m-old", "Shutdown", Some(45))));
        assert!(!may_go(&read("m-old", "Booted", Some(45))));
        let mut recent = read("m-recent", "Shutdown", Some(3));
        assert!(!may_go(&recent), "nobody saw it on the page");
        LISTED.keep(recent.udid.clone(), recent.opened);
        assert!(may_go(&recent));
        recent.opened = Some(SystemTime::now());
        assert!(!may_go(&recent));
        assert!(!may_go(&read("m-never", "Shutdown", None)));
    }

    #[test]
    fn an_answer_in_another_shape_offers_nothing() {
        assert!(devices_in(&json!({ "devices": [] })).is_empty());
        assert!(devices_in(&json!({})).is_empty());
    }
}
