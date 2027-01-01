// What an archive would bring in, read before anything changes: what is new, what
// exists already and which side changed last, and what is replaced either way.
use super::extras::{Added, Plan};
use super::{open_archive, yml_files, PROJECTS, TEMPLATES};
use crate::rt::AppHandle;
use crate::{config, files};
use serde::Serialize;
use serde_norway::Value as Yaml;
use std::path::Path;
use std::time::SystemTime;

#[derive(Serialize, Default, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ImportPreview {
    pub path: String,
    pub file: String,
    pub fresh: Vec<ImportItem>,
    pub taken: Vec<ImportItem>,
    /// What is added to the folders, to-dos and so on there are, never over them.
    pub adds: Vec<Added>,
    /// What is replaced whatever is chosen, as `always_replaced` names it.
    pub replaces: Vec<&'static str>,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ImportItem {
    pub id: String,
    pub name: String,
    /// "project", "template" or "folder".
    pub kind: &'static str,
    /// Where a project lives: its folder, or the server it is on.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub place: String,
    /// For one that exists already: "same", or whose is newer, "mine" or "file".
    #[serde(skip_serializing_if = "Option::is_none")]
    pub compared: Option<&'static str>,
}

#[tauri::command]
pub async fn preview_import(app: AppHandle) -> Result<Option<ImportPreview>, String> {
    use tauri_plugin_dialog::DialogExt;
    let picked = files::pick_path(app, |app| {
        app.dialog()
            .file()
            .set_title("Import lpm config")
            .blocking_pick_file()
    })
    .await?;
    picked
        .map(|archive| {
            let (tmp, _) = open_archive(&archive)?;
            let mut preview = compare(tmp.path(), &config::lpm_dir());
            preview.path = archive.to_string_lossy().into_owned();
            preview.file = archive
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_default();
            Ok(preview)
        })
        .transpose()
}

/// How the dialog and `import_config` both name one thing in an archive.
pub(super) fn item_id(section: &str, name: &str) -> String {
    format!("{section}/{name}")
}

fn compare(archive: &Path, lpm: &Path) -> ImportPreview {
    let mut preview = ImportPreview {
        replaces: always_replaced(archive),
        adds: Plan::read(archive, lpm).added(),
        ..Default::default()
    };
    for (section, kind) in [(PROJECTS, "project"), (TEMPLATES, "template")] {
        for file in yml_files(&archive.join(section)) {
            let name = file.trim_end_matches(".yml");
            let (theirs, mine) = (
                archive.join(section).join(&file),
                lpm.join(section).join(&file),
            );
            let place = if section == PROJECTS {
                place_of(&theirs)
            } else {
                String::new()
            };
            preview.add(
                ImportItem {
                    id: item_id(section, name),
                    name: name.to_string(),
                    kind,
                    place,
                    compared: None,
                },
                &theirs,
                &mine,
            );
        }
    }
    for dir in crate::syncsurface::export_global_dirs() {
        let theirs = archive.join(dir);
        if theirs.is_dir() {
            preview.add(
                ImportItem {
                    id: dir.to_string(),
                    name: dir.to_string(),
                    kind: "folder",
                    place: String::new(),
                    compared: None,
                },
                &theirs,
                &lpm.join(dir),
            );
        }
    }
    preview
}

impl ImportPreview {
    fn add(&mut self, mut item: ImportItem, theirs: &Path, mine: &Path) {
        if !mine.exists() {
            self.fresh.push(item);
            return;
        }
        item.compared = Some(if same_tree(theirs, mine) {
            "same"
        } else if changed_at(mine) >= changed_at(theirs) {
            "mine"
        } else {
            "file"
        });
        self.taken.push(item);
    }
}

fn always_replaced(archive: &Path) -> Vec<&'static str> {
    let holds = |name: &str| archive.join(name).is_file();
    let mut out = Vec::new();
    if holds("settings.json") {
        out.push("settings");
    }
    if holds("global.yml") {
        out.push("globalConfig");
    }
    if crate::syncsurface::export_top_level_files()
        .any(|n| n.ends_with("-instructions.txt") && holds(n))
    {
        out.push("instructions");
    }
    if holds("terminals.json") {
        out.push("terminals");
    }
    out
}

