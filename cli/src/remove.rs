//! `lpm remove <name> [--force] [--keep-branch]` — delete a project via the running app. The
//! name is required, and in full: never inferred, and never matched by how it starts,
//! since a retry for a copy already gone would delete the next one (`web-pr1`, `web-pr12`).
//! Removing a local duplicate is free unless it has work found nowhere else, which
//! the app checks; that, an original or any SSH project requires `--force`. The
//! app keeps the folder of the last two.

use crate::config::{self, Ctx};
use crate::control;
use crate::error::{resolve_error, RunError};
use crate::statussock::quote_arg;
use serde_json::json;
use std::time::Duration;

/// A copy's cleanup script runs before its folder goes, for minutes at most.
pub(crate) const REMOVE_REPLY: Duration = Duration::from_secs(15 * 60);

/// Whether removal may proceed client-side. A local duplicate (non-empty
/// parent) always may; anything else needs `--force`. Pure for tests.
fn force_ok(parent_name: &str, force: bool) -> bool {
    !parent_name.is_empty() || force
}

fn check_removal(ctx: &Ctx, file_name: &str, force: bool) -> Result<(), RunError> {
    let parent_name = config::removal_parent(ctx, file_name).unwrap_or_default();
    if !force_ok(&parent_name, force) {
        return Err(RunError::NotFound(
            "removing an original or SSH project requires --force (its folder is kept; \
local duplicates' folders are deleted)"
                .into(),
        ));
    }
    Ok(())
}

fn named_in_full(ctx: &Ctx, name: &str) -> Result<String, RunError> {
    let found = config::resolve_project_name(ctx, name).map_err(resolve_error)?;
    if found == name || config::name_field(ctx, &found) == name {
        return Ok(found);
    }
    Err(RunError::NotFound(format!(
        "no project is named {name:?}, and nothing was removed\n`lpm remove` takes the full name; one that starts that way: {found}"
    )))
}

pub fn run(
    ctx: &Ctx,
    name: &str,
    force: bool,
    keep_branch: bool,
    as_json: bool,
) -> Result<(), RunError> {
    control::require_app(ctx)?;
    let file_name = named_in_full(ctx, name)?;
    check_removal(ctx, &file_name, force)?;

    let reply = control::send_within(ctx, &request(&file_name, force, keep_branch), REMOVE_REPLY)?;
    let warning = cleanup_warning(&reply);

    if as_json {
        crate::util::print_json(&json!({ "ok": true, "removed": file_name, "warning": warning }));
    } else {
        println!("removed {file_name}");
    }
    if let Some(warning) = warning {
        eprintln!("lpm: {warning}");
    }
    Ok(())
}

/// Keeping the branch is a command of its own: an app too old for it says so, where
/// an option it doesn't know would be skipped and the branch deleted.
fn request(file_name: &str, force: bool, keep_branch: bool) -> String {
    let command = if keep_branch {
        "remove_project_keep_branch"
    } else {
        "remove_project"
    };
    let force = if force { " --force=true" } else { "" };
    format!("{command} {}{force}", quote_arg(file_name))
}

/// What went wrong in the copy's cleanup script, which follows the app's `OK`.
fn cleanup_warning(reply: &str) -> Option<&str> {
    let note = reply.strip_prefix("OK")?.trim();
    (!note.is_empty()).then_some(note)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_failed_cleanup_script_follows_the_ok() {
        assert_eq!(cleanup_warning("OK"), None);
        assert_eq!(
            cleanup_warning("OK Cleanup script failed in web-a1: it exited with code 1"),
            Some("Cleanup script failed in web-a1: it exited with code 1")
        );
    }

    #[test]
    fn the_app_hears_of_force_only_when_given() {
        assert_eq!(request("web-a1", false, false), "remove_project 'web-a1'");
        assert_eq!(request("web-a1", true, false), "remove_project 'web-a1' --force=true");
    }

    #[test]
    fn keeping_the_branch_is_asked_by_a_name_an_older_app_refuses() {
        assert_eq!(
            request("web-a1", true, true),
            "remove_project_keep_branch 'web-a1' --force=true"
        );
    }

    #[test]
    fn force_guard_decision() {
        assert!(force_ok("some-parent", false)); // duplicate: no force needed
        assert!(!force_ok("", false)); // original without force: blocked
        assert!(force_ok("", true)); // original with force: allowed
    }

    #[test]
    fn a_removed_copys_name_never_reaches_the_next_one() {
        let dir = tempfile::tempdir().unwrap();
        let ctx = Ctx {
            lpm_dir: dir.path().to_path_buf(),
            socket_override: None,
        };
        std::fs::create_dir_all(ctx.projects_dir()).unwrap();
        std::fs::write(
            ctx.project_path("web-pr12"),
            "name: Checkout fix\nparent_name: web\nroot: /tmp/c\n",
        )
        .unwrap();

        for start in ["web-pr1", "Checkout"] {
            let error = named_in_full(&ctx, start).unwrap_err();
            assert_eq!(error.code(), 2);
            assert!(error.message().contains("web-pr12"), "{}", error.message());
        }
        assert_eq!(named_in_full(&ctx, "web-pr12").unwrap(), "web-pr12");
        assert_eq!(named_in_full(&ctx, "Checkout fix").unwrap(), "web-pr12");
    }

    #[test]
    fn a_project_that_fails_to_load_can_still_be_removed_like_in_the_app() {
        let dir = tempfile::tempdir().unwrap();
        let ctx = Ctx {
            lpm_dir: dir.path().to_path_buf(),
            socket_override: None,
        };
        std::fs::create_dir_all(ctx.projects_dir()).unwrap();
        std::fs::write(
            ctx.project_path("broken"),
            "parent_name: web\nssh:\n  host: h\n  user: u\n  port: \"22\"\n",
        )
        .unwrap();

        let file_name = config::resolve_project_name(&ctx, "broken").unwrap();
        assert_eq!(file_name, "broken");
        // The app can't read the file, so it treats it as an original: --force.
        assert!(check_removal(&ctx, &file_name, false)
            .unwrap_err()
            .message()
            .contains("--force"));
        assert!(check_removal(&ctx, &file_name, true).is_ok());

        std::fs::write(ctx.project_path("copy"), "parent_name: web\nroot: /tmp/c\n").unwrap();
        assert!(check_removal(&ctx, "copy", false).is_ok());
    }

    #[test]
    fn an_ssh_duplicate_is_removed_like_an_original_as_in_the_app() {
        let dir = tempfile::tempdir().unwrap();
        let ctx = Ctx {
            lpm_dir: dir.path().to_path_buf(),
            socket_override: None,
        };
        std::fs::create_dir_all(ctx.projects_dir()).unwrap();
        std::fs::write(
            ctx.project_path("api-copy"),
            "parent_name: api\nssh:\n  host: h\n  user: u\n  dir: ~/code/api\nservices:\n  web: run\n",
        )
        .unwrap();
        assert!(config::resolve_project(&ctx, "api-copy").is_ok());

        // The app's load_root_and_parent fails for any SSH project, so it
        // keeps the remote folder and only drops the YAML: --force required.
        assert!(check_removal(&ctx, "api-copy", false)
            .unwrap_err()
            .message()
            .contains("--force"));
        assert!(check_removal(&ctx, "api-copy", true).is_ok());
    }
}
