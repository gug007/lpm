//! The project's setup script in the folder a command's code lands in (runfolder.rs),
//! here or on another computer. What git ignores isn't sent, so the installed
//! packages are missing there the first time, and old once the list of them
//! changes: the script copies of the project run when they are made
//! (copy_scripts.rs) puts them there. It runs again only then.
use crate::git::git_out;
use crate::ignoredhost::str_arg;
use crate::runfolder::Sent;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

/// In the folder's `.git`, for each project in the code: the key of the setup it
/// last had. There it is out of the code's way and goes when the folder does.
const DONE: &str = "lpm-setup-";

/// The files that say which packages a project installs.
const PACKAGE_LISTS: [&str; 18] = [
    "package-lock.json",
    "npm-shrinkwrap.json",
    "yarn.lock",
    "pnpm-lock.yaml",
    "bun.lock",
    "bun.lockb",
    "Cargo.lock",
    "Gemfile.lock",
    "Podfile.lock",
    "Package.resolved",
    "poetry.lock",
    "uv.lock",
    "Pipfile.lock",
    "requirements.txt",
    "composer.lock",
    "mix.lock",
    "pubspec.lock",
    "go.sum",
];

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Setup {
    pub(crate) command: String,
    /// The script and the package lists it ran for.
    key: String,
    project: String,
    /// Where in the code the project is, `/`-separated.
    sub: String,
    /// The user's own folder of the project on the computer it runs on, if there is one.
    pub(crate) original: Option<PathBuf>,
}

impl Setup {
    /// What `project`'s copies run when they are made, for the code `sent` of the
    /// repository at `root`. None when it has no script, or isn't in there.
    pub(crate) fn of(project: &str, root: &str, sent: &Sent) -> Option<Setup> {
        let (original, command) = crate::copy_scripts::setup_command(project)?;
        let (own, _) = crate::config::project_root(project).ok()?;
        Some(Setup {
            key: key(&command, root, sent.target())?,
            command,
            project: project.to_string(),
            sub: inside(Path::new(root), Path::new(&own))?,
            original: Some(original),
        })
    }

    /// As the computer the command runs on gets it, in `agentExec`'s `work`.
    pub(crate) fn frame(&self) -> Value {
        json!({ "command": self.command, "key": self.key, "project": self.project,
            "sub": self.sub })
    }

    /// `original` is the user's own folder of the code, if there is one here.
    pub(crate) fn from_frame(
        v: &Value,
        original: impl FnOnce() -> Option<PathBuf>,
    ) -> Option<Self> {
        let sub = str_arg(v, "sub");
        let command = str_arg(v, "command");
        let usable = !command.trim().is_empty()
            && (sub.is_empty() || crate::ignoredpath::clean_rel(sub).is_ok());
        usable.then(|| Setup {
            command: command.to_string(),
            key: str_arg(v, "key").to_string(),
            project: str_arg(v, "project").to_string(),
            sub: sub.to_string(),
            original: original()
                .map(|root| if sub.is_empty() { root } else { root.join(sub) })
                .filter(|project| project.is_dir()),
        })
    }

    /// Whether `folder` hasn't had it yet, or had another one.
    pub(crate) fn is_due(&self, folder: &Path) -> bool {
        let last = std::fs::read_to_string(self.done_file(folder));
        last.ok().as_ref() != Some(&self.key)
    }

    /// It runs in `folder` now. One that fails halfway undoes what the last did.
    pub(crate) fn begins(&self, folder: &Path) {
        let _ = std::fs::remove_file(self.done_file(folder));
    }

    /// It worked in `folder`.
    pub(crate) fn is_done(&self, folder: &Path) {
        let _ = std::fs::write(self.done_file(folder), &self.key);
    }

    fn done_file(&self, folder: &Path) -> PathBuf {
        let project = hex::encode(&Sha256::digest(&self.sub)[..8]);
        folder.join(".git").join(format!("{DONE}{project}"))
    }

    /// Where in `folder` it runs.
    pub(crate) fn runs_in(&self, folder: &Path) -> PathBuf {
        if self.sub.is_empty() {
            folder.to_path_buf()
        } else {
            folder.join(&self.sub)
        }
    }

    /// What it gets beside the shell's own environment, as in a copy. The name is
    /// its own as well: a script may make, or first delete, a database called that.
    pub(crate) fn env(&self) -> BTreeMap<&'static str, String> {
        let mut env = BTreeMap::from([("LPM_PROJECT_NAME", format!("{}-run", self.project))]);
        if let Some(original) = &self.original {
            env.insert("LPM_ORIGINAL_ROOT", original.to_string_lossy().into_owned());
        }
        env
    }

    pub(crate) fn said(&self) -> String {
        format!("Running the project's setup script first: {}", self.command)
    }
}

pub(crate) const FAILED: &str =
    "The setup script failed, so this may too. It runs again next time.";

