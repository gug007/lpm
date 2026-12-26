//! The biggest folders in what the page calls "Everything else": not a place it
//! lists or measures already. For reading only; lpm deletes none of it. A folder
//! that makes a Mac ask for permission isn't looked in.
use super::{is_real_dir, others};
use crate::{config, foldersize};
use serde::Serialize;
use std::cmp::Reverse;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

const SHOWN: usize = 5;

/// A Mac asks before another program may look in these, or refuses.
const PRIVATE: &[&str] = &[
    ".Trash",
    "Desktop",
    "Documents",
    "Downloads",
    "Library/Application Support/AddressBook",
    "Library/Application Support/CallHistoryDB",
    "Library/Application Support/MobileSync",
    "Library/Application Support/com.apple.TCC",
    "Library/Calendars",
    "Library/CloudStorage",
    "Library/Containers",
    "Library/Group Containers",
    "Library/HomeKit",
    "Library/Mail",
    "Library/Messages",
    "Library/Mobile Documents",
    "Library/Photos",
    "Library/Safari",
    "Movies/TV",
    "Music",
    "Pictures",
];

/// Under the home folder: each folder in one of these says more than all of it.
const SPLIT: &[&str] = &[
    "",
    ".cache",
    ".config",
    ".local",
    ".local/share",
    "AppData",
    "AppData/Local",
    "AppData/Roaming",
    "Library",
    "Library/Application Support",
    "Library/Caches",
    "Library/Developer",
];

/// Where the apps are.
fn system() -> Vec<PathBuf> {
    if cfg!(windows) {
        return ["ProgramFiles", "ProgramFiles(x86)", "ProgramData"]
            .iter()
            .filter_map(|name| std::env::var_os(name).map(PathBuf::from))
            .collect();
    }
    let all: &[&str] = match cfg!(target_os = "macos") {
        true => &[
            "/Applications",
            "/Library",
            "/Users/Shared",
            "/opt",
            "/opt/homebrew",
            "/opt/homebrew/var",
            "/usr/local",
            "/usr/local/var",
        ],
        false => &["/opt", "/snap", "/usr", "/var", "/var/lib"],
    };
    all.iter().map(PathBuf::from).collect()
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Folder {
    path: String,
    /// "~/Movies".
    name: String,
    bytes: u64,
}

/// The folders to measure: those in the ones of `split`, but for `split` itself
/// and what's `counted`. One that holds a counted place is split, too: what is
/// left of it says little.
fn parts(split: &[PathBuf], counted: &[PathBuf]) -> Vec<PathBuf> {
    let mut parts = Vec::new();
    let mut to_split = split.to_vec();
    while let Some(folder) = to_split.pop() {
        for entry in std::fs::read_dir(&folder).into_iter().flatten().flatten() {
            let at = entry.path();
            if !is_real_dir(&at) || split.contains(&at) || counted.contains(&at) {
                continue;
            }
            match counted.iter().any(|other| other.starts_with(&at)) {
                true => to_split.push(at),
                false => parts.push(at),
            }
        }
    }
    parts
}

fn biggest(parts: Vec<PathBuf>, counted: &[PathBuf]) -> Vec<Folder> {
    let mut all: Vec<Folder> = parts
        .iter()
        .map(|at| {
            let path = at.to_string_lossy().into_owned();
            Folder {
                name: config::collapse_home(&path),
                path,
                bytes: foldersize::measure(at, counted).bytes,
            }
        })
        .filter(|folder| folder.bytes >= super::WORTH_LISTING)
        .collect();
    all.sort_by_key(|folder| Reverse(folder.bytes));
    all.truncate(SHOWN);
    all
}

/// Where all that the page measures elsewhere is, and what isn't looked in.
pub(super) fn counted(home: &Path) -> Vec<PathBuf> {
    let mut all = others::counted(home);
    if cfg!(target_os = "macos") {
        all.extend(PRIVATE.iter().map(|rel| home.join(rel)));
    }
    all
}

fn look() -> Result<Vec<Folder>, String> {
    // It goes through most of the disk: a second page asking waits for the first.
    static ONE: Mutex<()> = Mutex::new(());
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let home = dirs::home_dir().ok_or("There's no home folder.")?;
    let under = |all: &[&str]| all.iter().map(|rel| home.join(rel)).collect::<Vec<_>>();
    let mut split = under(SPLIT);
    split.extend(system());
    let counted = counted(&home);
    Ok(biggest(parts(&split, &counted), &counted))
}

/// The five biggest folders the page doesn't list, the biggest first.
#[tauri::command]
pub async fn disk_largest() -> Result<Vec<Folder>, String> {
    super::in_background(look).await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write(path: PathBuf, kilobytes: usize) {
        use std::io::Write;
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        let mut file = std::fs::File::create(&path).unwrap();
        file.write_all(&vec![b'x'; kilobytes * 1024]).unwrap();
        file.sync_all().unwrap();
    }

    #[test]
    fn names_the_biggest_folders_that_nothing_else_counts() {
        let home = tempfile::tempdir().unwrap();
        let at = |rel: &str| home.path().join(rel);
        write(at("Movies/a.mov"), 3000);
        write(at("Library/Caches/tool/x"), 4000);
        write(at("Library/Mail/x"), 9000);
        write(at("work/big"), 9000);
        write(at("work-notes/big"), 2000);
        write(at("code/web/big"), 9000);
        write(at("code/old/big"), 1500);
        write(at("tiny/x"), 1);
        let split = [at(""), at("Library"), at("Library/Caches")];
        let private = [at("Library/Mail"), at("work"), at("code/web")];
        let found = biggest(parts(&split, &private), &private);
        let names: Vec<_> = found
            .iter()
            .map(|folder| {
                Path::new(&folder.path)
                    .file_name()
                    .unwrap()
                    .to_str()
                    .unwrap()
            })
            .collect();
        assert_eq!(names, ["tool", "Movies", "work-notes", "old"]);
    }
}
