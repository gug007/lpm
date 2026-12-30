//! Exit-coded error type shared by every subcommand, plus the helper that turns
//! a user-supplied (or inferred) project name into a resolved file-name stem.

use crate::config::{self, Ctx, ResolveError};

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
/// (exit 2), matching the wording the `project` command has always used.
pub fn resolve_error(err: ResolveError) -> RunError {
    match err {
        ResolveError::NotFound { query, available } => {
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
        Some(query) => config::resolve_project_name(ctx, query).map_err(resolve_error),
        None => config::infer_project_name(ctx)
            .map_err(|m| RunError::NotFound(format!("{m}\npass a project name or run `lpm list`"))),
    }
}

/// The project `name` names in full, for the verbs that take a project away: a
/// guess that happens to begin another project's name must not reach that one.
pub fn resolve_in_full(ctx: &Ctx, name: &str) -> Result<String, RunError> {
    if let Some(found) = config::resolve_full_name(ctx, name).map_err(resolve_error)? {
        return Ok(found);
    }
    let near = config::resolve_project_name(ctx, name).map_err(resolve_error)?;
    Err(RunError::NotFound(format!(
        "no project is called {name:?} — this needs the full name: did you mean {near:?}?"
    )))
}

/// `resolve_or_infer` for the verbs that mark a project itself. LPM_PROJECT_NAME
/// stays the original in a run that works in a copy, so the run says which
/// project it is in: renaming the original instead would be a mistake nothing
/// warns about.
pub fn resolve_run_target(ctx: &Ctx, name: Option<&str>) -> Result<String, RunError> {
    let run = std::env::var("LPM_RUN_PROJECT").ok().filter(|p| !p.is_empty());
    resolve_or_infer(ctx, name.or(run.as_deref()))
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
}
