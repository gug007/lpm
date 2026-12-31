//! What else fills the disk, for reading only: lpm deletes none of it from there.
//! Measured one at a time, when someone opens the list. A folder that makes a Mac
//! ask for permission isn't looked in, and one inside another counts once.
use super::simulators::{self, simctl};
use super::{docker, is_real_dir};
use crate::ttl_cache::TtlCache;
use crate::{config, foldersize, runfolder};
use serde::Serialize;
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::time::Duration;

/// Under the home folder. Not Docker Desktop's or UTM's: they keep theirs where
/// a Mac asks before another app may look.
const MACHINES: &[(&str, &str)] = &[
    (".colima", "Colima"),
    (".lima", "Lima"),
    (".local/share/containers", "Podman"),
    (".tart", "Tart"),
    ("Parallels", "Parallels"),
    ("Virtual Machines.localized", "VMware Fusion"),
    ("VirtualBox VMs", "VirtualBox"),
];
const CHATS: &[(&str, &str)] = &[
    (".claude/projects", "Claude Code"),
    (".codex/sessions", "Codex"),
    (".cursor/chats", "Cursor"),
    (".gemini/tmp", "Gemini"),
    (".local/share/opencode", "OpenCode"),
];
const NO_PARTS: &[(&str, &str)] = &[];

/// A line of the list. One with parts says what it's made of once it's unfolded.
#[derive(Debug, PartialEq, Serialize)]
pub struct Line {
    id: &'static str,
    name: &'static str,
    parts: bool,
}

/// One of the things a line counts.
#[derive(Debug, PartialEq, Serialize)]
pub struct LinePart {
    /// What to ask [`disk_other_size`] for.
    id: String,
    name: String,
    /// What is known already; the rest is measured one by one.
    bytes: Option<u64>,
    /// The project it is, by name.
    project: Option<String>,
    archived: bool,
}

impl LinePart {
    fn new(id: String, name: impl Into<String>) -> Self {
        LinePart {
            id,
            name: name.into(),
            bytes: None,
            project: None,
            archived: false,
        }
    }
}

struct Other {
    id: &'static str,
    name: &'static str,
    folders: fn(&Path) -> Vec<PathBuf>,
    /// The tools these folders are of, by the folder; empty for one that's not told apart.
    tools: &'static [(&'static str, &'static str)],
}

fn under(home: &Path, all: &[&str]) -> Vec<PathBuf> {
    all.iter().map(|rel| home.join(rel)).collect()
}

fn of_tools(home: &Path, tools: &[(&str, &str)]) -> Vec<PathBuf> {
    tools.iter().map(|(rel, _)| home.join(rel)).collect()
}

const OTHERS: &[Other] = &[
    Other {
        id: PROJECTS,
        name: "Your projects",
        folders: |_| project_folders(),
        tools: NO_PARTS,
    },
    Other {
        id: "runs",
        name: "lpm's test runs",
        folders: |_| runfolder::base().into_iter().collect(),
        tools: NO_PARTS,
    },
    Other {
        id: "emulators",
        name: "Android emulators",
        folders: |home| under(home, &[".android/avd"]),
        tools: NO_PARTS,
    },
    Other {
        id: "android",
        name: "Android tools",
        folders: |home| under(home, &["Library/Android/sdk", "Android/Sdk", ".gradle"]),
        tools: NO_PARTS,
    },
    Other {
        id: "xcode",
        name: "Xcode's files",
        folders: |home| under(home, &["Library/Developer/Xcode"]),
        tools: NO_PARTS,
    },
    Other {
        id: "machines",
        name: "Virtual machines",
        folders: |home| of_tools(home, MACHINES),
        tools: MACHINES,
    },
    Other {
        id: "chats",
        name: "Agents' chat history",
        folders: |home| of_tools(home, CHATS),
        tools: CHATS,
    },
];
const SIMULATORS: &str = "simulators";
const RUNTIMES: &str = "runtimes";
const PROJECTS: &str = "projects";

fn project_folders() -> Vec<PathBuf> {
    outermost(projects().into_iter().map(|(_, root)| root).collect())
}

/// The projects the unfolded line shows, as each is then measured on its own.
static LISTED: TtlCache<(), Vec<(String, PathBuf)>> = TtlCache::new(Duration::from_secs(60));

