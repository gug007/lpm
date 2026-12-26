//! The iOS versions simulators run, about 8 GB each. One can go when every
//! simulator on it was last opened over a month ago; Xcode downloads it again.
//! The newest one, and the one Xcode builds for, stay. When Xcode itself last
//! used a version says nothing: it loads all of them when it starts.
use super::simulators::{self, simctl, Device};
use super::{unix, unused_for, Group, Item, Look, Place};
use serde_json::Value;
use std::time::Duration;

pub(super) const PLACE: &str = "runtimes";

pub(super) fn places() -> Vec<Place> {
    simulators::any()
        .then(|| Place::for_good(PLACE, "iOS versions"))
        .into_iter()
        .collect()
}

fn ask(args: &[&str]) -> Result<Value, String> {
    let said = simctl(args, Duration::from_secs(60))?;
    serde_json::from_str(&said).map_err(|e| e.to_string())
}

fn unused() -> Result<Vec<Item>, String> {
    let listed = ask(&["runtime", "list", "-j"])?;
    let chosen = ask(&["runtime", "match", "list", "-j"])?;
    Ok(unused_in(&listed, &chosen, &simulators::all()?))
}

pub(super) fn look() -> Result<Look, String> {
    Ok(Look::of(unused()?))
}

pub(super) fn clean(id: &str) -> Result<u64, String> {
    let wanted = item_id(id);
    let Some(item) = unused()?.into_iter().find(|item| item.id == wanted) else {
        return Err("A simulator needs it again, so it stays.".into());
    };
    simctl(&["runtime", "delete", id], Duration::from_secs(5 * 60))?;
    Ok(item.bytes)
}

fn item_id(id: &str) -> String {
    format!("runtime/{id}")
}

fn unused_in(listed: &Value, chosen: &Value, devices: &[Device]) -> Vec<Item> {
    let all: Vec<&Value> = listed
        .as_object()
        .into_iter()
        .flat_map(|o| o.values())
        .collect();
    let builds: Vec<&str> = chosen
        .as_object()
        .into_iter()
        .flat_map(|o| o.values())
        .flat_map(|sdk| ["chosenRuntimeBuild", "defaultBuild", "sdkBuild"].map(|key| &sdk[key]))
        .filter_map(Value::as_str)
        .collect();
    // Without knowing what Xcode builds for, none is safe to offer.
    if builds.is_empty() {
        return Vec::new();
    }
    all.iter()
        .filter(|one| !is_newest(one, &all))
        .filter(|one| one["build"].as_str().is_some_and(|b| !builds.contains(&b)))
        .filter_map(|one| item(one, devices))
        .collect()
}

/// Whether nothing newer runs the same kind of device.
fn is_newest(one: &Value, all: &[&Value]) -> bool {
    let version = |v: &Value| -> Option<Vec<u32>> {
        let said = v["version"].as_str()?;
        said.split('.').map(|part| part.parse().ok()).collect()
    };
    let Some(own) = version(one) else {
        return true;
    };
    !all.iter()
        .filter(|other| other["platformIdentifier"] == one["platformIdentifier"])
        .any(|other| version(other).is_some_and(|other| other > own))
}

fn item(one: &Value, devices: &[Device]) -> Option<Item> {
    if one["deletable"] != true || one["state"] != "Ready" {
        return None;
    }
    let runtime = one["runtimeIdentifier"].as_str()?;
    let on_it: Vec<&Device> = devices.iter().filter(|d| d.runtime == runtime).collect();
    // One without a simulator may have been downloaded just now.
    let last = on_it.iter().filter_map(|d| d.opened).max()?;
    if on_it.iter().any(|d| !d.is_off) || !unused_for(Some(last), simulators::UNUSED) {
        return None;
    }
    let names: Vec<&str> = on_it.iter().map(|d| d.name.as_str()).collect();
    Some(Item {
        used_at: unix(last),
        note: Some(stops_working(&names)),
        ..Item::new(
            item_id(one["identifier"].as_str()?),
            Group::Runtimes,
            simulators::system(runtime)?,
            one["sizeBytes"].as_u64()?,
        )
    })
}

fn stops_working(names: &[&str]) -> String {
    match names {
        [one] => format!("{one} stops working"),
        [one, other] => format!("{one} and {other} stop working"),
        [one, rest @ ..] => format!("{one} and {} more simulators stop working", rest.len()),
        [] => String::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::time::SystemTime;

    fn runtime(id: &str, version: &str) -> Value {
        json!({
            "identifier": id, "build": format!("build-{version}"), "version": version,
            "platformIdentifier": "iphonesimulator", "state": "Ready", "deletable": true,
            "runtimeIdentifier": format!(
                "com.apple.CoreSimulator.SimRuntime.iOS-{}", version.replace('.', "-")
            ),
            "sizeBytes": 8_000_000_000u64,
        })
    }

    fn device(name: &str, system: &str, days: u64, is_off: bool) -> Device {
        Device {
            udid: name.into(),
            name: name.into(),
            runtime: format!("com.apple.CoreSimulator.SimRuntime.{system}"),
            opened: Some(SystemTime::now() - Duration::from_secs(days * 24 * 60 * 60)),
            is_off,
            data: Default::default(),
            bytes: 0,
        }
    }

    fn offered(devices: &[Device]) -> Vec<(String, Option<String>)> {
        let chosen = json!({ "iphoneos27.0": { "chosenRuntimeBuild": "build-27.0" } });
        offered_with(&chosen, devices)
    }

    fn offered_with(chosen: &Value, devices: &[Device]) -> Vec<(String, Option<String>)> {
        let listed = json!({
            "a": runtime("a", "26.4"), "b": runtime("b", "26.5"),
            "c": runtime("c", "27.0"), "d": runtime("d", "27.2"),
        });
        unused_in(&listed, chosen, devices)
            .into_iter()
            .map(|item| (item.name, item.note))
            .collect()
    }

    #[test]
    fn a_version_nobody_opened_for_a_month_is_offered_with_what_stops() {
        let devices = [
            device("iPhone 16", "iOS-26-4", 40, true),
            device("iPad", "iOS-26-4", 90, true),
            device("iPhone 17", "iOS-26-5", 40, true),
            device("iPhone 17e", "iOS-26-5", 3, true),
        ];
        let note = "iPhone 16 and iPad stop working".to_string();
        assert_eq!(offered(&devices), [("iOS 26.4".into(), Some(note))]);
    }

    #[test]
    fn the_newest_and_the_one_xcode_builds_for_stay() {
        let devices = [
            device("a", "iOS-27-0", 90, true),
            device("b", "iOS-27-2", 90, true),
        ];
        assert_eq!(offered(&devices), []);
    }

    #[test]
    fn none_is_offered_when_xcode_does_not_say_which_it_builds_for() {
        let devices = [device("iPhone 16", "iOS-26-4", 40, true)];
        assert_eq!(offered_with(&json!({}), &devices), []);
    }

    #[test]
    fn one_in_use_or_without_a_simulator_stays() {
        assert_eq!(offered(&[device("a", "iOS-26-4", 90, false)]), []);
        assert_eq!(offered(&[]), []);
    }
}
