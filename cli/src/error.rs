//! Exit-coded error type shared by every subcommand, plus the helper that turns
//! a user-supplied (or inferred) project name into a resolved file-name stem.

use crate::config::{self, Ctx, ResolveError};
use crate::near;

/// Exit-coded error for the CLI. `NotFound`/usage -> 2, everything else -> 1.
#[derive(Clone, Debug)]
pub enum RunError {
    NotFound(String),
    Internal(String),
}

impl RunError {
    pub fn code(&self) -> i32 {
        match self {
            RunError::NotFound(_) => 2,
            RunError::Internal(_) => 1,
        }
    }
    pub fn message(&self) -> &str {
        match self {
            RunError::NotFound(m) | RunError::Internal(m) => m,
        }
    }
}

/// Render a `ResolveError` as the user-facing `RunError::NotFound` message
/// (exit 2): the name that was meant when one is near, else every name there is.
pub fn resolve_error(ctx: &Ctx, err: ResolveError) -> RunError {
    match err {
        ResolveError::NotFound { query, available } => {
            if let Some(meant) = near::suggestion(ctx, &query) {
                return RunError::NotFound(format!("no project matches {query:?}. {meant}"));
            }
            let list = if available.is_empty() {
                "no projects found in ~/.lpm/projects".to_string()
            } else {
                format!("available projects: {}", available.join(", "))
            };
            RunError::NotFound(format!("no project matches {query:?}\n{list}"))
        }
        ResolveError::Ambiguous { query, candidates } => RunError::NotFound(format!(
            "{query:?} is ambiguous — matches: {}",
            candidates.join(", ")
        )),
    }
}

/// Resolve an optional project name to a file-name stem: the given name via
/// prefix matching, or — when absent — the current-project inference in
/// `config::infer_project_name`. A failed inference is a usage error (exit 2)
/// with a hint to pass a name explicitly.
pub fn resolve_or_infer(ctx: &Ctx, name: Option<&str>) -> Result<String, RunError> {
    match name {
        Some(query) => config::resolve_project_name(ctx, query).map_err(|e| resolve_error(ctx, e)),
        None => config::infer_project_name(ctx)
            .map_err(|m| RunError::NotFound(format!("{m}\npass a project name or run `lpm list`"))),
    }
}

/// The project `name` names in full, for the verbs that take a project away: a
/// guess that happens to begin another project's name must not reach that one.
pub fn resolve_in_full(ctx: &Ctx, name: &str) -> Result<String, RunError> {
    if let Some(found) = config::resolve_full_name(ctx, name).map_err(|e| resolve_error(ctx, e))? {
        return Ok(found);
    }
    let near = config::resolve_project_name(ctx, name).map_err(|e| resolve_error(ctx, e))?;
    Err(RunError::NotFound(format!(
        "no project is called {name:?} — this needs the full name: did you mean {near:?}?"
    )))
}

/// `resolve_or_infer` for the verbs that act on a project itself. LPM_PROJECT_NAME
/// stays the original in a run that works in a copy, so the run says which
/// project it is in: renaming or stopping the original instead would be a mistake
/// nothing warns about.
pub fn resolve_run_target(ctx: &Ctx, name: Option<&str>) -> Result<String, RunError> {
    let run = std::env::var("LPM_RUN_PROJECT").ok().filter(|p| !p.is_empty());
    run_target(ctx, name, run)
}

/// The run's own project is matched whole: once its copy is gone, the start of
/// its name may be another's.
fn run_target(ctx: &Ctx, name: Option<&str>, run: Option<String>) -> Result<String, RunError> {
    let Some(run) = run.filter(|_| name.is_none()) else {
        return resolve_or_infer(ctx, name);
    };
    if config::project_names(ctx).contains(&run) {
        return Ok(run);
    }
    Err(RunError::NotFound(format!(
        "LPM_RUN_PROJECT is {run:?} but no such project exists in ~/.lpm/projects\npass a project name or run `lpm list`"
    )))
}

/// `resolve_or_infer` for the verbs that only read or write agent statuses,
/// which also reach the global Terminals: named by their key, or inferred
/// inside one of their tabs.
pub fn resolve_status_target(ctx: &Ctx, name: Option<&str>) -> Result<String, RunError> {
    let in_global_tab = || {
        std::env::var("LPM_PROJECT_NAME").is_ok_and(|p| p == config::GLOBAL_TERMINALS)
    };
    match name {
        Some(config::GLOBAL_TERMINALS) => Ok(config::GLOBAL_TERMINALS.to_string()),
        None if in_global_tab() => Ok(config::GLOBAL_TERMINALS.to_string()),
        _ => resolve_or_infer(ctx, name),
    }
}

/// " -p <name>" for a command printed for someone to run, or nothing where the
/// command would find the project by itself.
pub fn project_flag(ctx: &Ctx, project: &str) -> String {
    match resolve_run_target(ctx, None) {
        Ok(here) if here == project => String::new(),
        _ => format!(" -p {}", near::quoted(project)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn taking_a_project_away_needs_its_full_name() {
        let dir = tempfile::tempdir().unwrap();
        let ctx = Ctx {
            lpm_dir: dir.path().to_path_buf(),
            socket_override: None,
        };
        std::fs::create_dir_all(ctx.projects_dir()).unwrap();
        std::fs::write(ctx.project_path("api-gateway"), "root: /tmp/a\n").unwrap();
        std::fs::write(ctx.project_path("web-x1"), "name: shop\nroot: /tmp/b\n").unwrap();

        let guess = resolve_in_full(&ctx, "api").unwrap_err();
        assert_eq!(guess.code(), 2);
        assert!(guess.message().contains("did you mean \"api-gateway\""), "{}", guess.message());
        assert_eq!(resolve_or_infer(&ctx, Some("api")).unwrap(), "api-gateway");

        assert_eq!(resolve_in_full(&ctx, "api-gateway").unwrap(), "api-gateway");
        assert_eq!(resolve_in_full(&ctx, "shop").unwrap(), "web-x1", "by its name: field");
        assert!(resolve_in_full(&ctx, "docs").unwrap_err().message().contains("available projects"));
    }

    #[test]
    fn a_run_in_a_copy_acts_on_the_copy() {
        let dir = tempfile::tempdir().unwrap();
        let ctx = Ctx {
            lpm_dir: dir.path().to_path_buf(),
            socket_override: None,
        };
        std::fs::create_dir_all(ctx.projects_dir()).unwrap();
        for name in ["web", "web-pr12"] {
            std::fs::write(ctx.project_path(name), "root: /tmp/w\n").unwrap();
        }
        let run = |name| Some(String::from(name));

        assert_eq!(run_target(&ctx, None, run("web-pr12")).unwrap(), "web-pr12");
        assert_eq!(run_target(&ctx, Some("web"), run("web-pr12")).unwrap(), "web");
        let gone = run_target(&ctx, None, run("web-pr1")).unwrap_err();
        assert_eq!(gone.code(), 2);
        assert!(gone.message().contains("LPM_RUN_PROJECT"));
    }
}