/// `project` as a path from `root`, None when it isn't in there.
fn inside(root: &Path, project: &Path) -> Option<String> {
    let real = |path: &Path| std::fs::canonicalize(path).ok();
    let (root, project) = (real(root)?, real(project)?);
    let parts = project.strip_prefix(root).ok()?.components();
    let parts: Vec<_> = parts
        .map(|part| part.as_os_str().to_string_lossy().into_owned())
        .collect();
    Some(parts.join("/"))
}

fn key(command: &str, root: &str, commit: &str) -> Option<String> {
    let files = git_out(root, &["ls-tree", "-r", "-z", commit]).ok()?;
    let mut hash = Sha256::new();
    hash.update(command);
    for file in files.split('\0').filter(|file| is_package_list(file)) {
        hash.update("\0");
        hash.update(file);
    }
    Some(hex::encode(hash.finalize()))
}

/// Whether `entry`, a line of `ls-tree` with what the file holds in it, is one.
fn is_package_list(entry: &str) -> bool {
    let name = entry.rsplit(['/', '\t']).next().unwrap_or_default();
    PACKAGE_LISTS.contains(&name)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn repo(files: &[(&str, &str)]) -> (tempfile::TempDir, String) {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().to_string_lossy().into_owned();
        git_out(&root, &["init", "-q"]).unwrap();
        commit(&root, files);
        (dir, root)
    }

    fn commit(root: &str, files: &[(&str, &str)]) {
        for (path, text) in files {
            let file = Path::new(root).join(path);
            std::fs::create_dir_all(file.parent().unwrap()).unwrap();
            std::fs::write(file, text).unwrap();
        }
        git_out(root, &["add", "-A"]).unwrap();
        let who = ["-c", "user.name=t", "-c", "user.email=t@t"];
        let args = [&who[..], &["commit", "-q", "-m", "x"]].concat();
        git_out(root, &args).unwrap();
    }

    #[test]
    fn it_runs_again_only_when_the_packages_or_the_script_change() {
        let (_dir, root) = repo(&[("web/package-lock.json", "1"), ("a.txt", "1")]);
        let now = || key("npm ci", &root, "HEAD").unwrap();
        let first = now();
        commit(&root, &[("a.txt", "2"), ("web/package.json", "2")]);
        assert_eq!(now(), first, "other files don't count");
        assert_ne!(key("npm i", &root, "HEAD").unwrap(), first);
        commit(&root, &[("web/package-lock.json", "2")]);
        assert_ne!(now(), first);
    }

    #[test]
    fn a_folder_has_it_once_until_the_key_changes() {
        let dir = tempfile::tempdir().unwrap();
        let folder = dir.path().join("app");
        std::fs::create_dir_all(folder.join(".git")).unwrap();
        let mut setup = Setup {
            command: "npm ci".into(),
            key: "k1".into(),
            project: "app".into(),
            sub: String::new(),
            original: None,
        };
        assert!(setup.is_due(&folder));
        setup.is_done(&folder);
        assert!(!setup.is_due(&folder));
        setup.begins(&folder);
        assert!(setup.is_due(&folder), "until it worked again");
        setup.is_done(&folder);
        setup.sub = "apps/api".into();
        assert!(setup.is_due(&folder), "another project in the same code");
        setup.sub = String::new();
        setup.key = "k2".into();
        assert!(setup.is_due(&folder));
    }

    #[test]
    fn another_computer_runs_it_where_the_project_is_in_the_code() {
        let (_dir, root) = repo(&[("apps/web/a.txt", "1")]);
        let web = Path::new(&root).join("apps/web");
        assert_eq!(inside(Path::new(&root), &web).unwrap(), "apps/web");
        assert_eq!(inside(Path::new(&root), Path::new(&root)).unwrap(), "");
        assert!(inside(&web, Path::new(&root)).is_none(), "outside the code");
        let sent = Setup {
            command: "npm ci".into(),
            key: "k".into(),
            project: "web".into(),
            sub: "apps/web".into(),
            original: Some("/here/web".into()),
        };
        let there = Setup::from_frame(&sent.frame(), || Some(root.clone().into())).unwrap();
        assert_eq!(
            there.runs_in(Path::new("/runs/x")),
            Path::new("/runs/x/apps/web")
        );
        assert_eq!(there.original.as_deref(), Some(&*web));
        assert_eq!(there.env()["LPM_ORIGINAL_ROOT"], web.to_string_lossy());
        assert_eq!(
            there.env()["LPM_PROJECT_NAME"],
            "web-run",
            "not the project's own"
        );
        assert_eq!(there.key, "k");
        let mut bad = sent.frame();
        bad["sub"] = json!("../..");
        assert!(Setup::from_frame(&bad, || None).is_none());
        assert!(Setup::from_frame(&Value::Null, || None).is_none());
    }
}
