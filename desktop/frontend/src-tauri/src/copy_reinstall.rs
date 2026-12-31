// Copies whose dependencies were removed to free space (copy_space), and the
// folders they were removed from. The copy's next Start installs them again
// before any service runs, so freeing space never leaves a copy that can't start.
use crate::config;
use crate::copy_setup::Step;
use crate::copy_space::DEPENDENCIES;
use crate::packages_back;
use crate::start_installs::Installs;
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

const FILE: &str = "reinstall.json";

/// Kept only around reading and writing the file, never across an install.
static LOCK: Mutex<()> = Mutex::new(());

type Pending = BTreeMap<String, Vec<String>>;

fn file() -> PathBuf {
    config::lpm_dir().join(FILE)
}

fn load() -> Pending {
    std::fs::read(file())
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

fn save(pending: &Pending) -> Result<(), String> {
    let path = file();
    if pending.is_empty() {
        return match std::fs::remove_file(&path) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
            _ => Ok(()),
        };
    }
    let bytes = serde_json::to_vec_pretty(pending).map_err(|e| e.to_string())?;
    crate::fsatomic::write(&path, &bytes, crate::fsatomic::Mode::Preserve(0o644))
        .map_err(|e| format!("couldn't save {FILE}: {e}"))
}

fn key(rel: &Path) -> String {
    rel.to_string_lossy().replace('\\', "/")
}

/// Note which of `going`, folders of the project in `root` about to be deleted, the
/// next Start has to install again.
pub(crate) fn remember(name: &str, root: &Path, going: &[(PathBuf, u64)]) -> Result<(), String> {
    packages_back::remember(name, root, going)?;
    let dirs: Vec<String> = going
        .iter()
        .filter(|(dir, _)| dir.file_name().is_some_and(|n| n == DEPENDENCIES))
        .filter_map(|(dir, _)| dir.parent())
        .map(key)
        .collect();
    if dirs.is_empty() {
        return Ok(());
    }
    let _guard = LOCK.lock().unwrap();
    let mut pending = load();
    let entry = pending.entry(name.to_string()).or_default();
    for dir in dirs {
        if !entry.contains(&dir) {
            entry.push(dir);
        }
    }
    save(&pending)
}

/// Whether `name`'s next Start installs its dependencies by itself.
pub(crate) fn is_pending(name: &str) -> bool {
    let _guard = LOCK.lock().unwrap();
    load().contains_key(name) || packages_back::is_pending(name)
}

/// Duplicate's Reinstall, in a copy that came without its dependencies: installing
/// them in its root and wherever `source` has some.
pub(crate) fn steps_as_in(source: &Path, copy: &Path) -> Vec<Step> {
    let dirs: Vec<String> = installed_in(source)
        .iter()
        .map(|dir| key(dir))
        .chain([String::new()])
        .filter(|dir| copy.join(dir).join("package.json").is_file())
        .collect::<std::collections::BTreeSet<_>>()
        .into_iter()
        .collect();
    install_order(copy, &dirs)
        .into_iter()
        .filter_map(|dir| {
            let command = crate::detect::package_manager_of(&dir)?.install_cmd();
            Some(Step {
                kind: crate::copy_steps::Step::Install,
                command: command.into(),
                root: dir,
                env: BTreeMap::new(),
                limit: None,
                failed: format!("{command} failed"),
            })
        })
        .collect()
}

/// The folders of `root` with a node_modules of their own, relative to it.
fn installed_in(root: &Path) -> Vec<PathBuf> {
    let mut found = Vec::new();
    let mut stack = vec![root.to_path_buf()];
    while let Some(dir) = stack.pop() {
        if dir != root && is_worktree(&dir) {
            continue;
        }
        for entry in std::fs::read_dir(&dir).into_iter().flatten().flatten() {
            let name = entry.file_name();
            if name == crate::copy_space::DEPENDENCIES {
                found.extend(dir.strip_prefix(root).map(Path::to_path_buf));
            } else if entry.file_type().is_ok_and(|t| t.is_dir())
                && !crate::copy_prune::copied_whole(&name)
                && !crate::copy_prune::is_cache(&name)
            {
                stack.push(entry.path());
            }
        }
    }
    found
}

/// A worktree kept inside the project is other work, with an install of its own.
fn is_worktree(dir: &Path) -> bool {
    crate::copy_worktrees::repository(dir).is_some() || crate::copy_worktrees::is_orphan(dir)
}

