//! Another project is on a port a start needs: ask whether to stop it, as the
//! app's own port dialog does.

use crate::config::Ctx;
use crate::control;
use crate::error::RunError;
use crate::statussock::quote_arg;
use crate::term;
use crate::util::and_list;
use serde::Deserialize;
use std::time::Duration;

const ANSWERS_WITHIN: Duration = Duration::from_secs(2);

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
struct Held {
    service: String,
    port: i64,
    /// The project on the port, "" when something else is.
    lpm_project: String,
    description: String,
    port_conflict: String,
}

/// `args`: what the start itself is asked for. True once the ports are free or
/// there was nothing to ask; false when the answer was no.
pub fn cleared(ctx: &Ctx, project: &str, args: &str, verb: &str) -> Result<bool, RunError> {
    let held: Vec<Held> =
        control::send_within(ctx, &format!("port_conflicts {args}"), ANSWERS_WITHIN)
            .and_then(|reply| control::parse_json(&reply))
            .ok()
            .and_then(|found| serde_json::from_value(found).ok())
            .unwrap_or_default();
    let Some((said, holders)) = question(project, &held, verb) else {
        return Ok(true);
    };
    if !term::confirmed(&said, term::Default::No) {
        return Ok(false);
    }
    for holder in holders {
        control::send_command(ctx, &format!("stop_project {}", quote_arg(&holder)))?;
        println!("stopped {holder}");
    }
    Ok(true)
}

/// What to ask and the projects a yes stops. None when no project is in the way,
/// or the start won't happen whatever the answer.
fn question(project: &str, held: &[Held], verb: &str) -> Option<(String, Vec<String>)> {
    if held.iter().any(|held| held.port_conflict == "fail") {
        return None;
    }
    let by_project: Vec<&Held> = held
        .iter()
        .filter(|held| !held.lpm_project.is_empty() && held.port_conflict != "free")
        .collect();
    let mut holders: Vec<String> = Vec::new();
    let mut said = String::new();
    for held in &by_project {
        said.push_str(&format!(
            "Port {} is in use by {}, and {} needs it.\n",
            held.port, held.description, held.service
        ));
        if !holders.contains(&held.lpm_project) {
            holders.push(held.lpm_project.clone());
        }
    }
    if holders.is_empty() {
        return None;
    }
    said.push_str(&format!(
        "Stop {} and {verb} {project}?",
        and_list(&holders)
    ));
    Some((said, holders))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn held(service: &str, port: i64, project: &str, policy: &str) -> Held {
        Held {
            service: service.into(),
            port,
            lpm_project: project.into(),
            description: match project {
                "" => "node (PID 412)".into(),
                name => format!("lpm project {name:?}"),
            },
            port_conflict: policy.into(),
        }
    }

    #[test]
    fn a_project_on_the_port_is_named_with_what_needs_it() {
        let (said, holders) =
            question("saas-app", &[held("api", 24010, "docs-site", "")], "start").unwrap();
        assert_eq!(
            said,
            "Port 24010 is in use by lpm project \"docs-site\", and api needs it.\nStop docs-site and start saas-app?"
        );
        assert_eq!(holders, ["docs-site"]);
    }

    #[test]
    fn several_are_one_question() {
        let all = [
            held("api", 24010, "docs-site", "ask"),
            held("web", 24000, "blog", ""),
            held("mail", 24030, "blog", ""),
        ];
        let (said, holders) = question("saas-app", &all, "restart").unwrap();
        assert_eq!(said.lines().count(), 4);
        assert!(
            said.ends_with("Stop docs-site and blog and restart saas-app?"),
            "{said}"
        );
        assert_eq!(holders, ["docs-site", "blog"]);
    }

    #[test]
    fn what_lpm_settles_or_cannot_stop_is_not_asked_about() {
        assert!(question("a", &[], "start").is_none());
        assert!(question("a", &[held("api", 1, "", "")], "start").is_none());
        assert!(question("a", &[held("api", 1, "docs", "free")], "start").is_none());
        let refused = [held("api", 1, "docs", ""), held("web", 2, "docs", "fail")];
        assert!(question("a", &refused, "start").is_none());
    }

    #[test]
    fn it_reads_what_the_app_sends() {
        let sent = r#"[{"service":"api","port":24010,"pid":4,"process":"node","lpmProject":"docs","description":"lpm project \"docs\"","startedAt":0}]"#;
        let found: Vec<Held> = serde_json::from_str(sent).unwrap();
        assert_eq!(
            (found[0].lpm_project.as_str(), found[0].port),
            ("docs", 24010)
        );
    }
}
