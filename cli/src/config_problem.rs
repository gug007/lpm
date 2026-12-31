//! The file that keeps a project's config from being read, and where in it.

use crate::config::{self, Ctx};
use crate::style::Style;
use crate::util::shorten_home;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};

#[derive(Debug, PartialEq)]
pub struct Problem {
    file: PathBuf,
    line: Option<usize>,
    reason: String,
}

impl Problem {
    fn new(file: &Path, error: &str) -> Self {
        let (line, reason) = placed(error);
        Problem {
            file: file.to_path_buf(),
            line,
            reason,
        }
    }

    /// "config error on line 9: did not find expected key".
    pub fn shown(&self, style: &Style) -> String {
        let line = self
            .line
            .map(|line| format!(" on line {line}"))
            .unwrap_or_default();
        format!("{}{line}: {}", style.red("config error"), self.reason)
    }

    pub fn file(&self) -> String {
        shorten_home(&self.file.to_string_lossy())
    }

    /// For a command that can't go on: `shown`, with the file in it.
    pub fn message(&self) -> String {
        let line = self
            .line
            .map(|line| format!(", line {line}"))
            .unwrap_or_default();
        format!("config error in {}{line}: {}", self.file(), self.reason)
    }

    pub fn json(&self) -> Value {
        json!({ "file": self.file, "line": self.line, "reason": self.reason })
    }
}

/// A parser's error as its line and what is wrong there, without the column and
/// the "while parsing" that follow.
pub(crate) fn placed(error: &str) -> (Option<usize>, String) {
    let found = error.match_indices(" at line ").find_map(|(at, mark)| {
        let rest = &error[at + mark.len()..];
        let line = rest.split(|c: char| !c.is_ascii_digit()).next()?;
        Some((line.parse().ok()?, error[..at].to_string()))
    });
    match found {
        Some((line, reason)) => (Some(line), reason),
        None => (None, error.to_string()),
    }
}

/// The templates `path` extends, none when it can't be opened.
fn in_file(path: &Path, own: bool) -> Result<Vec<String>, Problem> {
    let Ok(source) = std::fs::read_to_string(path) else {
        return Ok(Vec::new());
    };
    config::read_layer(&source, own).map_err(|error| Problem::new(path, &error))
}

/// What is wrong with the files `project` is read from: its own, its folder's
/// `.lpm.yml` and the templates they extend.
pub fn find(ctx: &Ctx, project: &str, root: Option<&str>) -> Option<Problem> {
    check(ctx, project, root).err()
}

fn check(ctx: &Ctx, project: &str, root: Option<&str>) -> Result<(), Problem> {
    let mut extended = in_file(&ctx.project_path(project), true)?;
    if let Some(root) = root.filter(|root| !root.is_empty()) {
        extended.extend(in_file(&Path::new(root).join(".lpm.yml"), true)?);
    }
    for file in extended.iter().filter_map(|name| ctx.template_file(name)) {
        in_file(&file, false)?;
    }
    Ok(())
}

/// The problem behind `error`, which `config::resolve_project` gave for
/// `project`: a file that can't even be opened has no line.
pub fn behind(ctx: &Ctx, project: &str, error: &str) -> Problem {
    find(ctx, project, None).unwrap_or_else(|| {
        let path = ctx.project_path(project);
        let own = format!("{}: ", path.display());
        Problem::new(&path, error.strip_prefix(&own).unwrap_or(error))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const BAD: &str = "actions:\n  a:\n    cmd: x\n   label: y\n";

    fn setup() -> (tempfile::TempDir, Ctx) {
        let dir = tempfile::tempdir().unwrap();
        let ctx = Ctx {
            lpm_dir: dir.path().to_path_buf(),
            socket_override: None,
        };
        std::fs::create_dir_all(ctx.projects_dir()).unwrap();
        std::fs::create_dir_all(ctx.templates_dir()).unwrap();
        std::fs::create_dir_all(dir.path().join("repo")).unwrap();
        (dir, ctx)
    }

    #[test]
    fn an_error_becomes_its_line_and_its_reason() {
        assert_eq!(
            placed("did not find expected key at line 9 column 3, while parsing a block mapping at line 2 column 1"),
            (Some(9), "did not find expected key".into())
        );
        assert_eq!(
            placed("missing field `cmd`"),
            (None, "missing field `cmd`".into())
        );
    }

    #[test]
    fn the_file_that_is_wrong_is_the_one_named() {
        let (dir, ctx) = setup();
        let repo = dir.path().join("repo");
        let root = repo.to_str().unwrap();
        let find = || find(&ctx, "shop", Some(root)).map(|p| (p.file, p.line.is_some()));
        let own = ctx.project_path("shop");

        std::fs::write(&own, "root: /x\nextends: [web]\n").unwrap();
        assert_eq!(find(), None);
        std::fs::write(ctx.templates_dir().join("web.yml"), BAD).unwrap();
        assert_eq!(find(), Some((ctx.templates_dir().join("web.yml"), true)));
        std::fs::write(repo.join(".lpm.yml"), BAD).unwrap();
        assert_eq!(find(), Some((repo.join(".lpm.yml"), true)));
        std::fs::write(&own, BAD).unwrap();
        assert_eq!(find(), Some((own, true)));
    }

    #[test]
    fn a_file_that_cannot_be_opened_has_no_line() {
        let (_dir, ctx) = setup();
        let error = config::resolve_project(&ctx, "gone").err().unwrap();
        let problem = behind(&ctx, "gone", &error);
        assert_eq!(problem.file, ctx.project_path("gone"));
        assert_eq!(problem.line, None);
        assert!(
            problem
                .shown(&Style { on: false })
                .starts_with("config error: "),
            "{problem:?}"
        );
        assert!(!problem.reason.contains("gone.yml"), "{problem:?}");
    }
}