/// The folders to install in, shallowest first. A folder without a lockfile of its
/// own below another one is a workspace member that one's install already covered,
/// so it's skipped rather than installed on its own.
pub(crate) fn install_order(root: &Path, dirs: &[String]) -> Vec<PathBuf> {
    let mut sorted: Vec<&String> = dirs.iter().collect();
    sorted.sort_by_key(|d| {
        (
            d.matches('/').count() + usize::from(!d.is_empty()),
            d.as_str(),
        )
    });
    let covered = |dir: &str| {
        let above =
            |d: &str| d.is_empty() || dir.strip_prefix(d).is_some_and(|r| r.starts_with('/'));
        dirs.iter().any(|d| d != dir && above(d))
    };
    sorted
        .into_iter()
        .filter(|d| !covered(d) || crate::detect::node::lockfile_manager(&root.join(d)).is_some())
        .map(|d| {
            if d.is_empty() {
                root.to_path_buf()
            } else {
                root.join(d)
            }
        })
        .collect()
}

/// Before `name` starts: install the dependencies freeing space removed. A
/// failed install stops the start and is tried again next time.
pub(crate) fn reinstall_before_start(name: &str, installs: &Installs) -> Result<(), String> {
    if !is_pending(name) {
        return Ok(());
    }
    let root = crate::project_size::local_root(name)?;
    let why = |e| format!("Couldn't install dependencies before starting: {e}");
    install_node(name, root.as_deref(), installs).map_err(why)?;
    // After Node's, which some of them are made from.
    match root {
        Some(root) => {
            packages_back::install(name, &root, |dir, command| installs.run(dir, command))
                .map_err(why)
        }
        None => Ok(()),
    }
}

fn install_node(name: &str, root: Option<&Path>, installs: &Installs) -> Result<(), String> {
    let dirs = {
        let _guard = LOCK.lock().unwrap();
        match load().remove(name) {
            Some(dirs) => dirs,
            None => return Ok(()),
        }
    };
    if let Some(root) = root {
        for dir in install_order(root, &dirs) {
            if dir.join(DEPENDENCIES).is_dir() {
                continue;
            }
            let Some(pm) = crate::detect::package_manager_of(&dir) else {
                continue;
            };
            installs.run(&dir, pm.install_cmd())?;
        }
    }
    let _guard = LOCK.lock().unwrap();
    let mut pending = load();
    pending.remove(name);
    save(&pending)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn touch(path: &Path) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, "").unwrap();
    }

    #[test]
    fn installs_the_root_first_and_skips_workspace_members() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        touch(&root.join("website/package-lock.json"));
        let dirs = vec![
            "packages/ui".to_string(),
            String::new(),
            "website".to_string(),
        ];
        assert_eq!(
            install_order(root, &dirs),
            vec![root.to_path_buf(), root.join("website")]
        );
    }

    #[test]
    fn finds_every_folder_that_has_dependencies() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        for path in [
            "web/node_modules/a/node_modules/b/x.js",
            "desktop/app/node_modules/a/x.js",
            "web/.next/standalone/node_modules/a/x.js",
            "docs/readme.md",
        ] {
            touch(&root.join(path));
        }
        let mut found = installed_in(root);
        found.sort();
        assert_eq!(found, [Path::new("desktop/app"), Path::new("web")]);
    }

    #[test]
    fn installs_nested_folders_when_the_root_had_none() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let dirs = vec!["b".to_string(), "a/c".to_string()];
        assert_eq!(
            install_order(root, &dirs),
            vec![root.join("b"), root.join("a/c")]
        );
    }

    #[test]
    fn skips_the_members_of_a_workspace_below_the_root() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        touch(&root.join("web/pnpm-lock.yaml"));
        touch(&root.join("web/docs/package-lock.json"));
        let dirs = ["web/packages/ui", "web/docs", "website", "web"].map(String::from);
        assert_eq!(
            install_order(root, &dirs),
            ["web", "website", "web/docs"].map(|d| root.join(d))
        );
    }

    #[test]
    fn leaves_worktrees_inside_the_project_alone() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let link = |at: &str, git_dir: &Path| {
            touch(&root.join(at).join("node_modules/a/x.js"));
            std::fs::write(
                root.join(at).join(".git"),
                format!("gitdir: {}\n", git_dir.display()),
            )
            .unwrap();
        };
        let kept = root.join(".git/worktrees/fix");
        touch(&kept.join("HEAD"));
        std::fs::write(kept.join("commondir"), "../..\n").unwrap();
        link(".claude/worktrees/fix", &kept);
        link(".claude/worktrees/gone", &root.join(".git/worktrees/gone"));
        touch(&root.join(".git/modules/lib/HEAD"));
        link("lib", &root.join(".git/modules/lib"));
        assert_eq!(installed_in(root), [Path::new("lib")]);
    }
}
