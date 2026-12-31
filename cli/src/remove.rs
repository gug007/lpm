//! `lpm remove <name>... [--force] [--keep-branch]` — delete projects via the running app. A
//! name is required, and in full: never inferred, and never matched by how it starts,
//! since a retry for a copy already gone would delete the next one (`web-pr1`, `web-pr12`).
//! Removing a local duplicate is free unless it has work found nowhere else, which
//! the app checks; that, an original or any SSH project requires `--force`. The
//! app keeps the folder of the last two.

use crate::config::{self, Ctx};
use crate::control;
use crate::error::{resolve_in_full, RunError};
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

pub fn run(
    ctx: &Ctx,
    names: &[String],
    force: bool,
    keep_branch: bool,
    as_json: bool,
) -> Result<(), RunError> {
    control::require_app(ctx)?;
    let going = checked(ctx, names, force)?;
    let remove = |file_name: &str| {
        control::send_within(ctx, &request(file_name, force, keep_branch), REMOVE_REPLY)
    };
    if let [one] = &going[..] {
        return remove_one(&one.name, as_json, remove);
    }
    remove_several(&going, as_json, remove)
}

struct Going {
    name: String,
    /// Its folder goes with it.
    is_copy: bool,
}

/// All of them, once each, before the first one goes.
fn checked(ctx: &Ctx, names: &[String], force: bool) -> Result<Vec<Going>, RunError> {
    let mut going: Vec<Going> = Vec::new();
    for asked in names {
        let name = resolve_in_full(ctx, asked)?;
        if going.iter().any(|g| g.name == name) {
            continue;
        }
        check_removal(ctx, &name, force).map_err(|e| match e {
            RunError::NotFound(why) if names.len() > 1 => {
                RunError::NotFound(format!("{name}: {why}. Nothing was removed"))
            }
            e => e,
        })?;
        let is_copy = config::removal_parent(ctx, &name).is_some_and(|parent| !parent.is_empty());
        going.push(Going { name, is_copy });
    }
    Ok(going)
}

fn remove_one(
    name: &str,
    as_json: bool,
    remove: impl Fn(&str) -> Result<String, RunError>,
) -> Result<(), RunError> {
    let reply = remove(name)?;
    let warning = cleanup_warning(&reply);
    if as_json {
        crate::util::print_json(&json!({ "ok": true, "removed": name, "warning": warning }));
    } else {
        println!("removed {name}");
    }
    if let Some(warning) = warning {
        eprintln!("lpm: {warning}");
    }
    Ok(())
}

fn remove_several(
    going: &[Going],
    as_json: bool,
    remove: impl Fn(&str) -> Result<String, RunError>,
) -> Result<(), RunError> {
    let mut gone: Vec<&Going> = Vec::new();
    let mut failed: Vec<(&str, String)> = Vec::new();
    let mut warnings: Vec<String> = Vec::new();
    for project in going {
        match remove(&project.name) {
            Ok(reply) => {
                if !as_json {
                    println!("removed {}", project.name);
                }
                if let Some(warning) = cleanup_warning(&reply) {
                    eprintln!("lpm: {warning}");
                    warnings.push(warning.to_string());
                }
                gone.push(project);
            }
            Err(e) => {
                eprintln!("lpm: {} wasn't removed: {}", project.name, e.message());
                failed.push((&project.name, e.message().to_string()));
            }
        }
    }
    if as_json {
        crate::util::print_json(&json!({
            "ok": failed.is_empty(),
            "removed": gone.iter().map(|g| &g.name).collect::<Vec<_>>(),
            "failed": failed
                .iter()
                .map(|(name, why)| json!({ "project": name, "error": why }))
                .collect::<Vec<_>>(),
            "warning": (!warnings.is_empty()).then(|| warnings.join("\n")),
        }));
    } else {
        let copies = gone.iter().filter(|g| g.is_copy).count();
        for line in totals(copies, gone.len() - copies) {
            println!("{line}");
        }
    }
    if failed.is_empty() {
        return Ok(());
    }
    let names: Vec<&str> = failed.iter().map(|(name, _)| *name).collect();
    Err(RunError::Internal(format!(
        "{} of {} still there: {}",
        failed.len(),
        going.len(),
        names.join(", ")
    )))
}

