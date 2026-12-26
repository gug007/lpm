use super::*;
use std::cell::RefCell;

fn write(root: &Path, rel: &str, text: &str) {
    let path = root.join(rel);
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, text).unwrap();
}

/// An environment in `root` with these packages in it.
fn venv(root: &Path, packages: &[&str]) -> PathBuf {
    write(root, ".venv/pyvenv.cfg", "home = /usr/bin");
    for package in ["pip-26.0", "six-1.17.0"].iter().chain(packages) {
        let info = format!(".venv/lib/python3.14/site-packages/{package}.dist-info/METADATA");
        write(root, &info, "");
    }
    root.join(VENV)
}

const UV_LOCK: &str = r#"
version = 1

[[package]]
name = "demo-app"
version = "0.1.0"
source = { editable = "." }
dependencies = [
    { name = "requests", extra = ["socks"], marker = "python_full_version >= '3.10'" },
    { name = "six" },
]

[package.optional-dependencies]
x = [{ name = "toml" }]

[package.dev-dependencies]
dev = [{ name = "iniconfig" }]
docs = [{ name = "ruff" }]

[[package]]
name = "requests"
version = "2.34.2"
source = { registry = "https://pypi.org/simple" }
dependencies = [{ name = "certifi" }]

[package.optional-dependencies]
socks = [{ name = "pysocks" }]
slow = [{ name = "chardet" }]

[[package]]
name = "certifi"
[[package]]
name = "pysocks"
[[package]]
name = "chardet"
[[package]]
name = "iniconfig"
[[package]]
name = "ruff"
[[package]]
name = "six"
[[package]]
name = "toml"
"#;

#[test]
fn an_environment_of_uv_comes_back_by_its_lock_file_or_not_at_all() {
    let how_with = |packages: &[&str]| {
        let dir = tempfile::tempdir().unwrap();
        write(dir.path(), "uv.lock", UV_LOCK);
        how(&venv(dir.path(), packages))
    };
    let usual = [
        "Demo_App-0.1.0",
        "requests-2.34.2",
        "certifi-2026.11.20",
        "PySocks-1.7.1",
        "iniconfig-2.3.1",
    ];
    assert_eq!(how_with(&usual), Some(How::Uv));
    assert_eq!(how_with(&["toml-0.10.2"]), Some(How::UvAll));
    assert_eq!(how_with(&["ruff-0.17.8"]), Some(How::UvAll));
    assert_eq!(how_with(&["chardet-5.2.0"]), Some(How::UvAll));
    assert_eq!(how_with(&["ipython-9.8.0"]), None, "installed by hand");
}

#[test]
fn an_environment_without_a_lock_file_stays() {
    let dir = tempfile::tempdir().unwrap();
    let venv = venv(dir.path(), &[]);
    assert_eq!(how(&venv), None);
    write(dir.path(), "requirements.txt", "six");
    assert_eq!(how(&venv), None);
    write(dir.path(), "uv.lock", "not a [lock file");
    assert_eq!(how(&venv), None);
}

#[test]
fn poetry_pdm_and_pipenv_bring_theirs_back_too() {
    let lock = "[[package]]\nname = \"six\"\n\n[[package]]\nname = \"typing-extensions\"\n";
    let with = |files: &[(&str, &str)], packages: &[&str]| {
        let dir = tempfile::tempdir().unwrap();
        files
            .iter()
            .for_each(|(file, text)| write(dir.path(), file, text));
        how(&venv(dir.path(), packages))
    };
    let own = ("pyproject.toml", "[tool.poetry]\nname = \"My.App\"\n");
    let packages = ["typing_extensions-4.15.0", "my_app-1.0"];
    let poetry = ("poetry.lock", lock);
    assert_eq!(with(&[own, poetry], &packages), Some(How::Poetry));
    assert_eq!(with(&[own, poetry], &["ipython-9.8.0"]), None);
    let extras = format!("{}\n[tool.poetry.extras]\nx = [\"six\"]\n", own.1);
    let extras = ("pyproject.toml", extras.as_str());
    assert_eq!(with(&[extras, poetry], &packages), Some(How::PoetryAll));
    let group = format!("{}\n[tool.poetry.group.docs]\noptional = true\n", own.1);
    assert_eq!(with(&[("pyproject.toml", &group), poetry], &packages), None);

    let pdm = "[project]\nname = \"my-app\"\n";
    let files = [("pyproject.toml", pdm), ("pdm.lock", lock)];
    assert_eq!(with(&files, &packages), Some(How::Pdm));

    let pipenv = r#"{"default": {"six": {}}, "develop": {"Typing_Extensions": {}}}"#;
    let files = [("Pipfile.lock", pipenv)];
    assert_eq!(with(&files, &packages[..1]), Some(How::Pipenv));
    assert_eq!(with(&files, &packages), None);
}

#[test]
fn pods_come_back_only_as_their_lock_file_says() {
    let dir = tempfile::tempdir().unwrap();
    let pods = dir.path().join(PODS);
    write(dir.path(), "Podfile", "pod 'A'");
    write(dir.path(), "Pods/Manifest.lock", "PODS:\n  - A (1.0)\n");
    assert_eq!(how(&pods), None);
    write(dir.path(), "Podfile.lock", "PODS:\n  - A (1.1)\n");
    assert_eq!(how(&pods), None);
    write(dir.path(), "Podfile.lock", "PODS:\n  - A (1.0)\n");
    assert_eq!(how(&pods), Some(How::Pods));
    write(
        dir.path(),
        "Gemfile.lock",
        "GEM\n  specs:\n    cocoapods (1.16.2)\n",
    );
    assert_eq!(how(&pods), Some(How::BundledPods));
}

#[test]
#[ignore = "sets LPM_DIR for the whole process: run it alone"]
fn what_was_removed_is_installed_once_before_the_next_start() {
    let base = tempfile::tempdir().unwrap();
    std::env::set_var(crate::config::DIR_ENV, base.path().join("lpm"));
    crate::config::ensure_dirs().unwrap();
    let root = base.path().join("app");
    write(&root, "ios/Podfile", "pod 'A'");
    write(&root, "ios/Podfile.lock", "x");
    write(&root, "ios/Pods/Manifest.lock", "x");
    write(&root, "api/pyproject.toml", "");
    write(&root, "api/uv.lock", UV_LOCK);
    venv(&root.join("api"), &[]);
    let going = ["node_modules", "ios/Pods", "api/.venv"].map(|f| (PathBuf::from(f), 1));
    remember("app", &root, &going).unwrap();
    remember("app", &root, &going).unwrap();
    assert!(is_pending("app") && !is_pending("web"));
    for folder in ["ios/Pods", "api/.venv"] {
        std::fs::remove_dir_all(root.join(folder)).unwrap();
    }

    let ran = RefCell::new(Vec::new());
    let run = |dir: &Path, command: &str| {
        let dir = dir.strip_prefix(&root).unwrap().to_string_lossy();
        ran.borrow_mut().push(format!("{dir}: {command}"));
        match command == "uv sync" && ran.borrow().len() < 3 {
            true => Err("no network".to_string()),
            false => Ok(()),
        }
    };
    assert!(install("app", &root, run).is_err() && is_pending("app"));
    std::fs::create_dir(root.join("ios/Pods")).unwrap();
    install("app", &root, run).unwrap();
    assert!(!is_pending("app"));
    let ran = ran.into_inner();
    assert_eq!(ran, ["ios: pod install", "api: uv sync", "api: uv sync"]);
}
