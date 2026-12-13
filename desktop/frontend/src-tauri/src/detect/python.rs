//! Django (and its Celery worker), FastAPI, Flask, Streamlit, Gradio and
//! MkDocs, run through the environment the folder carries (a `.venv`, uv,
//! poetry, pipenv) so the command works without activating anything first.

use super::{has, read, Candidate};
use std::path::Path;

enum Runner {
    Venv(&'static str),
    Uv,
    Poetry,
    Pipenv,
    Plain,
}

impl Runner {
    fn detect(dir: &Path) -> Self {
        for venv in [".venv", "venv"] {
            if has(&dir.join(venv), "bin/python") {
                return Self::Venv(venv);
            }
        }
        if has(dir, "uv.lock") {
            Self::Uv
        } else if has(dir, "poetry.lock") {
            Self::Poetry
        } else if has(dir, "Pipfile") {
            Self::Pipenv
        } else {
            Self::Plain
        }
    }

    fn wrap(&self, tool: &str, args: &str) -> String {
        match self {
            Self::Venv(venv) => format!("{venv}/bin/{tool} {args}"),
            Self::Uv => format!("uv run {tool} {args}"),
            Self::Poetry => format!("poetry run {tool} {args}"),
            Self::Pipenv => format!("pipenv run {tool} {args}"),
            Self::Plain if tool == "python" => format!("python3 {args}"),
            Self::Plain => format!("{tool} {args}"),
        }
    }
}

pub(crate) fn scan(dir: &Path) -> Vec<Candidate> {
    let runner = Runner::detect(dir);
    let deps = declared_deps(dir);
    if has(dir, "manage.py") {
        let cmd = runner.wrap("python", "manage.py runserver");
        let mut out = vec![Candidate::new("web", cmd, "django")];
        if let Some(app) = celery_app(dir, &deps) {
            let cmd = runner.wrap("celery", &format!("-A {app} worker -l info"));
            out.push(Candidate::new("worker", cmd, "django"));
        }
        return out;
    }
    app(dir, &runner, &deps).into_iter().collect()
}

fn app(dir: &Path, runner: &Runner, deps: &str) -> Option<Candidate> {
    let entry = |files: &[&'static str]| files.iter().copied().find(|f| has(dir, f));
    if deps.contains("fastapi") {
        if let Some(module) = asgi_module(dir) {
            let cmd = runner.wrap("uvicorn", &format!("{module} --reload"));
            return Some(Candidate::new("api", cmd, "fastapi"));
        }
    }
    if deps.contains("flask") && entry(&["app.py", "wsgi.py"]).is_some() {
        let cmd = runner.wrap("flask", "run --debug");
        return Some(Candidate::new("web", cmd, "flask"));
    }
    if deps.contains("streamlit") {
        if let Some(file) = entry(&["streamlit_app.py", "app.py", "main.py"]) {
            let cmd = runner.wrap("streamlit", &format!("run {file}"));
            return Some(Candidate::new("web", cmd, "streamlit"));
        }
    }
    if deps.contains("gradio") {
        if let Some(file) = entry(&["app.py", "main.py"]) {
            let cmd = runner.wrap("python", file);
            return Some(Candidate::new("web", cmd, "gradio").or_port(Some(7860)));
        }
    }
    if has(dir, "mkdocs.yml") {
        let cmd = runner.wrap("mkdocs", "serve");
        return Some(Candidate::new("docs", cmd, "mkdocs"));
    }
    None
}

/// The Celery app beside a Django project's settings: `proj/celery.py`, or
/// cookiecutter-django's `config/celery_app.py`.
fn celery_app(dir: &Path, deps: &str) -> Option<String> {
    if !deps.contains("celery") {
        return None;
    }
    let manage = read(dir, "manage.py")?;
    let line = manage
        .lines()
        .find(|l| l.contains("DJANGO_SETTINGS_MODULE"))?;
    let module = line
        .split(['"', '\''])
        .find(|part| part.ends_with(".settings") || part.contains(".settings."))?;
    let project = module.split('.').next()?;
    if has(&dir.join(project), "celery.py") {
        Some(project.to_string())
    } else if has(&dir.join(project), "celery_app.py") {
        Some(format!("{project}.celery_app"))
    } else {
        None
    }
}

fn declared_deps(dir: &Path) -> String {
    [
        "pyproject.toml",
        "requirements.txt",
        "requirements-dev.txt",
        "Pipfile",
    ]
    .iter()
    .filter_map(|file| read(dir, file))
    .collect::<Vec<_>>()
    .join("\n")
    .to_lowercase()
}

fn asgi_module(dir: &Path) -> Option<&'static str> {
    [
        ("main.py", "main:app"),
        ("app.py", "app:app"),
        ("app/main.py", "app.main:app"),
        ("src/main.py", "src.main:app"),
    ]
    .iter()
    .find(|(file, _)| has(dir, file))
    .map(|(_, module)| *module)
}
