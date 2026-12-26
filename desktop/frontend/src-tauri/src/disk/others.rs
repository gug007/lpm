//! What else fills the disk, for reading only: lpm deletes none of it from there.
//! Measured one at a time, when someone opens the list. A folder that makes a Mac
//! ask for permission isn't looked in, and one inside another counts once.
use super::simulators::{self, simctl};
use super::{is_real_dir, Place};
use crate::{config, foldersize, runfolder};
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::time::Duration;

/// Under the home folder. Not Docker Desktop's or UTM's: they keep theirs where
/// a Mac asks before another app may look.
const MACHINES: &[&str] = &[
    ".colima",
    ".lima",
    ".local/share/containers",
    ".tart",
    "Parallels",
    "Virtual Machines.localized",
    "VirtualBox VMs",
];
const CHATS: &[&str] = &[
    ".claude/projects",
    ".codex/sessions",
    ".cursor/chats",
    ".gemini/tmp",
    ".local/share/opencode",
];

struct Other {
    id: &'static str,
    name: &'static str,
    folders: fn(&Path) -> Vec<PathBuf>,
}

fn under(home: &Path, all: &[&str]) -> Vec<PathBuf> {
    all.iter().map(|rel| home.join(rel)).collect()
}

const OTHERS: &[Other] = &[
    Other {
        id: "projects",
        name: "Your projects",
        folders: |_| project_folders(),
    },
    Other {
        id: "runs",
        name: "lpm's test runs",
        folders: |_| runfolder::base().into_iter().collect(),
    },
    Other {
        id: "emulators",
        name: "Android emulators",
        folders: |home| under(home, &[".android/avd"]),
    },
    Other {
        id: "android",
        name: "Android tools",
        folders: |home| under(home, &["Library/Android/sdk", "Android/Sdk", ".gradle"]),
    },
    Other {
        id: "xcode",
        name: "Xcode's files",
        folders: |home| under(home, &["Library/Developer/Xcode"]),
    },
    Other {
        id: "machines",
        name: "Virtual machines",
        folders: |home| under(home, MACHINES),
    },
    Other {
        id: "chats",
        name: "Agents' chat history",
        folders: |home| under(home, CHATS),
    },
];
const SIMULATORS: &str = "simulators";
const RUNTIMES: &str = "runtimes";

fn project_folders() -> Vec<PathBuf> {
    let names = config::try_project_names().unwrap_or_default();
    let roots = names
        .iter()
        .filter_map(|name| crate::project_size::local_root(name).ok()?);
    outermost(
        roots
            .filter_map(|root| dunce::canonicalize(root).ok())
            .collect(),
    )
}

/// Without the ones inside another.
fn outermost(mut roots: Vec<PathBuf>) -> Vec<PathBuf> {
    roots.sort();
    roots.dedup();
    let all = roots.clone();
    roots.retain(|root| {
        !all.iter()
            .any(|other| other != root && root.starts_with(other))
    });
    roots
}

fn here(other: &Other, home: &Path) -> Vec<PathBuf> {
    let mut folders = (other.folders)(home);
    folders.retain(|folder| is_real_dir(folder));
    folders
}

/// What there is to measure here with [`disk_other_size`].
#[tauri::command(async)]
pub fn disk_others() -> Vec<Place> {
    let mut places = Vec::new();
    if simulators::any() {
        places.push(Place::new(SIMULATORS, "Simulators"));
        places.push(Place::new(RUNTIMES, "iOS versions for simulators"));
    }
    let home = dirs::home_dir().unwrap_or_default();
    places.extend(
        OTHERS
            .iter()
            .filter(|other| !here(other, &home).is_empty())
            .map(|other| Place::new(other.id, other.name)),
    );
    places
}

/// Where all of it is.
pub(super) fn counted(home: &Path) -> Vec<PathBuf> {
    let simulators = [
        home.join("Library/Developer/CoreSimulator"),
        PathBuf::from("/Library/Developer/CoreSimulator"),
    ];
    let others = OTHERS.iter().flat_map(|other| here(other, home));
    others.chain(simulators).collect()
}

/// The bytes one of [`disk_others`] takes.
#[tauri::command]
pub async fn disk_other_size(id: String) -> Result<u64, String> {
    super::in_background(move || size(&id)).await
}

fn size(id: &str) -> Result<u64, String> {
    match id {
        SIMULATORS => Ok(simulators::all()?.iter().map(|device| device.bytes).sum()),
        RUNTIMES => {
            let said = simctl(&["runtime", "list", "-j"], Duration::from_secs(60))?;
            let listed: Value = serde_json::from_str(&said).map_err(|e| e.to_string())?;
            let all = listed.as_object().into_iter().flat_map(|o| o.values());
            Ok(all.filter_map(|one| one["sizeBytes"].as_u64()).sum())
        }
        _ => {
            let home = dirs::home_dir().ok_or("There's no home folder.")?;
            let other = OTHERS
                .iter()
                .find(|other| other.id == id)
                .ok_or_else(|| format!("lpm doesn't know {id:?}"))?;
            Ok(total(&here(other, &home), &elsewhere(other, &home)))
        }
    }
}

/// What the lines above this one already count.
fn elsewhere(other: &Other, home: &Path) -> Vec<PathBuf> {
    OTHERS
        .iter()
        .take_while(|before| before.id != other.id)
        .flat_map(|before| here(before, home))
        .collect()
}

fn total(folders: &[PathBuf], counted: &[PathBuf]) -> u64 {
    let own = |folder: &&PathBuf| !counted.iter().any(|other| folder.starts_with(other));
    folders
        .iter()
        .filter(own)
        .map(|folder| foldersize::measure(folder, counted).bytes)
        .sum()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write(path: PathBuf) -> PathBuf {
        use std::io::Write;
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        let mut file = std::fs::File::create(&path).unwrap();
        file.write_all(&[b'x'; 64 * 1024]).unwrap();
        file.sync_all().unwrap();
        path
    }

    #[test]
    fn a_folder_inside_another_counts_once() {
        let home = tempfile::tempdir().unwrap();
        let (work, copy) = (home.path().join("work"), home.path().join("work/copies/a"));
        write(work.join("a.bin"));
        write(copy.join("b.bin"));
        assert_eq!(
            outermost(vec![copy.clone(), work.clone(), work.clone()]),
            [work.clone()]
        );
        let both = total(&[work.clone()], &[]);
        let inside = total(&[copy.clone()], &[]);
        assert!(inside >= 64 * 1024);
        assert_eq!(total(&[copy.clone()], &[work.clone()]), 0);
        assert_eq!(total(&[work], &[copy]), both - inside);
    }

    #[test]
    fn every_line_has_its_own_id() {
        let mut ids: Vec<&str> = OTHERS.iter().map(|other| other.id).collect();
        ids.extend([SIMULATORS, RUNTIMES]);
        let count = ids.len();
        ids.sort_unstable();
        ids.dedup();
        assert_eq!(ids.len(), count);
    }
}