fn totals(copies: usize, others: usize) -> Vec<String> {
    let copies = match copies {
        0 => None,
        1 => Some("1 copy removed, with its folder".to_string()),
        n => Some(format!("{n} copies removed, with their folders")),
    };
    let others = match others {
        0 => None,
        1 => Some("1 project removed; its folder stays".to_string()),
        n => Some(format!("{n} projects removed; their folders stay")),
    };
    copies.into_iter().chain(others).collect()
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
    use std::cell::RefCell;

    fn shop() -> (tempfile::TempDir, Ctx) {
        let dir = tempfile::tempdir().unwrap();
        let ctx = Ctx {
            lpm_dir: dir.path().to_path_buf(),
            socket_override: None,
        };
        std::fs::create_dir_all(ctx.projects_dir()).unwrap();
        for (name, parent) in [("shop", ""), ("shop-a1", "shop"), ("shop-b2", "shop")] {
            let parent = match parent {
                "" => String::new(),
                parent => format!("parent_name: {parent}\n"),
            };
            std::fs::write(
                ctx.project_path(name),
                format!("name: {name}\n{parent}root: /tmp/{name}\n"),
            )
            .unwrap();
        }
        (dir, ctx)
    }

    fn named(names: &[&str]) -> Vec<String> {
        names.iter().map(|n| n.to_string()).collect()
    }

    #[test]
    fn all_names_are_checked_before_any_goes() {
        let (_dir, ctx) = shop();
        let typo = checked(&ctx, &named(&["shop-a1", "shop-c3"]), false)
            .err()
            .unwrap();
        assert_eq!(typo.code(), 2);
        assert!(typo.message().contains("shop-c3"), "{}", typo.message());

        let original = checked(&ctx, &named(&["shop-a1", "shop"]), false)
            .err()
            .unwrap();
        assert_eq!(original.code(), 2);
        assert!(original.message().starts_with("shop: removing an original"));
        assert!(original.message().contains("--force"));

        let going = checked(&ctx, &named(&["shop-a1", "shop", "shop-a1"]), true).unwrap();
        let going: Vec<_> = going.iter().map(|g| (g.name.as_str(), g.is_copy)).collect();
        assert_eq!(going, [("shop-a1", true), ("shop", false)]);
    }

    #[test]
    fn one_that_fails_does_not_keep_the_others() {
        let going: Vec<Going> = ["a", "b", "c"]
            .map(|name| Going {
                name: name.into(),
                is_copy: true,
            })
            .into();
        let asked = RefCell::new(Vec::new());
        let ended = remove_several(&going, false, |name| {
            asked.borrow_mut().push(name.to_string());
            match name {
                "b" => Err(RunError::Internal("it has unsaved work".into())),
                _ => Ok("OK".into()),
            }
        });
        assert_eq!(*asked.borrow(), ["a", "b", "c"]);
        let error = ended.unwrap_err();
        assert_eq!(
            (error.code(), error.message()),
            (1, "1 of 3 still there: b")
        );
        assert!(remove_several(&going, false, |_| Ok("OK".into())).is_ok());
    }

    #[test]
    fn the_total_says_whose_folders_went() {
        assert_eq!(totals(3, 0), ["3 copies removed, with their folders"]);
        assert_eq!(
            totals(1, 1),
            [
                "1 copy removed, with its folder",
                "1 project removed; its folder stays"
            ]
        );
        assert_eq!(totals(0, 2), ["2 projects removed; their folders stay"]);
        assert!(totals(0, 0).is_empty());
    }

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
        assert_eq!(
            request("web-a1", true, false),
            "remove_project 'web-a1' --force=true"
        );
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
            let error = resolve_in_full(&ctx, start).unwrap_err();
            assert_eq!(error.code(), 2);
            assert!(error.message().contains("web-pr12"), "{}", error.message());
        }
        assert_eq!(resolve_in_full(&ctx, "web-pr12").unwrap(), "web-pr12");
        assert_eq!(resolve_in_full(&ctx, "Checkout fix").unwrap(), "web-pr12");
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
