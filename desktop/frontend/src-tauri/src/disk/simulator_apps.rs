//! The apps someone installed in a simulator, read from its folder, so it doesn't have
//! to start. The ones of the system aren't in there.
use super::mentions;
use super::simulators::{self, Device};
use crate::{config, foldersize, project_size};
use base64::Engine;
use serde::Serialize;
use std::collections::HashMap;
use std::path::{Path, PathBuf};

const APPS: &str = "Containers/Bundle/Application";
/// Where each app, and each group of apps, keeps what is its own.
const DATA: &str = "Containers/Data/Application";
const OWNER: &str = ".com.apple.mobile_container_manager.metadata.plist";
/// A bigger picture isn't worth sending to another computer.
const MOST_ICON: u64 = 64 * 1024;
/// Where a project says what the apps it builds are called to iOS.
const SAYS_IDS: [&str; 4] = ["*.pbxproj", "project.yml", "app.json", "app.config.*"];

#[derive(Debug, PartialEq, Serialize)]
pub struct App {
    id: String,
    /// As on the Home Screen.
    name: String,
    /// The app with its data.
    bytes: u64,
    /// A data address.
    icon: Option<String>,
    /// The project here that builds it.
    project: Option<String>,
}

/// The apps in the simulator that `item` is, biggest first.
#[tauri::command]
pub async fn disk_simulator_apps(item: String) -> Result<Vec<App>, String> {
    super::in_background(move || {
        let udid = item.strip_prefix(simulators::PREFIX);
        let udid = udid.and_then(|rest| rest.strip_prefix('/'));
        let gone = || "That simulator isn't there any more.".to_string();
        let device: Device = simulators::one(udid.ok_or_else(gone)?)?.ok_or_else(gone)?;
        let mut apps = apps_in(&device.data);
        name_builders(&mut apps);
        Ok(apps)
    })
    .await
}

fn name_builders(apps: &mut [App]) {
    for project in config::project_names() {
        let ids: Vec<String> = apps
            .iter()
            .filter(|app| app.project.is_none())
            .map(|app| app.id.clone())
            .collect();
        if ids.is_empty() {
            return;
        }
        // A copy builds what its original does.
        if config::peek_parent(&project).is_some() {
            continue;
        }
        let Ok(Some(root)) = project_size::local_root(&project) else {
            continue;
        };
        let said = mentions::in_files(&root, &ids, &SAYS_IDS).unwrap_or_default();
        for app in apps.iter_mut().filter(|app| said.contains(&app.id)) {
            app.project = Some(config::project_display_name(&project));
        }
    }
}

fn entries(dir: &Path) -> impl Iterator<Item = PathBuf> {
    let read = std::fs::read_dir(dir).into_iter().flatten().flatten();
    read.map(|entry| entry.path())
}

fn apps_in(data: &Path) -> Vec<App> {
    let mut owned: HashMap<String, Vec<PathBuf>> = HashMap::new();
    for container in entries(&data.join(DATA)) {
        if let Some(owner) = text_in(&container.join(OWNER), &["MCMMetadataIdentifier"]) {
            owned.entry(owner).or_default().push(container);
        }
    }
    let bundle = |container: PathBuf| {
        entries(&container).find(|path| path.extension().is_some_and(|ending| ending == "app"))
    };
    let mut apps: Vec<App> = entries(&data.join(APPS))
        .filter_map(|container| read(&bundle(container.clone())?, &container, &owned))
        .collect();
    apps.sort_by(|a, b| b.bytes.cmp(&a.bytes).then_with(|| a.name.cmp(&b.name)));
    apps
}

fn read(bundle: &Path, container: &Path, owned: &HashMap<String, Vec<PathBuf>>) -> Option<App> {
    let info = bundle.join("Info.plist");
    let id = text_in(&info, &["CFBundleIdentifier"])?;
    let name = text_in(&info, &["CFBundleDisplayName", "CFBundleName"])
        .or_else(|| Some(bundle.file_stem()?.to_string_lossy().into_owned()))?;
    let own = owned.get(&id).into_iter().flatten().map(PathBuf::as_path);
    let folders = std::iter::once(container).chain(own);
    Some(App {
        bytes: folders.map(|dir| foldersize::measure(dir, &[]).bytes).sum(),
        icon: icon(bundle),
        id,
        name,
        project: None,
    })
}

/// The Home Screen picture that Xcode puts beside the app's catalog of them.
fn icon(bundle: &Path) -> Option<String> {
    let file = bundle.join("AppIcon60x60@2x.png");
    let size = std::fs::metadata(&file).ok()?.len();
    let bytes = (size <= MOST_ICON).then(|| std::fs::read(file).ok())??;
    let said = base64::engine::general_purpose::STANDARD.encode(bytes);
    Some(format!("data:image/png;base64,{said}"))
}

/// The first of `keys` that says something.
#[cfg(target_os = "macos")]
fn text_in(file: &Path, keys: &[&str]) -> Option<String> {
    let said = plist::Value::from_file(file).ok()?;
    let said = said.as_dictionary()?;
    keys.iter()
        .filter_map(|key| said.get(key)?.as_string())
        .find(|text| !text.trim().is_empty())
        .map(str::to_string)
}

#[cfg(not(target_os = "macos"))]
fn text_in(_: &Path, _: &[&str]) -> Option<String> {
    None
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::*;

    fn write(file: PathBuf, bytes: &[u8]) {
        std::fs::create_dir_all(file.parent().unwrap()).unwrap();
        std::fs::write(file, bytes).unwrap();
    }

    fn said(file: PathBuf, pairs: &[(&str, &str)]) {
        let all: plist::Dictionary = pairs
            .iter()
            .map(|(key, text)| (key.to_string(), plist::Value::from(*text)))
            .collect();
        let mut bytes = Vec::new();
        plist::Value::Dictionary(all).to_writer_xml(&mut bytes).unwrap();
        write(file, &bytes);
    }

    #[test]
    fn lists_what_was_installed_by_its_home_screen_name_with_its_data() {
        let dir = tempfile::tempdir().unwrap();
        let (apps, data) = (dir.path().join(APPS), dir.path().join(DATA));
        said(
            apps.join("1/Shop.app/Info.plist"),
            &[("CFBundleIdentifier", "a.shop"), ("CFBundleDisplayName", "Shop"), ("CFBundleName", "ShopApp")],
        );
        said(
            apps.join("2/Notes.app/Info.plist"),
            &[("CFBundleIdentifier", "a.notes"), ("CFBundleName", "Field Notes")],
        );
        write(apps.join("2/Notes.app/AppIcon60x60@2x.png"), b"png");
        write(apps.join("3/readme.txt"), b"not an app");
        said(data.join("9").join(OWNER), &[("MCMMetadataIdentifier", "a.notes")]);
        write(data.join("9/Documents/db"), &[1; 300_000]);
        said(data.join("8").join(OWNER), &[("MCMMetadataIdentifier", "com.apple.Maps")]);

        let found = apps_in(dir.path());
        let names: Vec<_> = found.iter().map(|app| app.name.as_str()).collect();
        assert_eq!(names, ["Field Notes", "Shop"]);
        assert!(found[0].bytes >= 300_000 && found[1].bytes < 100_000);
        assert_eq!(found[0].icon.as_deref(), Some("data:image/png;base64,cG5n"));
        assert_eq!(found[1].icon, None);
        assert!(apps_in(&dir.path().join("empty")).is_empty());
    }
}
