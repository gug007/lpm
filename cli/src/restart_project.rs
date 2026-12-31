//! `lpm restart [project] [--profile <name>]` — stop a project's services and
//! start them again, on the profile they ran with.

use crate::config::Ctx;
use crate::control;
use crate::error::RunError;
use crate::sessions;
use crate::start::{asked_for, begin, in_profile};
use crate::start_set::{ran_with, Pick, Up};
use crate::util::print_json;
use serde_json::json;

pub fn run(
    ctx: &Ctx,
    project: Option<&str>,
    profile: Option<&str>,
    as_json: bool,
) -> Result<(), RunError> {
    control::require_app(ctx)?;
    let (project, asked) = asked_for(ctx, project, profile)?;
    let up = Up::of(&sessions::list_panes_brief(&project.session));
    let ran = !up.all().is_empty();
    let pick = match asked {
        Pick::Default if ran => ran_with(ctx, &project, &up),
        asked => asked,
    };
    let verb = if ran { "restart" } else { "start" };
    // The app closes the old session, and waits for it, as part of the start.
    let begun = begin(ctx, &project, &pick, verb, as_json)?;
    if as_json {
        let mut out = begun.json(&project, &pick);
        out["wasRunning"] = json!(ran);
        print_json(&out);
        return Ok(());
    }
    println!("{}", said(&project.file_name, &pick, ran));
    begun.print(&project);
    Ok(())
}

fn said(project: &str, pick: &Pick, ran: bool) -> String {
    let profile = in_profile(pick);
    if ran {
        format!("restarted {project}{profile}")
    } else {
        format!("{project} wasn't running, so it was started{profile}")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_says_whether_there_was_something_to_restart() {
        let backend = Pick::of(Some("backend"));
        assert_eq!(
            said("saas-app", &backend, true),
            "restarted saas-app (profile backend)"
        );
        assert_eq!(said("saas-app", &Pick::Default, true), "restarted saas-app");
        assert_eq!(
            said("docs-site", &Pick::Default, false),
            "docs-site wasn't running, so it was started"
        );
    }
}
