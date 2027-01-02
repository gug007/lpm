use super::*;
use std::io::Write;
use std::time::SystemTime;

const DAEMONS: &str = "Containers/Data/InternalDaemon";

// Flushed, as in `diskusage`: APFS gives data its blocks only then.
fn write(data: &Path, rel: &str, days: u32) {
    let path = data.join(rel);
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    let mut file = std::fs::File::create(&path).unwrap();
    file.write_all(&vec![b'x'; 64 * 1024]).unwrap();
    file.sync_all().unwrap();
    file.set_modified(SystemTime::now() - DAY * days).unwrap();
}

fn container(data: &Path, id: &str, owner: &str) {
    let file = data.join(DAEMONS).join(id).join(OWNER);
    std::fs::create_dir_all(file.parent().unwrap()).unwrap();
    let mut said = plist::Dictionary::new();
    said.insert("MCMMetadataIdentifier".into(), owner.into());
    plist::Value::Dictionary(said).to_file_binary(file).unwrap();
}

fn simulator(data: &Path) {
    container(data, "A", RECORDER);
    container(data, "B", "com.apple.other");
    for (file, days) in [
        ("A/tmp/Attachments/old", 3),
        ("A/tmp/Attachments/new", 0),
        ("A/Library/settings", 9),
        ("B/tmp/Attachments/old", 9),
        ("C/tmp/Attachments/old", 9),
    ] {
        write(data, &format!("{DAEMONS}/{file}"), days);
    }
    for (file, days) in [
        ("Persist/1.tracev3", 5),
        ("Persist/2.tracev3", 0),
        ("Special/3.tracev3", 2),
        ("timesync/4.timesync", 9),
        ("version.plist", 9),
    ] {
        write(data, &format!("var/db/diagnostics/{file}"), days);
    }
    write(data, "Containers/Data/Application/X/Documents/mine", 90);
}

fn names(what: What, data: &Path) -> Vec<String> {
    let old = what.old(data);
    let mut names: Vec<String> = old
        .iter()
        .map(|(file, _)| file.file_name().unwrap().to_string_lossy().into_owned())
        .collect();
    names.sort();
    names
}

#[test]
fn only_old_recordings_and_old_logs_go() {
    let dir = tempfile::tempdir().unwrap();
    let data = dir.path();
    simulator(data);
    assert_eq!(names(What::Recordings, data), ["old"]);
    assert_eq!(names(What::Logs, data), ["1.tracev3", "3.tracev3"]);

    let one = foldersize::measure(&data.join(DAEMONS).join("C"), &[]).bytes;
    assert_eq!(remove(What::Recordings, data), Ok(one));
    assert_eq!(remove(What::Logs, data), Ok(2 * one));
    let daemons = data.join(DAEMONS);
    for stays in [
        daemons.join("A/tmp/Attachments/new"),
        daemons.join("A/Library/settings"),
        daemons.join("B/tmp/Attachments/old"),
        daemons.join("C/tmp/Attachments/old"),
        data.join("var/db/diagnostics/Persist/2.tracev3"),
        data.join("var/db/diagnostics/timesync/4.timesync"),
        data.join("var/db/diagnostics/version.plist"),
        data.join("Containers/Data/Application/X/Documents/mine"),
    ] {
        assert!(stays.exists(), "{}", stays.display());
    }
    assert_eq!(remove(What::Logs, data), Ok(0));
}

#[test]
fn each_simulator_has_a_line_for_either_and_neither_is_ticked() {
    let dir = tempfile::tempdir().unwrap();
    simulator(dir.path());
    let device = Device {
        udid: "1".into(),
        name: "iPhone 17".into(),
        runtime: "com.apple.CoreSimulator.SimRuntime.iOS-27-0".into(),
        opened: None,
        is_off: true,
        data: dir.path().into(),
        bytes: 0,
    };
    let items = items(&device);
    let ids = items.each_ref().map(|item| item.id.as_str());
    assert_eq!(ids, ["leftovers/1/recordings", "leftovers/1/logs"]);
    assert_eq!(items[0].title(), "iPhone 17 (iOS 27.0) · test recordings");
    assert!(items.iter().all(|item| !item.tick && item.bytes > 0));
    assert!(items
        .iter()
        .all(|item| item.within.as_deref() == Some("simulator/1")));
}

#[test]
fn what_it_does_not_know_is_refused() {
    for which in ["1", "1/apps", "1/../logs"] {
        assert!(
            clean(which).unwrap_err().contains("doesn't know"),
            "{which}"
        );
    }
}

#[test]
fn a_link_out_of_the_simulator_is_not_followed() {
    let dir = tempfile::tempdir().unwrap();
    let (data, mine) = (dir.path().join("data"), dir.path().join("mine"));
    write(&mine, "1.tracev3", 9);
    std::fs::create_dir_all(data.join("var/db/diagnostics")).unwrap();
    std::os::unix::fs::symlink(&mine, data.join("var/db/diagnostics/Persist")).unwrap();
    assert_eq!(remove(What::Logs, &data), Ok(0));
    assert!(mine.join("1.tracev3").exists());
}