fn place_of(yml: &Path) -> String {
    let Some(doc) = std::fs::read(yml)
        .ok()
        .and_then(|b| serde_norway::from_slice::<Yaml>(&b).ok())
    else {
        return String::new();
    };
    let text = |v: Option<&Yaml>| v.and_then(Yaml::as_str).unwrap_or_default().to_string();
    let host = text(doc.get("ssh").and_then(|s| s.get("host")));
    if host.is_empty() {
        config::collapse_home(&text(doc.get("root")))
    } else {
        host
    }
}

/// Whether two files, or two folders with everything in them, hold the same.
pub(super) fn same_tree(a: &Path, b: &Path) -> bool {
    if a.is_dir() != b.is_dir() {
        return false;
    }
    if !a.is_dir() {
        return match (std::fs::read(a), std::fs::read(b)) {
            (Ok(x), Ok(y)) => x == y,
            _ => false,
        };
    }
    let (names, others) = (names_in(a), names_in(b));
    names == others && names.iter().all(|n| same_tree(&a.join(n), &b.join(n)))
}

fn names_in(dir: &Path) -> Vec<std::ffi::OsString> {
    let mut names: Vec<_> = std::fs::read_dir(dir)
        .map(|entries| entries.flatten().map(|e| e.file_name()).collect())
        .unwrap_or_default();
    names.sort();
    names
}

/// When a file, or the last changed file in a folder, was written.
fn changed_at(path: &Path) -> Option<SystemTime> {
    if !path.is_dir() {
        return std::fs::metadata(path).and_then(|m| m.modified()).ok();
    }
    names_in(path)
        .iter()
        .filter_map(|n| changed_at(&path.join(n)))
        .max()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    fn put(path: &Path, body: &str, secs: u64) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, body).unwrap();
        std::fs::File::options()
            .write(true)
            .open(path)
            .unwrap()
            .set_modified(SystemTime::UNIX_EPOCH + Duration::from_secs(secs))
            .unwrap();
    }

    fn seen(items: &[ImportItem]) -> Vec<(&str, Option<&str>)> {
        items.iter().map(|i| (i.id.as_str(), i.compared)).collect()
    }

    #[test]
    fn new_and_taken_are_told_apart_with_the_newer_side() {
        let tmp = tempfile::tempdir().unwrap();
        let (file, lpm) = (tmp.path().join("file"), tmp.path().join("lpm"));
        put(&file.join("projects/shop.yml"), "root: /srv/shop\n", 5);
        put(
            &file.join("projects/box.yml"),
            "ssh: {host: box.dev, user: me}\n",
            5,
        );
        for (name, theirs, mine) in [("a", 5, 9), ("b", 9, 5)] {
            put(
                &file.join(format!("projects/{name}.yml")),
                "root: /x\n",
                theirs,
            );
            put(
                &lpm.join(format!("projects/{name}.yml")),
                "root: /y\n",
                mine,
            );
        }
        put(&file.join("templates/web.yml"), "actions: {}\n", 5);
        put(&lpm.join("templates/web.yml"), "actions: {}\n", 9);
        put(&file.join("scripts/clean.sh"), "theirs", 9);
        put(&lpm.join("scripts/clean.sh"), "mine", 5);
        put(&file.join("settings.json"), "{}", 5);
        put(&file.join("commit-instructions.txt"), "short", 5);

        let preview = compare(&file, &lpm);
        assert_eq!(
            seen(&preview.fresh),
            [("projects/box", None), ("projects/shop", None)]
        );
        assert_eq!(preview.fresh[0].place, "box.dev");
        assert_eq!(preview.fresh[1].place, "/srv/shop");
        assert_eq!(
            seen(&preview.taken),
            [
                ("projects/a", Some("mine")),
                ("projects/b", Some("file")),
                ("templates/web", Some("same")),
                ("scripts", Some("file")),
            ]
        );
        assert_eq!(preview.replaces, ["settings", "instructions"]);
    }

    #[test]
    fn a_folder_with_a_file_more_is_not_the_same() {
        let tmp = tempfile::tempdir().unwrap();
        let (a, b) = (tmp.path().join("a"), tmp.path().join("b"));
        put(&a.join("in/x"), "1", 5);
        put(&b.join("in/x"), "1", 9);
        assert!(same_tree(&a, &b));
        put(&b.join("in/y"), "1", 9);
        assert!(!same_tree(&a, &b));
    }
}
