//! A project's builds, each on its own: which folders go together, and what works
//! where they are made. One Gradle or .NET build fills a folder in every module,
//! and Python leaves its caches all over a project; everything else is a folder of
//! its own.
use crate::{copy_space, inuse, rebuildable};
use std::path::{Path, PathBuf};

const PYTHON: &str = "__pycache__";
const UNITY: &str = "Library";

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Build {
    /// What names it in its project, `/`-separated: "core/target".
    pub key: String,
    /// Where the tool that fills it runs, relative to the project.
    pub home: PathBuf,
    /// Relative to the project, too.
    pub folders: Vec<PathBuf>,
}

impl Build {
    /// The same for the project in `root`.
    pub fn in_project(&self, root: &Path) -> inuse::Build {
        inuse::Build {
            home: root.join(&self.home),
            folders: self
                .folders
                .iter()
                .map(|folder| root.join(folder))
                .collect(),
            is_served: self.is_served(),
        }
    }

    /// Whether making it again takes so long that only the owner may pick it.
    pub fn is_slow(&self) -> bool {
        let is_unity = |folder: &PathBuf| folder.file_name().is_some_and(|name| name == UNITY);
        self.folders.iter().any(is_unity)
    }

    /// Whether a server or an interpreter may read from it all the time it runs.
    fn is_served(&self) -> bool {
        self.folders.iter().any(|folder| {
            let name = folder.file_name().and_then(|name| name.to_str());
            name.is_some_and(copy_space::is_cache)
        })
    }
}

/// The builds that `folders`, relative to `root`, belong to.
pub(super) fn of(root: &Path, folders: impl IntoIterator<Item = PathBuf>) -> Vec<Build> {
    let mut all: Vec<Build> = Vec::new();
    for folder in folders {
        let (key, home) = place(root, &folder);
        match all.iter_mut().find(|build| build.key == key) {
            Some(build) => build.folders.push(folder),
            None => all.push(Build {
                key,
                home,
                folders: vec![folder],
            }),
        }
    }
    all
}

fn place(root: &Path, folder: &Path) -> (String, PathBuf) {
    let parent = folder.parent().unwrap_or(Path::new(""));
    match folder.file_name().and_then(|name| name.to_str()) {
        Some(PYTHON) => (PYTHON.into(), PathBuf::new()),
        Some("build" | ".gradle") => {
            let home = gradle_home(root, parent);
            (written(&home.join("build")), home)
        }
        Some("bin" | "obj") => {
            let home = dotnet_home(root, parent);
            (written(&home.join("bin")), home)
        }
        Some(UNITY | "Temp") => (written(&parent.join(UNITY)), parent.to_path_buf()),
        _ => (written(folder), parent.to_path_buf()),
    }
}

/// The outermost folder around `module` with settings for a whole Gradle build.
fn gradle_home(root: &Path, module: &Path) -> PathBuf {
    let is_whole = |dir: &&Path| {
        let at = root.join(dir);
        ["settings.gradle", "settings.gradle.kts"]
            .iter()
            .any(|file| at.join(file).is_file())
    };
    let home = module.ancestors().filter(is_whole).last();
    home.unwrap_or(module).to_path_buf()
}

/// The outermost folder around `project` with a solution that builds many.
fn dotnet_home(root: &Path, project: &Path) -> PathBuf {
    let is_whole = |dir: &&Path| rebuildable::holds_file(&root.join(dir), &["sln", "slnx"]);
    let home = project.ancestors().filter(is_whole).last();
    home.unwrap_or(project).to_path_buf()
}

fn written(path: &Path) -> String {
    path.to_string_lossy().replace('\\', "/")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rebuildable::tests::write;

    #[test]
    fn folders_one_build_fills_go_together_and_the_rest_on_their_own() {
        let dir = tempfile::tempdir().unwrap();
        for file in [
            "android/settings.gradle.kts",
            "android/app/build.gradle",
            "tools/build.gradle",
            "net/All.sln",
        ] {
            write(dir.path(), file);
        }
        let folders = [
            "core/target",
            "android/.gradle",
            "android/app/build",
            "tools/build",
            "web/.next",
            "py/__pycache__",
            "py/deep/__pycache__",
            "net/api/bin",
            "net/api/obj",
            "net/core/obj",
            "tool/bin",
            "game/Library",
            "game/Temp",
        ];
        let builds = of(dir.path(), folders.map(PathBuf::from));
        let said: Vec<(&str, &Path, usize)> = builds
            .iter()
            .map(|b| (b.key.as_str(), b.home.as_path(), b.folders.len()))
            .collect();
        assert_eq!(
            said,
            [
                ("core/target", Path::new("core"), 1),
                ("android/build", Path::new("android"), 2),
                ("tools/build", Path::new("tools"), 1),
                ("web/.next", Path::new("web"), 1),
                ("__pycache__", Path::new(""), 2),
                ("net/bin", Path::new("net"), 3),
                ("tool/bin", Path::new("tool"), 1),
                ("game/Library", Path::new("game"), 2),
            ]
        );
        let slow: Vec<&str> = builds
            .iter()
            .filter(|b| b.is_slow())
            .map(|b| b.key.as_str())
            .collect();
        assert_eq!(slow, ["game/Library"]);
        let served: Vec<bool> = builds.iter().map(Build::is_served).collect();
        assert_eq!(served[..5], [false, false, false, true, true]);
        assert!(!served[5..].contains(&true));
    }

    #[test]
    fn a_build_at_the_top_is_named_after_its_folder() {
        let dir = tempfile::tempdir().unwrap();
        write(dir.path(), "settings.gradle");
        let builds = of(dir.path(), ["target", "app/build"].map(PathBuf::from));
        let keys: Vec<&str> = builds.iter().map(|b| b.key.as_str()).collect();
        assert_eq!(keys, ["target", "build"]);
        assert!(builds.iter().all(|b| b.home == Path::new("")));
    }
}