/// Every project here with its folder, archived ones and copies too. Of two in the
/// same folder, the first stands for both.
fn projects() -> Vec<(String, PathBuf)> {
    let mut found: Vec<(String, PathBuf)> = Vec::new();
    for name in config::try_project_names().unwrap_or_default() {
        let root = crate::project_size::local_root(&name).ok().flatten();
        let Some(root) = root.and_then(|root| dunce::canonicalize(root).ok()) else {
            continue;
        };
        if !found.iter().any(|(_, other)| *other == root) {
            found.push((name, root));
        }
    }
    found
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
pub fn disk_others() -> Vec<Line> {
    let line = |id, name| Line {
        id,
        name,
        parts: false,
    };
    let mut lines = Vec::new();
    if simulators::any() {
        lines.push(line(SIMULATORS, "Simulators"));
        lines.push(line(RUNTIMES, "iOS versions for simulators"));
    }
    let home = dirs::home_dir().unwrap_or_default();
    let found = OTHERS.iter().filter(|o| !here(o, &home).is_empty());
    lines.extend(found.map(|other| Line {
        parts: other.id == PROJECTS || !other.tools.is_empty(),
        ..line(other.id, other.name)
    }));
    // Its data may be in a machine that is counted already.
    if docker::is_running_outside(&of_tools(&home, MACHINES)) {
        lines.push(Line {
            parts: true,
            ..line(docker::PLACE, "Docker")
        });
    }
    lines
}

/// What one of [`disk_others`] is made of, each thing counted once.
#[tauri::command]
pub async fn disk_other_parts(id: String) -> Result<Vec<LinePart>, String> {
    super::in_background(move || parts(&id)).await
}

fn parts(id: &str) -> Result<Vec<LinePart>, String> {
    let part_id = |of: &str| format!("{id}/{of}");
    if id == docker::PLACE {
        let sizes = docker::stored()?.into_iter();
        return Ok(sizes
            .map(|(name, bytes)| LinePart {
                bytes: Some(bytes),
                ..LinePart::new(part_id(name), name)
            })
            .collect());
    }
    if id == PROJECTS {
        let archived = crate::project_archive::hidden_names();
        let part = |(name, _): (String, PathBuf)| LinePart {
            archived: archived.contains(&name),
            project: Some(name.clone()),
            ..LinePart::new(part_id(&name), config::project_display_name(&name))
        };
        let listed = projects();
        LISTED.keep((), listed.clone());
        return Ok(listed.into_iter().map(part).collect());
    }
    let home = dirs::home_dir().ok_or("There's no home folder.")?;
    let other = other(id)?;
    let is_here = |(rel, _): &&(&str, &str)| is_real_dir(&home.join(rel));
    let own = other.tools.iter().filter(is_here);
    Ok(own.map(|(rel, name)| LinePart::new(part_id(rel), *name)).collect())
}

fn other(id: &str) -> Result<&'static Other, String> {
    let found = OTHERS.iter().find(|other| other.id == id);
    found.ok_or_else(|| format!("lpm doesn't know {id:?}"))
}

/// What the project in `root` takes without the ones of `all` inside it.
fn own_size(root: &Path, all: &[PathBuf]) -> u64 {
    let inside = all.iter().filter(|other| *other != root && other.starts_with(root));
    foldersize::measure(root, &inside.cloned().collect::<Vec<_>>()).bytes
}

/// What the part `which` of a line takes, without what other lines or parts count.
fn part_size(id: &str, which: &str) -> Result<u64, String> {
    let gone = || format!("{which} isn't there any more.");
    if id == PROJECTS {
        let all = LISTED.get_or((), projects);
        let root = all.iter().find(|(name, _)| name == which);
        let (_, root) = root.ok_or_else(gone)?;
        let roots: Vec<PathBuf> = all.iter().map(|(_, root)| root.clone()).collect();
        return Ok(own_size(root, &roots));
    }
    let home = dirs::home_dir().ok_or("There's no home folder.")?;
    let other = other(id)?;
    let is_own = |(rel, _): &&(&str, &str)| *rel == which;
    let (rel, _) = other.tools.iter().find(is_own).ok_or_else(gone)?;
    Ok(total(&[home.join(rel)], &elsewhere(other, &home)))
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

/// The bytes one of [`disk_others`] or [`disk_other_parts`] takes.
#[tauri::command]
pub async fn disk_other_size(id: String) -> Result<u64, String> {
    super::in_background(move || size(&id)).await
}

fn size(id: &str) -> Result<u64, String> {
    if let Some((id, which)) = id.split_once('/') {
        return part_size(id, which);
    }
    match id {
        docker::PLACE => Ok(docker::stored()?.iter().map(|(_, bytes)| bytes).sum()),
        SIMULATORS => Ok(simulators::all()?.iter().map(|device| device.bytes).sum()),
        RUNTIMES => {
            let said = simctl(&["runtime", "list", "-j"], Duration::from_secs(60))?;
            let listed: Value = serde_json::from_str(&said).map_err(|e| e.to_string())?;
            let all = listed.as_object().into_iter().flat_map(|o| o.values());
            Ok(all.filter_map(|one| one["sizeBytes"].as_u64()).sum())
        }
        _ => {
            let home = dirs::home_dir().ok_or("There's no home folder.")?;
            let other = other(id)?;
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
        ids.extend([SIMULATORS, RUNTIMES, docker::PLACE]);
        let count = ids.len();
        ids.sort_unstable();
        ids.dedup();
        assert_eq!(ids.len(), count);
    }

    #[test]
    fn a_line_is_the_sum_of_its_projects() {
        let home = tempfile::tempdir().unwrap();
        let web = home.path().join("web");
        let copy = web.join("copies/a");
        let deeper = copy.join("inner");
        let api = home.path().join("api");
        for dir in [&web, &copy, &deeper, &api] {
            write(dir.join("a.bin"));
        }
        let all = [web, copy, deeper, api];
        let own: Vec<u64> = all.iter().map(|root| own_size(root, &all)).collect();
        assert!(own.iter().all(|bytes| (64 * 1024..128 * 1024).contains(bytes)), "{own:?}");
        assert_eq!(own.iter().sum::<u64>(), total(&outermost(all.to_vec()), &[]));
    }

    #[test]
    fn a_machine_and_a_chat_history_are_of_a_tool() {
        for id in ["machines", "chats"] {
            let tools = other(id).unwrap().tools;
            assert!(!tools.is_empty());
            assert!(tools.iter().all(|(rel, name)| !rel.is_empty() && !name.is_empty()));
        }
        assert!(part_size("chats", ".ssh").is_err());
        assert!(other("everything").is_err());
    }
}
