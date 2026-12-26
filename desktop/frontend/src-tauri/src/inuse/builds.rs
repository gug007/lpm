//! Whether a build folder is needed while its project is in use. An agent in one
//! part of a project doesn't need what an old build left in another; a program
//! that works where the folder is made does, and so does one that runs from it.
//! Windows doesn't say where a program works, so there every use of the project
//! counts.
use std::collections::HashSet;
use std::path::{Path, PathBuf};

/// Work on any folder below the one they were started in: they build what they are
/// pointed at, or give all of it to a container.
#[cfg(unix)]
const REACH_DOWN: &[&str] = &[
    "bazel",
    "cargo",
    "cmake",
    "docker",
    "docker-compose",
    "dotnet",
    "gmake",
    "java",
    "just",
    "make",
    "nerdctl",
    "ninja",
    "podman",
];

/// What one build made. Its folders are in the project's resolved one.
#[cfg_attr(windows, allow(dead_code))]
pub(crate) struct Build {
    /// Where the tool that makes it runs.
    pub home: PathBuf,
    pub folders: Vec<PathBuf>,
    /// Read all the time by a server, which may have started further up.
    pub is_served: bool,
}

/// The programs that work in a project or run from it, listed once for all its
/// builds: finding out where each one is takes a while.
#[cfg_attr(windows, allow(dead_code))]
pub(crate) struct Around(Vec<Program>);

#[cfg_attr(windows, allow(dead_code))]
struct Program {
    runs: Option<PathBuf>,
    /// The folder it works in, and what it's called.
    works: Option<(PathBuf, String)>,
}

#[cfg(unix)]
impl Around {
    /// The ones in the project in `root`, which is resolved. `agents` don't count,
    /// though what they started does.
    pub(super) fn of(root: &Path, agents: &HashSet<i32>) -> Result<Self, String> {
        use super::programs::{counted, others};
        use crate::deletable::within;
        use crate::procpath;
        let here = |path: PathBuf| Some(root.join(within(root, &path)?));
        let program = |pid: i32| Program {
            runs: procpath::program(pid).and_then(here),
            works: (procpath::folder(pid).and_then(here)).and_then(|at| Some((at, counted(pid)?))),
        };
        Ok(Around(others(agents)?.into_iter().map(program).collect()))
    }

    pub(crate) fn need(&self, build: &Build) -> bool {
        self.0.iter().any(|program| program.needs(build))
    }

    /// Whether a program runs from one of `paths`.
    pub(crate) fn runs_from(&self, paths: &[PathBuf]) -> bool {
        self.0.iter().any(|program| program.runs_from(paths))
    }
}

#[cfg(windows)]
impl Around {
    pub(super) fn of(_: &Path, _: &HashSet<i32>) -> Result<Self, String> {
        Ok(Around(Vec::new()))
    }

    pub(crate) fn need(&self, _: &Build) -> bool {
        true
    }

    /// Windows itself refuses to delete a program that runs.
    pub(crate) fn runs_from(&self, _: &[PathBuf]) -> bool {
        false
    }
}

#[cfg(unix)]
impl Program {
    fn runs_from(&self, paths: &[PathBuf]) -> bool {
        let is_in = |runs: &PathBuf| paths.iter().any(|path| runs.starts_with(path));
        self.runs.as_ref().is_some_and(is_in)
    }

    fn needs(&self, build: &Build) -> bool {
        if self.runs_from(&build.folders) {
            return true;
        }
        self.works.as_ref().is_some_and(|(at, name)| {
            at.starts_with(&build.home)
                || (build.home.starts_with(at)
                    && (build.is_served || REACH_DOWN.contains(&name.as_str())))
        })
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::super::programs::tests::{run_in, until};
    use super::*;

    fn build(root: &Path, folder: &str, is_served: bool) -> Build {
        let folder = root.join(folder);
        std::fs::create_dir_all(&folder).unwrap();
        Build {
            home: folder.parent().unwrap().to_path_buf(),
            folders: vec![folder],
            is_served,
        }
    }

    #[test]
    fn a_program_needs_the_builds_of_the_folder_it_works_in() {
        let dir = tempfile::tempdir().unwrap();
        let root = dunce::canonicalize(dir.path()).unwrap();
        let core = build(&root, "core/target", false);
        let web = build(&root, "web/.next", true);
        let top = build(&root, "target", false);
        std::fs::create_dir_all(root.join("core/src")).unwrap();
        let used =
            |build: &Build, agents: &HashSet<i32>| Around::of(&root, agents).unwrap().need(build);
        let nobody = HashSet::new();
        assert!([&core, &web, &top].iter().all(|b| !used(b, &nobody)));

        let deep = run_in(&root.join("core/src"), "sleep", &["60"]);
        until(&root.join("core"), &["sleep"]);
        assert!(used(&core, &nobody) && used(&top, &nobody) && !used(&web, &nobody));
        let agent = HashSet::from([deep.0.id() as i32]);
        assert!(!used(&core, &agent));
        drop(deep);

        let _server = run_in(&root, "sleep", &["60"]);
        until(&root, &["sleep"]);
        assert!(used(&web, &nobody) && used(&top, &nobody) && !used(&core, &nobody));
    }

    #[test]
    fn a_program_that_runs_from_a_build_needs_it_wherever_it_works() {
        let dir = tempfile::tempdir().unwrap();
        let root = dunce::canonicalize(dir.path()).unwrap();
        let core = build(&root, "core/target", false);
        let app = core.folders[0].join("app");
        let sleep = ["/bin/sleep", "/usr/bin/sleep"].map(Path::new);
        std::fs::copy(sleep.iter().find(|p| p.is_file()).unwrap(), &app).unwrap();
        let elsewhere = tempfile::tempdir().unwrap();
        let running = run_in(elsewhere.path(), &app.to_string_lossy(), &["60"]);
        let pid = running.0.id() as i32;
        let real = dunce::canonicalize(&app).unwrap();
        for _ in 0..500 {
            if crate::procpath::program(pid).as_ref() == Some(&real) {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
        // One look for all: macOS soon stops a copy of its own programs.
        let around = || Around::of(&root, &HashSet::new()).unwrap();
        let now = around();
        assert!(now.need(&core));
        assert!(now.runs_from(std::slice::from_ref(&app)));
        assert!(!now.runs_from(&[core.folders[0].join("other")]));
        drop(running);
        assert!(!around().need(&core));
    }
}
